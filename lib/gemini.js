// AI client for the two understanding stages. All provider details are kept
// internal — callers only ever see provider-agnostic, friendly errors.
//
// Stage 1 (vision):   plan image     -> raw spec JSON
// Stage 2 (refine):   raw spec JSON  -> cleaned spec JSON

import { VISION_PROMPT, NORMALIZE_PROMPT, withUserInstructions } from './prompts.js';
import { mockSpec } from './mock.js';

const KEY = process.env.GEMINI_API_KEY;
const VISION_MODEL = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
const LLM_MODEL = process.env.GEMINI_LLM_MODEL || 'gemini-2.5-flash';
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export const usingMock = !KEY;

// User-facing messages — deliberately generic, never naming the provider.
const BUSY_MSG = 'The model service is busy right now. Please try again in a little while.';
const READ_MSG = "We couldn't read this plan clearly. Try a sharper image, or add a note describing it.";
const GENERIC_MSG = 'Something went wrong while building your model. Please try again.';

function friendly(err) {
  const raw = String(err?.message || err || '').toLowerCase();
  if (raw.includes('quota') || raw.includes('rate') || raw.includes('429') || raw.includes('exhausted') || raw.includes('overloaded') || raw.includes('503')) {
    return new Error(BUSY_MSG);
  }
  if (raw.includes('json') || raw.includes('response') || raw.includes('parse') || raw.includes('read')) {
    return new Error(READ_MSG);
  }
  return new Error(GENERIC_MSG);
}

// Low-level call. Auth goes in the `x-goog-api-key` header (works with both
// standard API keys and AI Studio session tokens).
async function generate(model, parts) {
  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.2 },
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`status ${res.status} ${body.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  if (!text) throw new Error('empty response');
  return text;
}

// Pull the first balanced JSON object out of a model response.
function extractJson(textOut) {
  if (!textOut) throw new Error('empty response');
  const fenced = textOut.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : textOut;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('no json in response');
  return JSON.parse(body.slice(start, end + 1));
}

// Stage 1: vision extraction. `notes` are the user's free-text instructions.
export async function visionExtract(imageBase64, mimeType, notes) {
  if (usingMock) return mockSpec();
  try {
    const text = await generate(VISION_MODEL, [
      { text: withUserInstructions(VISION_PROMPT, notes) },
      { inlineData: { mimeType: mimeType || 'image/png', data: imageBase64 } },
    ]);
    return extractJson(text);
  } catch (err) {
    throw friendly(err);
  }
}

// Stage 2: refinement / repair. User instructions are honoured here too.
export async function llmNormalize(spec, notes) {
  if (usingMock) return spec;
  try {
    const text = await generate(LLM_MODEL, [
      { text: withUserInstructions(NORMALIZE_PROMPT, notes) },
      { text: 'Here is the spec to repair:\n' + JSON.stringify(spec) },
    ]);
    return extractJson(text);
  } catch (err) {
    // If only the clean-up step fails, keep the raw extraction rather than
    // losing the user's result.
    if (spec && (spec.levels || spec.walls)) return spec;
    throw friendly(err);
  }
}
