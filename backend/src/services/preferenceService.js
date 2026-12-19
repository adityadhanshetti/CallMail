import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { UserPreference } from '../models/UserPreference.js';
import { User } from '../models/User.js';
import { Integration } from '../models/Integration.js';
import { encrypt, decrypt } from '../utils/crypto.js';
import { badRequest } from '../utils/errors.js';
import { env } from '../config/env.js';

export async function ensureUser(clerkUserId, profile = {}) {
  await User.updateOne({ clerkUserId }, { $setOnInsert: { clerkUserId }, ...(profile.email ? { $set: profile } : {}) }, { upsert: true });
}

export async function getOrCreatePreferences(clerkUserId, { withKey = false } = {}) {
  const q = UserPreference.findOneAndUpdate({ clerkUserId }, { $setOnInsert: { clerkUserId } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true });
  if (withKey) q.select('+ai.groqApiKeyEncrypted');
  return q;
}

/** The user's own Groq key if saved, else the server-wide fallback from .env. */
export async function resolveGroqKey(clerkUserId) {
  const prefs = await getOrCreatePreferences(clerkUserId, { withKey: true });
  const enc = prefs.ai?.groqApiKeyEncrypted;
  return { apiKey: enc ? decrypt(enc) : env.GROQ_API_KEY || '', prefs };
}

/** Public view: secrets are replaced with booleans. */
export function toPublicPreferences(prefs, { hasGroqKey }) {
  const o = prefs.toObject();
  delete o.ai?.groqApiKeyEncrypted;
  return { ...o, ai: { ...o.ai, hasGroqKey } };
}

export function normalisePhone({ countryCode, number }) {
  const parsed = parsePhoneNumberFromString(String(number), countryCode);
  if (!parsed || !parsed.isValid()) throw badRequest('Enter a valid mobile number for the selected country');
  if (parsed.getType() && !['MOBILE', 'FIXED_LINE_OR_MOBILE'].includes(parsed.getType())) {
    throw badRequest('That looks like a landline. Please enter a mobile number');
  }
  return { countryCode: parsed.country || countryCode, e164: parsed.number };
}

export async function updatePreferences(clerkUserId, input) {
  const set = {};
  if (input.phone) {
    const { countryCode, e164 } = normalisePhone(input.phone);
    set['phone.countryCode'] = countryCode;
    set['phone.e164'] = e164;
  }
  if (input.callConsent !== undefined) {
    set['phone.callConsent'] = input.callConsent;
    set['phone.consentAt'] = input.callConsent ? new Date() : null;
  }
  for (const k of ['preferredCallTime', 'timezone', 'dailyBriefing', 'urgentNotifications', 'urgentCooldownMinutes', 'retentionDays']) {
    if (input[k] !== undefined) set[k] = input[k];
  }
  if (input.ai) {
    const { groqApiKey, ...rest } = input.ai;
    for (const [k, v] of Object.entries(rest)) if (v !== undefined) set[`ai.${k}`] = v;
    if (groqApiKey) set['ai.groqApiKeyEncrypted'] = encrypt(groqApiKey);
    if (groqApiKey === '') set['ai.groqApiKeyEncrypted'] = null; // explicit removal
  }
  await getOrCreatePreferences(clerkUserId);
  await UserPreference.updateOne({ clerkUserId }, { $set: set });
  return getOnboardingState(clerkUserId);
}

export async function getOnboardingState(clerkUserId) {
  const { apiKey, prefs } = await resolveGroqKey(clerkUserId);
  const gmail = await Integration.findOne({ clerkUserId, provider: 'gmail' });
  const steps = {
    gmail: gmail?.status === 'CONNECTED',
    phone: Boolean(prefs.phone?.e164 && prefs.phone?.callConsent),
    ai: Boolean(apiKey),
  };
  const completed = Object.values(steps).every(Boolean);
  await User.updateOne({ clerkUserId }, { $set: { onboardingCompleted: completed } });
  return {
    steps,
    completed,
    preferences: toPublicPreferences(prefs, { hasGroqKey: Boolean(apiKey) }),
    gmail: gmail ? { status: gmail.status, email: gmail.accountEmail, lastSyncAt: gmail.lastSyncAt, lastError: gmail.lastError } : null,
  };
}
