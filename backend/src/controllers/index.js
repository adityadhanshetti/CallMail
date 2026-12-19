import { isValidObjectId } from 'mongoose';
import { clerkClient } from '@clerk/express';
import { asyncHandler, badRequest, notFound } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import * as prefs from '../services/preferenceService.js';
import * as gmail from '../services/gmailService.js';
import * as emails from '../services/emailService.js';
import * as summaries from '../services/summaryService.js';
import * as voice from '../services/voiceService.js';
import { Task } from '../models/Task.js';
import { markOverdue } from '../services/taskService.js';
import { DailyReport } from '../models/DailyReport.js';
import * as calls from '../services/callService.js';
import { verifyAudioLink, signAudioLink } from '../utils/crypto.js';
import { buildTwiml } from '../integrations/telephony/twilioProvider.js';
import { env } from '../config/env.js';
import { getAudioPath } from '../services/voiceService.js';

// Controllers stay thin: parse -> call a service -> shape the response.

export const onboarding = asyncHandler(async (req, res) => {
  // Store basic profile once so the dashboard can show who is signed in.
  const user = await clerkClient.users.getUser(req.userId).catch(() => null);
  await prefs.ensureUser(req.userId, { email: user?.primaryEmailAddress?.emailAddress, name: user?.fullName || undefined });
  res.json(await prefs.getOnboardingState(req.userId));
});

export const savePreferences = asyncHandler(async (req, res) => {
  res.json(await prefs.updatePreferences(req.userId, req.valid.body));
});

export const gmailAuthUrl = asyncHandler(async (req, res) => res.json({ url: gmail.getAuthUrl(req.userId) }));

// Google redirects the browser here; there is no Clerk session on this request, the signed `state` identifies the user.
export const gmailCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;
  const back = (q) => res.redirect(`${env.CLIENT_URL}/onboarding?${q}`);
  if (error) return back(`gmail=denied`);
  try {
    await gmail.handleCallback({ code: String(code), state: String(state) });
    return back('gmail=connected');
  } catch (err) {
    logger.warn('Gmail callback failed', { error: err.message });
    return back(`gmail=error&reason=${encodeURIComponent(err.code || 'FAILED')}`);
  }
});

export const gmailSync = asyncHandler(async (req, res) => res.json(await emails.syncAndProcess(req.userId)));
export const gmailRetry = asyncHandler(async (req, res) => res.json(await emails.retryFailed(req.userId)));
export const gmailDisconnect = asyncHandler(async (req, res) => {
  await gmail.disconnect(req.userId);
  res.json({ ok: true });
});

export const listEmails = asyncHandler(async (req, res) => res.json(await emails.listEmails(req.userId, req.valid.query)));

export const listTasks = asyncHandler(async (req, res) => {
  await markOverdue(req.userId);
  const status = req.query.status ? { status: String(req.query.status) } : {};
  res.json({ items: await Task.find({ clerkUserId: req.userId, ...status }).sort({ deadline: 1, createdAt: -1 }).limit(100).lean() });
});

export const updateTask = asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  if (!['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(status)) throw badRequest('Invalid status');
  const task = await Task.findOneAndUpdate({ _id: req.params.id, clerkUserId: req.userId }, { $set: { status } }, { returnDocument: 'after' });
  if (!task) throw notFound('Task not found');
  res.json(task);
});

export const createSummary = asyncHandler(async (req, res) => {
  const { hours, withAudio } = req.valid.body;
  let report = await summaries.generateSummary(req.userId, { hours });
  if (withAudio) report = await voice.generateAudio(req.userId, report._id);
  res.status(201).json(report);
});

export const listSummaries = asyncHandler(async (req, res) => res.json({ items: await summaries.listReports(req.userId) }));

export const createAudio = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Report not found');
  res.json(await voice.generateAudio(req.userId, req.params.id));
});

export const streamAudio = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Audio not available');
  const file = await voice.getAudioPath(req.userId, req.params.id);
  res.type('audio/wav').sendFile(file);
});

export const deleteReport = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Report not found');
  await DailyReport.deleteOne({ _id: req.params.id, clerkUserId: req.userId });
  res.json({ ok: true });
});

export const telephonyStatus = asyncHandler(async (_req, res) => res.json(calls.telephonyStatus()));
export const createCall = asyncHandler(async (req, res) => {
  const { reportId } = req.valid.body;
  res.status(201).json(await calls.placeCall(req.userId, { reportId, trigger: 'USER' }));
});
export const listCalls = asyncHandler(async (req, res) => res.json({ items: await calls.listCalls(req.userId) }));
export const getCall = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Call not found');
  res.json(await calls.getCall(req.userId, req.params.id));
});
export const endCall = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) throw notFound('Call not found');
  res.json(await calls.endCall(req.userId, req.params.id));
});

// Public (no Clerk session): the telephony provider fetches the audio with a short-lived signed link.
export const publicAudio = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id) || !verifyAudioLink(id, req.query.exp, req.query.sig)) throw notFound('Audio not available');
  const report = await DailyReport.findById(id).lean();
  if (!report) throw notFound('Audio not available');
  res.type('audio/wav').sendFile(await getAudioPath(report.clerkUserId, id));
});

// Public: Twilio fetches the call instructions here (signed, expiring link). Plays the Groq audio if ready.
export const publicTwiml = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id) || !verifyAudioLink(id, req.query.exp, req.query.sig, 'twiml')) throw notFound('Not available');
  const report = await DailyReport.findById(id).lean();
  if (!report) throw notFound('Not available');
  let audioUrl;
  if (report.audio?.status === 'READY' && env.PUBLIC_BASE_URL) {
    const { exp, sig } = signAudioLink(id);
    audioUrl = `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/api/public/audio/${id}?exp=${exp}&sig=${sig}`;
  }
  res.type('text/xml').send(buildTwiml({ audioUrl, script: report.script }));
});
