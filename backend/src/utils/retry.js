const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Retry with exponential backoff + jitter. Only retries when shouldRetry(err) is true (default: 429/5xx/network). */
export async function withRetry(fn, { retries = 3, baseMs = 500, shouldRetry = defaultShouldRetry } = {}) {
  let attempt = 0;
  for (;;) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !shouldRetry(err)) throw err;
      await sleep(baseMs * 2 ** attempt + Math.random() * 200);
      attempt += 1;
    }
  }
}

function defaultShouldRetry(err) {
  const status = err?.status ?? err?.response?.status ?? err?.code;
  return status === 429 || (typeof status === 'number' && status >= 500) || ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'].includes(status);
}
