// Defensive normalisation applied AFTER the model stages, so the viewer and DXF
// writer always get clean geometry even if a model returns junk.
//
// Output shape (consumed by dxf.js, Viewer3D.jsx, the API stats):
// {
//   units, buildingType, summary,
//   bounds: { width, height },            // aligned plan extents across all levels
//   levels: [ {
//     name, baseElevation, floorHeight,    // mm; baseElevation = z of this floor
//     walls, doors, windows, rooms,
//     bounds: { width, height }
//   } ]
// }

const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

// Clean one level's raw geometry (no origin shifting yet — alignment happens
// globally so floors stay registered to each other).
function cleanLevel(raw, idx) {
  const lvl = raw && typeof raw === 'object' ? raw : {};

  const walls = (Array.isArray(lvl.walls) ? lvl.walls : [])
    .map((w) => ({
      x1: num(w.x1),
      y1: num(w.y1),
      x2: num(w.x2),
      y2: num(w.y2),
      thickness: Math.max(20, num(w.thickness, 150)),
      height: Math.max(100, num(w.height, 2700)),
    }))
    .filter((w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 1);

  const doors = (Array.isArray(lvl.doors) ? lvl.doors : []).map((d) => ({
    x: num(d.x),
    y: num(d.y),
    width: Math.max(100, num(d.width, 900)),
  }));

  const windows = (Array.isArray(lvl.windows) ? lvl.windows : []).map((w) => ({
    x: num(w.x),
    y: num(w.y),
    width: Math.max(100, num(w.width, 1000)),
  }));

  const rooms = (Array.isArray(lvl.rooms) ? lvl.rooms : [])
    .map((r) => ({
      name: typeof r.name === 'string' ? r.name : 'Space',
      points: Array.isArray(r.points)
        ? r.points
            .map((p) => [num(p[0]), num(p[1])])
            .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
        : [],
    }))
    .filter((r) => r.points.length >= 3);

  // floorHeight: explicit, else tallest wall, else a sensible default.
  const tallest = walls.reduce((m, w) => Math.max(m, w.height), 0);
  const floorHeight = Math.max(2200, num(lvl.floorHeight, 0) || tallest || 3000);

  return {
    name: typeof lvl.name === 'string' && lvl.name.trim() ? lvl.name.trim() : `Level ${idx + 1}`,
    floorHeight,
    walls,
    doors,
    windows,
    rooms,
  };
}

export function sanitizeSpec(raw) {
  const spec = raw && typeof raw === 'object' ? raw : {};

  // Accept both the new {levels:[...]} shape and the old flat {walls,...} shape.
  let rawLevels;
  if (Array.isArray(spec.levels) && spec.levels.length) {
    rawLevels = spec.levels;
  } else {
    rawLevels = [{ name: 'Ground Floor', walls: spec.walls, doors: spec.doors, windows: spec.windows, rooms: spec.rooms, floorHeight: spec.floorHeight }];
  }

  let levels = rawLevels.map(cleanLevel);

  // Drop completely empty levels, but always keep at least one.
  const nonEmpty = levels.filter((l) => l.walls.length || l.rooms.length);
  if (nonEmpty.length) levels = nonEmpty;

  // Global alignment: shift every level by the same min so floors stay registered.
  const xs = [];
  const ys = [];
  for (const l of levels) {
    for (const w of l.walls) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); }
    for (const r of l.rooms) for (const p of r.points) { xs.push(p[0]); ys.push(p[1]); }
  }
  const minX = xs.length ? Math.min(...xs) : 0;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxX = xs.length ? Math.max(...xs) : 10000;
  const maxY = ys.length ? Math.max(...ys) : 10000;
  const shift = (x, y) => [x - minX, y - minY];

  let elevation = 0;
  for (const l of levels) {
    for (const w of l.walls) {
      [w.x1, w.y1] = shift(w.x1, w.y1);
      [w.x2, w.y2] = shift(w.x2, w.y2);
    }
    for (const d of l.doors) [d.x, d.y] = shift(d.x, d.y);
    for (const w of l.windows) [w.x, w.y] = shift(w.x, w.y);
    for (const r of l.rooms) r.points = r.points.map((p) => shift(p[0], p[1]));

    // Per-level bounds.
    const lx = [];
    const ly = [];
    for (const w of l.walls) { lx.push(w.x1, w.x2); ly.push(w.y1, w.y2); }
    for (const r of l.rooms) for (const p of r.points) { lx.push(p[0]); ly.push(p[1]); }
    l.bounds = {
      width: lx.length ? Math.max(1, Math.max(...lx)) : Math.max(1, maxX - minX),
      height: ly.length ? Math.max(1, Math.max(...ly)) : Math.max(1, maxY - minY),
    };

    l.baseElevation = elevation;
    elevation += l.floorHeight;
  }

  return {
    units: 'mm',
    buildingType: typeof spec.buildingType === 'string' ? spec.buildingType : 'unknown',
    summary: typeof spec.summary === 'string' ? spec.summary : '',
    bounds: { width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) },
    levels,
  };
}
