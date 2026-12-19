import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireUser, validate } from '../middleware/index.js';
import * as c from '../controllers/index.js';
import { preferencesSchema, emailQuerySchema, summaryBodySchema, callBodySchema } from '../validators/index.js';

const router = Router();
const heavy = rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, slow down.' } } });

router.get('/health', (_req, res) => res.json({ ok: true }));

// Google redirects the browser here without a Clerk session; identity comes from the signed `state`.
router.get('/gmail/callback', c.gmailCallback);

router.get('/public/audio/:id', c.publicAudio);
router.all('/public/twiml/:id', c.publicTwiml); // Twilio requests the call script with POST by default

router.use(requireUser);

router.get('/onboarding', c.onboarding);
router.put('/preferences', validate(preferencesSchema), c.savePreferences);

router.get('/gmail/auth-url', c.gmailAuthUrl);
router.post('/gmail/sync', heavy, c.gmailSync);
router.post('/gmail/retry-failed', heavy, c.gmailRetry);
router.post('/gmail/disconnect', c.gmailDisconnect);

router.get('/emails', validate(emailQuerySchema, 'query'), c.listEmails);
router.get('/tasks', c.listTasks);
router.patch('/tasks/:id', c.updateTask);

router.get('/summaries', c.listSummaries);
router.post('/summaries', heavy, validate(summaryBodySchema), c.createSummary);
router.post('/summaries/:id/audio', heavy, c.createAudio);
router.get('/summaries/:id/audio', c.streamAudio);
router.delete('/summaries/:id', c.deleteReport);

router.get('/telephony/status', c.telephonyStatus);
router.get('/calls', c.listCalls);
router.post('/calls', heavy, validate(callBodySchema), c.createCall);
router.get('/calls/:id', c.getCall);
router.post('/calls/:id/end', c.endCall);

export default router;
