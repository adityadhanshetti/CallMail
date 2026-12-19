import crypto from 'node:crypto';
import { env } from '../config/env.js';

// AES-256-GCM. Output format: iv:authTag:ciphertext (all base64).
const key = () => Buffer.from(env.ENCRYPTION_KEY, 'hex');

export function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join(':');
}

export function decrypt(payload) {
  const [iv, tag, data] = payload.split(':').map((p) => Buffer.from(p, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

// Signed, expiring OAuth `state` so the unauthenticated Google callback can be tied to a user.
export function signState(userId, ttlMs = 10 * 60 * 1000) {
  const body = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + ttlMs })).toString('base64url');
  const sig = crypto.createHmac('sha256', env.OAUTH_STATE_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState(state) {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', env.OAUTH_STATE_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const { u, e } = JSON.parse(Buffer.from(body, 'base64url').toString());
  return e > Date.now() ? u : null;
}

// Short-lived signed link so a telephony provider (which has no login) can fetch ONE audio file.
// purpose keeps a link for one use ("audio" file, "twiml" call script) from working for the other.
const audioSig = (reportId, exp, purpose) => crypto.createHmac('sha256', env.OAUTH_STATE_SECRET).update(`${purpose}:${reportId}:${exp}`).digest('base64url');

export function signAudioLink(reportId, ttlMs = 15 * 60 * 1000, purpose = 'audio') {
  const exp = Date.now() + ttlMs;
  return { exp, sig: audioSig(reportId, exp, purpose) };
}

export function verifyAudioLink(reportId, exp, sig, purpose = 'audio') {
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const a = Buffer.from(String(sig));
  const b = Buffer.from(audioSig(reportId, Number(exp), purpose));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
