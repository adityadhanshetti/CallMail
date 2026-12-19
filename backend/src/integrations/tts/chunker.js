import { TTS_MAX_CHARS } from '../../constants/index.js';

/** Splits text into <=max-char chunks on sentence (then clause, then word) boundaries. */
export function chunkForTts(text, max = TTS_MAX_CHARS - 10) {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  const chunks = [];
  let current = '';
  const push = (s) => {
    if (s) chunks.push(s);
  };
  const flushWords = (sentence) => {
    let line = '';
    // A single token longer than `max` (e.g. a URL) is hard-split so no chunk can exceed the API limit.
    const words = sentence.split(' ').flatMap((w) => (w.length > max ? w.match(new RegExp(`.{1,${max}}`, 'g')) : [w]));
    for (const word of words) {
      if ((line + ' ' + word).trim().length > max) {
        push(line.trim());
        line = word;
      } else line = `${line} ${word}`;
    }
    return line.trim();
  };
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      push(current);
      current = '';
      push(flushWords(s));
    } else if ((current + ' ' + s).trim().length > max) {
      push(current);
      current = s;
    } else {
      current = `${current} ${s}`.trim();
    }
  }
  push(current);
  return chunks;
}
