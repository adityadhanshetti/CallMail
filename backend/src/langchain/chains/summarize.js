import { StringOutputParser } from '@langchain/core/output_parsers';
import { briefingPrompt } from '../prompts/index.js';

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

/**
 * The briefing is free text, so it is NOT requested as structured JSON: some Groq models return an
 * empty answer in JSON mode ("json_validate_failed"). One retry, then the caller's fallback is used.
 */
export function createBriefingChain(model, { maxWords, fallback }) {
  const chain = briefingPrompt.pipe(model).pipe(new StringOutputParser());
  return async function writeBriefing({ period, facts, language = 'English' }) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const text = (await chain.invoke({ period, facts, language, maxWords })).trim();
        if (countWords(text) >= 8) return enforceWordLimit(text, maxWords);
      } catch (err) {
        if (err?.status === 401 || err?.status === 429) throw err; // bad key / rate limit: retrying will not help
      }
    }
    if (fallback) return enforceWordLimit(fallback(), maxWords);
    throw new Error('The model returned no briefing');
  };
}

/** No-LLM fallback so the user still gets a briefing when there is nothing to reason about. */
export function emptyBriefing(period) {
  return `Good day! You have no new emails ${period}. Nothing needs your attention right now.`;
}
