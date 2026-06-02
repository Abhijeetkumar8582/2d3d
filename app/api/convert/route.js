import { NextResponse } from 'next/server';
import { visionExtract, llmNormalize } from '@/lib/gemini.js';
import { sanitizeSpec } from '@/lib/sanitize.js';
import { specToDxf } from '@/lib/dxf.js';
import { mockSpec } from '@/lib/mock.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req) {
  try {
    const { image, mimeType, notes } = await req.json();

    // Accept a raw base64 string or a data URL.
    let base64 = image || '';
    let mime = mimeType || 'image/png';
    const m = /^data:(.+?);base64,(.*)$/s.exec(base64);
    if (m) {
      mime = m[1];
      base64 = m[2];
    }
    // With no image (the "Try a sample" button) always show the built-in sample,
    // regardless of whether AI is configured.
    const hasImage = !!base64;

    let normalized;
    if (hasImage) {
      // Stage 1 — vision extraction (steered by the user's notes).
      const rawSpec = await visionExtract(base64, mime, notes);
      // Stage 2 — refinement / repair (notes honoured here too).
      normalized = await llmNormalize(rawSpec, notes);
    } else {
      normalized = mockSpec();
    }

    // Stage 3 — deterministic clean-up (guarantees valid geometry).
    const spec = sanitizeSpec(normalized);

    // Stage 4 — emit DXF.
    const dxf = specToDxf(spec);

    return NextResponse.json({
      spec,
      dxf,
      stats: {
        buildingType: spec.buildingType,
        floors: spec.levels.length,
        walls: spec.levels.reduce((n, l) => n + l.walls.length, 0),
        doors: spec.levels.reduce((n, l) => n + l.doors.length, 0),
        windows: spec.levels.reduce((n, l) => n + l.windows.length, 0),
        rooms: spec.levels.reduce((n, l) => n + l.rooms.length, 0),
        widthMm: Math.round(spec.bounds.width),
        depthMm: Math.round(spec.bounds.height),
      },
    });
  } catch (err) {
    console.error('convert failed:', err);
    return NextResponse.json(
      { error: err?.message || 'Conversion failed' },
      { status: 500 }
    );
  }
}
