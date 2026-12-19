import { env } from '../../config/env.js';
import { withRetry } from '../../utils/retry.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const base = () => `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}`;
const authHeader = () => `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`;

const xml = (s) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

/** Plays the Groq-generated audio when a public URL is available, otherwise lets Twilio read the script. */
export function buildTwiml({ audioUrl, script }) {
  const body = audioUrl ? `<Play>${xml(audioUrl)}</Play>` : `<Say language="en-IN">${xml(script)}</Say>`;
  return `<Response><Pause length="1"/>${body}</Response>`;
}

async function twilio(path, { method = 'GET', form } = {}) {
  const res = await fetch(`${base()}${path}`, {
    method,
    headers: { Authorization: authHeader(), ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new AppError(`${data.message || `Twilio error ${res.status}`}${data.code ? ` (Twilio error ${data.code})` : ''}`, res.status === 429 ? 429 : 502, 'TELEPHONY_ERROR');
    logger.warn('Twilio rejected request', { httpStatus: res.status, twilioCode: data.code, moreInfo: data.more_info });
    err.status = res.status; // lets withRetry back off on 429/5xx only
    err.twilioCode = data.code;
    throw err;
  }
  return data;
}

/**
 * Twilio Programmable Voice adapter (paid; trial accounts can only call numbers verified in the console).
 * Docs: https://www.twilio.com/docs/voice/api/call-resource
 */
export const twilioProvider = {
  name: 'twilio',
  live: true,

  assertConfigured() {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
      throw new AppError('Twilio is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER in backend/.env', 412, 'TELEPHONY_NOT_CONFIGURED');
    }
  },

  async initiateCall(to, { audioUrl, script, twimlUrl }) {
    this.assertConfigured();
    // Trial accounts may not send inline TwiML ("limited parameter access"), so when a public URL exists
    // Twilio fetches the call instructions from it instead. Inline TwiML remains the fallback.
    const instructions = twimlUrl ? { Url: twimlUrl } : { Twiml: buildTwiml({ audioUrl, script }) };
    const form = { To: to, From: env.TWILIO_FROM_NUMBER, ...instructions };
    logger.info('Twilio create call', { mode: twimlUrl ? 'url' : 'inline-twiml', params: Object.keys(form), urlHost: twimlUrl ? new URL(twimlUrl).host : undefined });
    const data = await withRetry(() => twilio('/Calls.json', { method: 'POST', form }), { retries: 2 });
    return { providerCallId: data.sid, status: data.status };
  },

  async getCallStatus(id) {
    this.assertConfigured();
    const d = await withRetry(() => twilio(`/Calls/${id}.json`));
    return { status: d.status, durationSeconds: d.duration ? Number(d.duration) : undefined };
  },

  async endCall(id) {
    this.assertConfigured();
    // Twilio ends a live call (or cancels a ringing one) when Status is set to "completed".
    const d = await twilio(`/Calls/${id}.json`, { method: 'POST', form: { Status: 'completed' } });
    return { providerCallId: id, status: d.status };
  },
};
