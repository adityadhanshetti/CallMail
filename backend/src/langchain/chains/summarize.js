import { briefingPrompt } from '../prompts/index.js';
import { briefingSchema } from '../schemas/analysis.js';

export const countWords = (t) => (t.trim().match(/\S+/g) || []).length;

/**
 * Deterministic length guard: keep whole sentences until the word budget is used.
 * Guarantees the briefing is short enough for <1 minute even if the LLM overshoots.
 */
export function enforceWordLimit(text, maxWords) {
  const clean = text.replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim();
  if (countWords(clean) <= maxWords) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  let out = '';
  for (const s of sentences) {
    if (countWords(`${out} ${s}`) > maxWords) break;
    out = `${out} ${s}`.trim();
  }
  // A single over-long sentence: hard-cut on words.
  return out || `${clean.split(/\s+/).slice(0, maxWords).join(' ')}.`;
}

export function createBriefingChain(model, { maxWords }) {
  const chain = briefingPrompt.pipe(model.withStructuredOutput(briefingSchema, { name: 'briefing' }));
  return async function writeBriefing({ period, facts, language = 'English' }) {
    const out = briefingSchema.parse(await chain.invoke({ period, facts, language, maxWords }));
    return enforceWordLimit(out.script, maxWords);
  };
}

/** No-LLM fallback so the user still gets a briefing when there is nothing to reason about. */
export function emptyBriefing(period) {
  return `Good day! You have no new emails ${period}. Nothing needs your attention right now.`;
}
