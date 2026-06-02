# Blueprint → 3D

Turn a 2D blueprint / floor-plan image into a **3D model** (viewable in the browser)
and a downloadable **DXF CAD file**.

## Pipeline

```
image ──▶ ① Vision model (Gemini)      reads walls, rooms, dimensions  ──▶ raw spec JSON
       ──▶ ② LLM (Gemini)              repairs & normalises geometry   ──▶ clean spec JSON
       ──▶ ③ Sanitizer (deterministic) guarantees valid geometry       ──▶ final spec
       ──▶ ④ DXF writer                emits AutoCAD-compatible DXF     ──▶ blueprint.dxf
       ──▶    three.js viewer          extrudes walls into 3D
```

The canonical **CAD spec** (see [`lib/prompts.js`](lib/prompts.js)) is the contract between
every stage — walls, doors, windows and room polygons, all in millimetres.

## Run

```bash
# Node is installed under ~/.local/node — add it to PATH for this shell:
export PATH="$HOME/.local/node/bin:$PATH"

npm install        # already done during setup
npm run dev        # http://localhost:3000
```

Open http://localhost:3000, drop in a blueprint image, and hit **Convert**.

### Mock mode (no API key)

Without `GEMINI_API_KEY` the app runs in **mock mode**: it returns a sample 2-bedroom
apartment so you can see the entire pipeline, 3D viewer and DXF export working offline.
Just click **Convert** (no image needed).

### Real extraction

```bash
cp .env.local.example .env.local
# edit .env.local and set GEMINI_API_KEY=...
npm run dev
```

Models are configurable via `GEMINI_VISION_MODEL` / `GEMINI_LLM_MODEL`.

## Why DXF (not DWG)?

`.dwg` is Autodesk's proprietary binary format and can't be generated reliably without
their libraries. `.dxf` is the open, documented interchange format that AutoCAD,
LibreCAD, FreeCAD and the free **ODA File Converter** all read — and ODA will convert
the DXF to DWG in one step if you need it.

Walls are written with a DXF Z-`thickness`, so the DXF is genuinely 3D (extruded) in
CAD apps, not just a flat plan.

## Structure

| Path | Purpose |
|------|---------|
| `app/page.jsx` | Upload UI, pipeline steps, stats, downloads |
| `app/api/convert/route.js` | Runs the 4-stage pipeline |
| `components/Viewer3D.jsx` | react-three-fiber 3D viewer (extruded walls + room floors) |
| `lib/gemini.js` | Gemini vision + LLM calls, with mock fallback |
| `lib/prompts.js` | Spec schema + prompts |
| `lib/dxf.js` | Spec → DXF writer |
| `lib/sanitize.js` | Deterministic geometry clean-up |
| `lib/mock.js` | Offline sample floor plan |
