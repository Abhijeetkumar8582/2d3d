// Deterministic DXF writer. Turns a validated CAD spec (see lib/prompts.js)
// into a valid ASCII DXF (AutoCAD R12 flavour) that opens in AutoCAD,
// LibreCAD, ODA File Converter, etc.
//
// Walls are emitted as LINE entities carrying a group-39 "thickness", which
// CAD apps interpret as a Z-extrusion — so the plan is genuinely 3D, not flat.
// Doors/windows are markers on their own layers; rooms become closed LWPOLYLINE
// boundaries on a ROOMS layer.

function pair(code, value) {
  return `${code}\n${value}\n`;
}

function line(x1, y1, x2, y2, layer, thickness, z = 0) {
  let s = pair(0, 'LINE');
  s += pair(8, layer);
  s += pair(10, fmt(x1)) + pair(20, fmt(y1)) + pair(30, fmt(z));
  s += pair(11, fmt(x2)) + pair(21, fmt(y2)) + pair(31, fmt(z));
  if (thickness) s += pair(39, fmt(thickness));
  return s;
}

function circle(x, y, r, layer, z = 0) {
  let s = pair(0, 'CIRCLE');
  s += pair(8, layer);
  s += pair(10, fmt(x)) + pair(20, fmt(y)) + pair(30, fmt(z));
  s += pair(40, fmt(r));
  return s;
}

function text(x, y, h, str, layer, z = 0) {
  let s = pair(0, 'TEXT');
  s += pair(8, layer);
  s += pair(10, fmt(x)) + pair(20, fmt(y)) + pair(30, fmt(z));
  s += pair(40, fmt(h));
  s += pair(1, String(str).replace(/\n/g, ' '));
  return s;
}

function polyline(points, layer, closed, z = 0) {
  // LWPOLYLINE (code 0 'LWPOLYLINE'), works in R12+ readers.
  let s = pair(0, 'LWPOLYLINE');
  s += pair(8, layer);
  s += pair(90, points.length);
  s += pair(70, closed ? 1 : 0);
  if (z) s += pair(38, fmt(z)); // elevation
  for (const [x, y] of points) {
    s += pair(10, fmt(x)) + pair(20, fmt(y));
  }
  return s;
}

function fmt(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '0.0';
  return v.toFixed(3);
}

function layerTable(layers) {
  let s = pair(0, 'SECTION') + pair(2, 'TABLES');
  s += pair(0, 'TABLE') + pair(2, 'LAYER') + pair(70, layers.length);
  for (const [name, color] of layers) {
    s += pair(0, 'LAYER');
    s += pair(2, name);
    s += pair(70, 0);
    s += pair(62, color);
    s += pair(6, 'CONTINUOUS');
  }
  s += pair(0, 'ENDTAB');
  s += pair(0, 'ENDSEC');
  return s;
}

export function specToDxf(spec) {
  // Support both the multi-level shape and a bare flat spec.
  const levels =
    Array.isArray(spec.levels) && spec.levels.length
      ? spec.levels
      : [{ name: 'Ground Floor', baseElevation: 0, walls: spec.walls, doors: spec.doors, windows: spec.windows, rooms: spec.rooms }];

  const bounds = spec.bounds || { width: 10000, height: 10000 };
  const topZ = levels.reduce((m, l) => Math.max(m, (l.baseElevation || 0) + (l.floorHeight || 3000)), 3000);

  // HEADER: declare millimetre units and drawing extents.
  let header = pair(0, 'SECTION') + pair(2, 'HEADER');
  header += pair(9, '$ACADVER') + pair(1, 'AC1009'); // R12
  header += pair(9, '$INSUNITS') + pair(70, 4); // 4 = millimetres
  header += pair(9, '$EXTMIN') + pair(10, '0.0') + pair(20, '0.0') + pair(30, '0.0');
  header += pair(9, '$EXTMAX') +
    pair(10, fmt(bounds.width)) + pair(20, fmt(bounds.height)) + pair(30, fmt(topZ));
  header += pair(0, 'ENDSEC');

  // One set of layers per level, e.g. "L1-WALLS", so floors can be toggled in CAD.
  const baseLayers = [
    ['WALLS', 7],
    ['DOORS', 3],
    ['WINDOWS', 5],
    ['ROOMS', 8],
    ['LABELS', 2],
  ];
  const layers = [];
  levels.forEach((_, i) => {
    for (const [name, color] of baseLayers) layers.push([`L${i + 1}-${name}`, color]);
  });
  const tables = layerTable(layers);

  let ents = pair(0, 'SECTION') + pair(2, 'ENTITIES');

  levels.forEach((lvl, i) => {
    const z = lvl.baseElevation || 0;
    const tag = `L${i + 1}-`;
    for (const w of lvl.walls || []) {
      ents += line(w.x1, w.y1, w.x2, w.y2, tag + 'WALLS', w.height || 2700, z);
    }
    for (const d of lvl.doors || []) {
      ents += circle(d.x, d.y, (d.width || 900) / 2, tag + 'DOORS', z);
    }
    for (const win of lvl.windows || []) {
      ents += circle(win.x, win.y, (win.width || 1000) / 2, tag + 'WINDOWS', z + 900);
    }
    for (const room of lvl.rooms || []) {
      if (room.points && room.points.length >= 3) {
        ents += polyline(room.points, tag + 'ROOMS', true, z);
        const cx = room.points.reduce((a, p) => a + p[0], 0) / room.points.length;
        const cy = room.points.reduce((a, p) => a + p[1], 0) / room.points.length;
        if (room.name) ents += text(cx, cy, 300, room.name, tag + 'LABELS', z);
      }
    }
  });
  ents += pair(0, 'ENDSEC');

  const eof = pair(0, 'EOF');
  return header + tables + ents + eof;
}
