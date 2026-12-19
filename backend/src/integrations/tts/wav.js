// Minimal WAV helpers: Orpheus accepts <=200 chars per call, so a briefing is synthesised in chunks
// and the PCM payloads are stitched into one valid WAV file.

function parseWav(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('TTS provider returned data that is not a WAV file');
  }
  let offset = 12;
  let fmt = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    let size = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ') {
      fmt = {
        channels: buf.readUInt16LE(start + 2),
        sampleRate: buf.readUInt32LE(start + 4),
        bitsPerSample: buf.readUInt16LE(start + 14),
      };
    } else if (id === 'data') {
      // Streaming encoders may write 0 / 0xFFFFFFFF as the size; clamp to what we actually have.
      if (size === 0 || size === 0xffffffff || start + size > buf.length) size = buf.length - start;
      if (!fmt) throw new Error('WAV data chunk found before fmt chunk');
      return { ...fmt, pcm: buf.subarray(start, start + size) };
    }
    offset = start + size + (size % 2);
  }
  throw new Error('WAV file has no data chunk');
}

export function buildWav({ channels, sampleRate, bitsPerSample, pcm }) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE((channels * bitsPerSample) / 8, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Joins WAV buffers (same format) with a short silence between chunks. Returns { buffer, durationSeconds }. */
export function concatWav(buffers, gapMs = 150) {
  const parts = buffers.map(parseWav);
  const { channels, sampleRate, bitsPerSample } = parts[0];
  for (const p of parts) {
    if (p.channels !== channels || p.sampleRate !== sampleRate || p.bitsPerSample !== bitsPerSample) {
      throw new Error('Cannot join WAV chunks with different formats');
    }
  }
  const frameBytes = (channels * bitsPerSample) / 8;
  const gap = Buffer.alloc(Math.round((sampleRate * gapMs) / 1000) * frameBytes);
  const pcm = Buffer.concat(parts.flatMap((p, i) => (i < parts.length - 1 ? [p.pcm, gap] : [p.pcm])));
  const durationSeconds = pcm.length / frameBytes / sampleRate;
  return { buffer: buildWav({ channels, sampleRate, bitsPerSample, pcm }), durationSeconds };
}
