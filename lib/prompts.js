// Shared schema + prompt text for the two model stages.
//
// The canonical "CAD spec" is the contract between the AI stages and both the
// DXF writer and the 3D viewer. A plan can have one OR several levels (floors),
// so geometry lives inside a "levels" array. Everything downstream consumes the
// normalised shape produced by lib/sanitize.js.
//
// Per-level geometry: "walls" cover any linear structure, "rooms" cover any
// bounded space, "doors"/"windows" cover any opening. All coordinates are in
// millimetres, origin bottom-left, +X right, +Y up. Levels share the same plan
// origin so they stack correctly.

export const SPEC_SHAPE = `{
  "units": "mm",
  "buildingType": "<short label: residential, commercial, industrial, archaeological, historical, landscape, mechanical, etc.>",
  "summary": "one sentence describing the whole plan",
  "levels": [
    {
      "name": "<e.g. Ground Floor, Level 1, Basement, Upper Floor>",
      "floorHeight": <floor-to-floor height in mm, e.g. 3000>,
      "walls": [ { "x1": <n>, "y1": <n>, "x2": <n>, "y2": <n>, "thickness": <n>, "height": <n> } ],
      "doors": [ { "x": <n>, "y": <n>, "width": <n> } ],
      "windows": [ { "x": <n>, "y": <n>, "width": <n> } ],
      "rooms": [ { "name": <string>, "points": [[<n>,<n>], ...] } ]
    }
  ]
}`;

export const VISION_PROMPT = `You are a CAD takeoff engineer who reads ANY kind of 2D plan or blueprint and converts it to structured geometry. The drawing could be a modern apartment, an office or factory floor, a historical building, an archaeological site plan (excavation, ruins, foundations), a mechanical layout, a garden/landscape plan, or any other architectural style or era. Do NOT assume it is a modern home.

First decide what kind of plan this is and set "buildingType".

MULTIPLE FLOORS: A single image often shows more than one floor/level — for example several plans side by side labelled "Ground Floor", "First Floor", "Basement", etc., or stacked sections. Detect EVERY level present and return one entry per level in "levels", ordered from lowest to highest. If only one floor is shown, return a single level. Keep each level's geometry in its OWN coordinates but use the SAME origin/alignment across levels so they stack on top of each other correctly.

Read any dimension labels, scale bars, grid references, or space names printed on the drawing and use them. If dimensions are not labelled, infer plausible real-world sizes from the relative proportions and the building type.

Interpret the per-level fields generically for whatever this plan is:
- "walls": ANY linear built structure — partitions, masonry, foundation/footprint lines, ramparts, fences, retaining walls, machine outlines.
- "doors"/"windows": ANY opening, gap, passage, gateway, or aperture (centre point + width). Use "doors" for floor-level passages and "windows" for elevated/secondary openings; if the distinction does not matter, put them all under "doors".
- "rooms": ANY bounded space — rooms, halls, courtyards, chambers, excavation zones, plots, machine cells — as a closed polygon with a label if one is printed.

Return ONLY a single JSON object, no prose, no markdown fences, matching exactly this shape:
${SPEC_SHAPE}

Rules:
- Use millimetres for every number. Convert feet/inches/metres to mm.
- Origin at the bottom-left of the plan; +X to the right, +Y up. Use the same origin for every level.
- Represent every wall/structure segment as a straight line with start/end points.
- Give each wall a "thickness" and "height" that suit the building type, and each level a "floorHeight" (fall back to thickness 150 / height & floorHeight 3000 only if you truly have nothing better).
- It is better to return clean, consistent geometry than to capture every tiny detail.`;

export const NORMALIZE_PROMPT = `You are a CAD validation engineer. You receive a JSON plan spec that was auto-extracted from a blueprint image of ANY type (residential, archaeological, industrial, historical, etc.) and may contain errors. It may contain one OR several levels (floors).

Repair and normalise it WITHOUT changing what kind of structure it is or how many levels it has. Return ONLY the corrected JSON object in the SAME shape:
${SPEC_SHAPE}

Fix the following, for EACH level:
- Ensure all numbers are positive millimetres and finite. Remove NaN/zero-length walls.
- Snap nearly-coincident wall endpoints together so corners actually meet.
- Ensure every wall has a sensible "thickness" and "height" appropriate to the building type, and the level has a "floorHeight".
- Keep room/space polygons closed and non-self-intersecting; drop one only if it cannot be fixed.
- Keep every level on the SAME plan origin so floors stack correctly.
Preserve "buildingType", the number and order of "levels", and the coordinate system (origin bottom-left, +X right, +Y up).
Do not invent large new structures; only clean what is there.`;

// Append the user's free-text instructions to a stage prompt, so they can steer
// extraction ("the scale bar is 5m", "there are two floors", "ceilings are 4m",
// "treat hatched areas as ruined walls", "ignore the furniture", ...).
export function withUserInstructions(basePrompt, notes) {
  const trimmed = (notes || '').trim();
  if (!trimmed) return basePrompt;
  return `${basePrompt}

IMPORTANT — the user has given specific instructions about THIS drawing. Follow them, and let them override the general guidance above wherever they conflict:
"""
${trimmed}
"""`;
}
