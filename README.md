<div align="center">

# CallMail Email Secretary

**An AI secretary that reads your Gmail, pulls out what needs doing, and phones you a one-minute spoken briefing.**

[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.9-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![React](https://img.shields.io/badge/react-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![MongoDB](https://img.shields.io/badge/mongodb-local-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/try/download/community)
[![LangChain](https://img.shields.io/badge/langchain.js-groq-1C3C3C)](https://js.langchain.com)
[![Tests](https://img.shields.io/badge/tests-30%20passing-brightgreen)](#testing)

</div>

CallMail Email Secretary runs entirely on your own machine. It connects to Gmail with read-only access, classifies and prioritises each new email with an LLM plus deterministic rules, extracts tasks and deadlines, writes a briefing short enough to be spoken in under a minute, turns it into audio, and calls your mobile to read it to you.

> **Local by design.** Nothing is hosted. Your data lives in a local MongoDB, and the only outside services are Clerk (sign-in), Google (Gmail), Groq (AI and voice) and, if you turn on real calls, Twilio.

---

## Table of contents

- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup, step by step](#setup-step-by-step)
- [Configuration reference](#configuration-reference)
- [Using the application](#using-the-application)
- [Phone calls](#phone-calls)
- [Cost control](#cost-control)
- [API reference](#api-reference)
- [Security](#security)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Limitations and roadmap](#limitations-and-roadmap)
- [Credits](#credits)

---

## Features

| Area | What you get |
|---|---|
| **Sign-in** | Clerk authentication (email or Google). Every record is tied to your Clerk user ID. |
| **Onboarding** | Three steps: connect Gmail, add your mobile number with explicit call consent, add your Groq key and preferences. |
| **Email intelligence** | Category (10 types), priority P0 to P4, importance score, one-line summary, tasks, dates, organisations, amounts. Every AI answer is validated with Zod. |
| **Safer prioritising** | Deterministic rules can raise urgency (interviews, security alerts, payments due, imminent deadlines) and cap promotional or spam mail, so an email shouting "URGENT" cannot trigger a call. |
| **Tasks** | Extracted automatically, de-duplicated across emails, and flagged overdue. You can tick them off. |
| **Voice briefing** | A summary of at most 110 words, spoken in under 60 seconds by Groq's Orpheus voice, with a player and waveform. |
| **Phone calls** | On demand, once a day at your chosen time, or immediately for a genuine urgent email. Provider-independent adapter with a free simulated provider and a Twilio provider. |
| **Dashboard** | Overview, searchable and filterable email list, tasks, briefings, call history, settings. |

## How it works

```mermaid
flowchart TD
    A[Clerk sign-in] --> B[Gmail OAuth, read-only]
    B --> C[Fetch newest emails<br/>skip ones already stored]
    C --> D{Gmail marked it<br/>promo or spam?}
    D -- yes --> E[Rules only, no AI call]
    D -- no --> F[One structured LLM call<br/>validated with Zod]
    F --> G[Deterministic priority rules]
    E --> H[(MongoDB)]
    G --> H
    H --> I[Tasks with duplicate merge]
    H --> J[Briefing: DB counts +<br/>LLM wording, max 110 words]
    J --> K[Groq Orpheus voice<br/>chunks joined into one WAV]
    K --> L[Telephony adapter]
    L --> M[Your mobile]
    H -. urgent P0 email .-> L
```

1. **Fetch.** The newest emails (default 10) are pulled from Gmail. Message IDs are unique per user, so nothing is processed twice.
2. **Analyse.** Mail Gmail already labelled promotions or spam is classified by rules at no AI cost. Everything else gets one structured LLM call, and the result is checked again with a Zod schema.
3. **Adjust.** Rules in `priorityRules.js` have the final say on urgency. Invalid or ambiguous deadlines are dropped and marked "unclear" rather than guessed.
4. **Store.** Emails, tasks and analysis go to MongoDB.
5. **Summarise.** Counts come from the database, never from the AI. The AI only phrases the top items. The word limit is enforced in code.
6. **Speak.** Groq's voice reads the briefing in chunks of at most 200 characters, which are joined into one WAV file. If the audio would pass 60 seconds, the script is trimmed and regenerated.
7. **Call.** A telephony provider dials your saved number and plays the briefing.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, TanStack Query, Axios, Lucide icons, Clerk React |
| Backend | Node.js (ES modules), Express 5, Zod, Winston, Helmet, express-rate-limit, node-cron |
| Auth | Clerk (`@clerk/react`, `@clerk/express`) |
| Database | MongoDB Community Server with Mongoose |
| AI | LangChain.js with Groq (`@langchain/groq`), Zod structured output |
| Voice | Groq Orpheus text-to-speech (`canopylabs/orpheus-v1-english`) |
| Email | Gmail API with Google OAuth 2.0 (`gmail.readonly`) |
| Calls | Telephony adapter: `mock` (default) and `twilio` |
| Tooling | npm, nodemon, ESLint, Node's built-in test runner |

## Project structure

```
Email Secretary/
├── README.md
├── backend/                         Express API, AI pipeline, jobs
│   ├── server.js                    Entry point: DB, HTTP server, background jobs
│   ├── .env.example                 All backend settings, documented
│   ├── src/
│   │   ├── app.js                   Express app: security, CORS, rate limits, routes
│   │   ├── config/env.js            Zod-validated environment, fails fast with clear errors
│   │   ├── constants/               Categories, priorities, voices, models
│   │   ├── database/connect.js      MongoDB connection
│   │   ├── models/                  User, UserPreference, Integration, Email, Task,
│   │   │                            DailyReport, CallLog
│   │   ├── routes/ controllers/     Thin HTTP layer
│   │   ├── validators/              Request schemas (Zod)
│   │   ├── middleware/              Auth guard, validation, error handling
│   │   ├── services/                Business logic
│   │   │   ├── emailService.js      Fetch, dedupe, analyse, store
│   │   │   ├── priorityRules.js     Deterministic priority rules
│   │   │   ├── taskService.js       Task creation and de-duplication
│   │   │   ├── summaryService.js    Facts from the database, briefing script
│   │   │   ├── voiceService.js      Text to audio, file storage, ownership checks
│   │   │   ├── callService.js       Consent, limits, calls, urgent alerts
│   │   │   ├── gmailService.js      OAuth connect, token storage, disconnect
│   │   │   └── preferenceService.js Settings, phone validation, onboarding state
│   │   ├── integrations/
│   │   │   ├── gmail/               OAuth, API client, MIME and HTML parsing
│   │   │   ├── tts/                 Groq voice adapter, chunker, WAV joiner
│   │   │   └── telephony/           Provider interface, mock provider, Twilio provider
│   │   ├── langchain/
│   │   │   ├── chains/              Email analysis chain, briefing chain
│   │   │   ├── prompts/ schemas/    Prompts and Zod output schemas
│   │   │   └── model.js             Groq chat model factory
│   │   ├── jobs/poller.js           Email polling, daily briefing calls, retention purge
│   │   └── utils/                   Logger (secrets redacted), AES-GCM crypto, retry
│   ├── tests/                       30 tests, no external services needed
│   ├── logs/                        Runtime logs (git-ignored)
│   └── storage/audio/               Generated briefing audio (git-ignored)
└── frontend/                        React single-page app
    ├── .env.example
    ├── vite.config.js               Dev server on :5173, proxies /api to :5000
    └── src/
        ├── main.jsx                 Providers: Clerk, TanStack Query, router, toasts
        ├── App.jsx                  Routes and sign-in layout
        ├── index.css                Design tokens (graphite ramp, amber accent)
        ├── routes/guards.jsx        Require sign-in, require finished onboarding
        ├── services/api.js          Axios client with Clerk token
        ├── hooks/                   Onboarding state, mail sync
        ├── pages/                   Overview, Emails, Tasks, Briefing, Calls,
        │                            Settings, Onboarding
        └── components/
            ├── ui/                  Buttons, cards, inputs, tags, states
            ├── layout/              Sidebar shell
            ├── onboarding/          Gmail, phone and AI forms
            ├── briefing/            Player with waveform, Call me button
            ├── emails/              Email row
            └── LineLamp.jsx         The phone-line status lamp
```

## Prerequisites

| Requirement | Version | Check |
|---|---|---|
| Node.js | 20.9 or newer | `node -v` |
| npm | any recent | `npm -v` |
| Git | any recent | `git --version` |
| MongoDB Community Server | running locally on port 27017 | see below |
| A Google account | with Gmail | |
| Accounts (free tiers are enough to start) | Clerk, Google Cloud, Groq | set up below |
| Twilio account | only for real calls | optional |

Check that MongoDB is running (Windows PowerShell):

```powershell
Get-Service -Name MongoDB*
```

Status should be `Running`. If it is not installed, get MongoDB Community Server from https://www.mongodb.com/try/download/community and choose "Install as a Service".

## Setup, step by step

### 1. Get the code and install packages

```powershell
cd "D:\Email Secretary\backend";  npm install
cd "D:\Email Secretary\frontend"; npm install
```

### 2. Clerk (sign-in)

1. Go to https://dashboard.clerk.com and create an application.
2. Under **User & Authentication**, enable **Email address** (and **Google** if you like). **Turn phone-number sign-in off**: Clerk does not support SMS codes for Indian numbers. The phone number you give this app is a separate field that is only used for calls.
3. Open **API Keys** and copy the **Publishable key** (`pk_test_...`) and the **Secret key** (`sk_test_...`).

The frontend uses `@clerk/react` (Clerk Core 3). The older `@clerk/clerk-react` package is rejected by Clerk with an "outdated version" error.

### 3. Google (Gmail API)

1. Open https://console.cloud.google.com and create a project.
2. **APIs & Services → Library**: search for **Gmail API** and click **Enable**.
3. **OAuth consent screen** (Google Auth Platform): choose **External**, fill in an app name and your email.
4. Under **Audience → Test users**, add every Gmail address you will connect. Without this Google shows "Access blocked ... error 403 access_denied".
5. Under **Data Access (Scopes)**, add `https://www.googleapis.com/auth/gmail.readonly`.
6. **Credentials → Create credentials → OAuth client ID → Web application**. Add this **exact** authorised redirect URI:
   ```
   http://localhost:5000/api/gmail/callback
   ```
7. Copy the **Client ID** and **Client secret**.

While the app is in *Testing* mode, Google warns that the app is unverified (click **Advanced → Go to app**) and connections expire after 7 days, so reconnect weekly. You do not need to publish the app for personal use.

### 4. Groq (AI and voice)

1. Create an API key at https://console.groq.com/keys.
2. Open the Groq console **Playground → Text to Speech**, select `canopylabs/orpheus-v1-english`, and accept the model terms if asked.
3. You will paste the key into the app during onboarding. It is stored encrypted. Text to speech is a paid Groq model; see [Cost control](#cost-control).

### 5. Environment files

```powershell
cd "D:\Email Secretary\backend"
copy .env.example .env
node -e "const c=require('crypto');console.log('ENCRYPTION_KEY='+c.randomBytes(32).toString('hex'));console.log('OAUTH_STATE_SECRET='+c.randomBytes(24).toString('hex'))"
```

Open `backend\.env` and paste the two generated lines, plus the Clerk and Google values. Then:

```powershell
cd "D:\Email Secretary\frontend"
copy .env.example .env
```

Set `VITE_CLERK_PUBLISHABLE_KEY` in `frontend\.env` to the same publishable key. Never commit either `.env` file; both are git-ignored. See the [configuration reference](#configuration-reference) for every setting.

### 6. Run

Use two terminals:

```powershell
cd "D:\Email Secretary\backend";  npm run dev
```

```powershell
cd "D:\Email Secretary\frontend"; npm run dev
```

Open http://localhost:5173.

A healthy backend start looks like this:

```
MongoDB connected
API listening on http://localhost:5000
Background jobs scheduled (email polling, daily briefing calls, retention purge)
```

If the backend exits immediately, it prints exactly which `.env` value is missing or invalid.

## Configuration reference

### `backend/.env`

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | no | `5000` | API port |
| `CLIENT_URL` | no | `http://localhost:5173` | Where the browser app runs (CORS and OAuth redirects) |
| `SERVER_URL` | no | `http://localhost:5000` | This API's address |
| `MONGODB_URI` | no | `mongodb://127.0.0.1:27017/email_secretary` | Database |
| `CLERK_PUBLISHABLE_KEY` | yes | | Clerk publishable key |
| `CLERK_SECRET_KEY` | yes | | Clerk secret key (server only) |
| `GOOGLE_CLIENT_ID` | yes | | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | yes | | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | no | `http://localhost:5000/api/gmail/callback` | Must match Google exactly |
| `ENCRYPTION_KEY` | yes | | 64 hex characters. Encrypts Gmail tokens and Groq keys at rest |
| `OAUTH_STATE_SECRET` | yes | | Signs OAuth state and public call links |
| `GROQ_API_KEY` | no | | Optional server-wide fallback; users normally save their own |
| `GROQ_DEFAULT_MODEL` | no | `openai/gpt-oss-20b` | Default LLM |
| `GROQ_TTS_MODEL` | no | `canopylabs/orpheus-v1-english` | Voice model |
| `EMAIL_FETCH_LIMIT` | no | `10` | Emails fetched per sync (1 to 50) |
| `SUMMARY_MAX_WORDS` | no | `110` | Briefing word cap (40 to 140) |
| `TELEPHONY_PROVIDER` | no | `mock` | `mock` or `twilio` |
| `TWILIO_ACCOUNT_SID` | for Twilio | | Starts with `AC` |
| `TWILIO_AUTH_TOKEN` | for Twilio | | Keep secret |
| `TWILIO_FROM_NUMBER` | for Twilio | | Your Twilio number, E.164 (`+1...`) |
| `PUBLIC_BASE_URL` | for Twilio trial / Groq voice on calls | | Public https tunnel address to port 5000 |
| `CALL_MIN_GAP_MINUTES` | no | `10` | Minimum gap between calls you trigger yourself |

`backend/.env.example` is the authoritative list; check it if a name above has drifted.

### `frontend/.env`

| Variable | Required | Purpose |
|---|---|---|
| `VITE_CLERK_PUBLISHABLE_KEY` | yes | Clerk publishable key |

## Using the application

### First run

1. **Sign up** on the sign-in screen. You are sent to onboarding automatically.
2. **Step 1, Connect Gmail.** Click *Connect Gmail with Google*, pick the account you added as a test user, and approve read-only access. You return to the app with the address shown as connected.
3. **Step 2, Your phone.** Choose your country, enter your mobile number, set the briefing time, choose whether you want a daily briefing and urgent alerts, and tick the consent box. No call is ever placed without this consent.
4. **Step 3, AI settings.** Paste your Groq API key, choose a model and voice, and set how often mail is checked.
5. Click **Finish**.

### Day to day

| Page | What to do there |
|---|---|
| **Overview** | Click **Fetch latest 10** to read new mail. See counts, your latest briefing with its player, a short "Needs you" list of urgent and important mail, and recent emails. |
| **Emails** | Search, filter by category or priority, and open the original in Gmail. Each row shows priority, summary, category and whether action is required. |
| **Tasks** | See open, overdue and completed tasks pulled from your mail. Tick a box to complete one. A task with no clear date shows "Deadline unclear". |
| **Voice briefing** | Pick a period and click **Write summary** (text only) or **Summary and voice** (text plus audio). Play it, seek on the waveform, delete old ones, or press **Call me**. |
| **Calls** | Press **Call me now**, watch the line lamp, hang up with **End**, and read the history of every call. The Line panel shows the provider, your masked number, consent and schedule. |
| **Settings** | Change Gmail, phone, consent, briefing time, urgent alerts, Groq key, model, voice and check frequency. |

### The line lamp

The small lamp in the sidebar and on each call row shows the state of your phone line: dim when idle, blinking amber while ringing, steady amber while you are on the line, green when completed, red when failed.

### Priorities

| Level | Meaning | Typical triggers |
|---|---|---|
| P0 | Urgent | Interview moved to tomorrow, deadline within hours, security alert needing action |
| P1 | Important | Interviews, security notices, payments due, deadlines |
| P2 | Normal | Everyday mail |
| P3 | Low | Low-value notifications |
| P4 | Ignore | Promotions and spam |

## Phone calls

Calls go through a provider-independent adapter in `backend/src/integrations/telephony`. Every provider implements `initiateCall`, `getCallStatus` and `endCall`.

| Provider | Behaviour | Cost |
|---|---|---|
| `mock` (default) | Simulates connecting, ringing, answering and completion, and records history. **Nothing is dialled.** | Free |
| `twilio` | Places a real call to your saved number | Paid |

There is no free way to dial Indian mobile numbers, which is why the simulated provider is the default. To add another provider, write one file with the same three methods and register it in `integrations/telephony/index.js`.

### When a call is placed

| Trigger | Rule |
|---|---|
| **Call me** button | You press it. Minimum 10 minutes between your own calls. Real providers ask you to confirm first. |
| **Daily briefing** | Once per local day, after your preferred time (within a 3 hour window). A failed attempt is not retried that day. |
| **Urgent alert** | Only for a genuine P0 email (never promotional or spam), only if enabled, with your cooldown (default 120 minutes). Uses a fixed short script, so no AI cost. |

A call is **never** placed without a saved number and recorded consent. The call log stores only a masked number.

### Try it with the simulated provider

1. Make sure `TELEPHONY_PROVIDER=mock` (the default) and restart the backend.
2. Open **Calls → Call me now**. Watch the lamp go from connecting to ringing to on-the-line to completed. Nothing rings; the history is real.

### Turn on real calls with Twilio

1. Create a Twilio account and note your **Account SID** and **Auth Token** (Console home, *Account Info*).
2. Get a Voice-capable Twilio phone number to use as the caller ID.
3. In **Voice → Settings → Geo permissions**, enable the country you will call (India).
4. On a trial account, add your mobile under **Phone Numbers → Verified Caller IDs**. Trial calls begin with a Twilio message.
5. **Start a tunnel.** Twilio's servers cannot reach `localhost`, and trial accounts must fetch call instructions from a public address:
   ```powershell
   winget install --id Cloudflare.cloudflared
   cloudflared tunnel --url http://localhost:5000
   ```
   It prints an address like `https://random-words.trycloudflare.com`. (`ngrok http 5000` also works.)
6. Edit `backend\.env`:
   ```
   TELEPHONY_PROVIDER=twilio
   TWILIO_ACCOUNT_SID=AC...
   TWILIO_AUTH_TOKEN=...
   TWILIO_FROM_NUMBER=+1...
   PUBLIC_BASE_URL=https://random-words.trycloudflare.com
   ```
   Use the https address only, with no `/api` and no trailing slash.
7. Restart the backend. **Calls → Line** should say *Twilio (real calls)* and *Groq voice*.
8. Press **Call me now** and confirm.

**How it works under the hood.** Twilio is given a signed, 15-minute link to a small script endpoint. It fetches the call instructions there, which tell it to play a signed, 15-minute link to the one audio file. Nothing else on your machine is reachable.

**Things to remember**
- The free tunnel address changes whenever you restart the tunnel. Update `PUBLIC_BASE_URL` and restart the backend each time.
- The tunnel and the backend must both be running when a call is placed, including scheduled daily calls.
- Without `PUBLIC_BASE_URL` the app sends inline instructions in which Twilio reads the briefing in its own voice. Trial accounts reject that method, so a trial account needs the tunnel. Paid accounts work either way.
- Indian carriers may label or block calls from foreign caller IDs. That is outside this app's control.

## Cost control

| Technique | Effect |
|---|---|
| Gmail-labelled promotions and spam skip the AI | No tokens spent on bulk mail |
| One LLM call per new email | Classification, priority and extraction in a single call |
| Stored emails are never re-analysed | Re-fetching costs nothing |
| Bodies cut to 3,500 characters before the AI | Bounded input |
| No important mail means a fixed-template briefing | Zero AI tokens for quiet days |
| Briefing capped at 110 words, enforced in code | Short audio, short bill |
| Audio only generated on request | You choose when to pay for voice |
| Urgent alerts use a fixed template | No AI call |

Groq lists the Orpheus voice at **$22 per million characters**. A 110-word briefing is about 700 characters, so roughly **$0.015 per briefing**. Twilio charges per call minute. Check both providers' current pricing yourself.

## API reference

All routes are under `/api`. Everything except the four public routes needs a Clerk bearer token.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Public liveness check |
| GET | `/gmail/callback` | Public. Google's OAuth redirect, identified by a signed state |
| GET | `/public/audio/:id` | Public. Signed, expiring link used by the telephony provider |
| ALL | `/public/twiml/:id` | Public. Signed, expiring call script used by Twilio |
| GET | `/onboarding` | Step status and public preferences |
| PUT | `/preferences` | Phone, consent, schedule, AI settings (the Groq key is write-only) |
| GET | `/gmail/auth-url` | Google consent URL |
| POST | `/gmail/sync` | Fetch and analyse the latest emails |
| POST | `/gmail/retry-failed` | Re-run analysis for emails that failed |
| POST | `/gmail/disconnect` | Revoke the token and disconnect |
| GET | `/emails` | Paginated list. Query: `q`, `category`, `priority`, `from`, `page`, `pageSize` |
| GET, PATCH | `/tasks`, `/tasks/:id` | List tasks, change status |
| GET, POST | `/summaries` | List briefings, create one `{ hours, withAudio }` |
| POST, GET | `/summaries/:id/audio` | Generate audio, stream it |
| DELETE | `/summaries/:id` | Delete a briefing |
| GET | `/telephony/status` | Active provider and whether it is configured |
| GET, POST | `/calls` | Call history, place a call `{ reportId? }` |
| GET | `/calls/:id` | Refresh a call's status from the provider |
| POST | `/calls/:id/end` | Hang up |

Errors use one shape: `{ "error": { "code": "...", "message": "...", "details": [...] } }`. The route list is in `backend/src/routes/index.js`; check it if a path above has drifted.

## Security

- **Minimum Gmail access.** The scope is `gmail.readonly`. The app cannot send, modify or delete mail, and never sees your password.
- **Secrets at rest.** Gmail refresh tokens and Groq keys are encrypted with AES-256-GCM. They are never returned by the API and are redacted from logs.
- **Email is untrusted input.** Email text is wrapped as data, the model has no tools in this stage, its output is schema-validated, and deterministic rules decide final urgency. Promotional text claiming urgency is capped.
- **Ownership checks.** Every query is scoped to the signed-in Clerk user. Audio files are served only through ownership-checked routes or short-lived signed links.
- **Signed public links.** Links given to Twilio are HMAC-signed, expire after 15 minutes, and each works for one purpose only.
- **Consent first.** No call without a saved number and recorded consent. Call logs keep only a masked number.
- **Hardening.** Helmet, CORS limited to the app origin, rate limits (stricter on sync, summaries and calls), request-size limits, input validation with Zod.

Never commit `.env` files. If a secret leaks, rotate it at its provider (Twilio Auth Token, Groq key, Google client secret, Clerk secret key) and update `.env`.

## Testing

```powershell
cd "D:\Email Secretary\backend"
npm test        # 30 tests
npm run lint
```

```powershell
cd "D:\Email Secretary\frontend"
npm run lint
npm run build
```

The backend tests use a separate MongoDB database (`email_secretary_test`) and fake AI and voice providers. They force the mock telephony provider and ignore your real keys, so they cannot place a call or spend money. They cover priority rules, Gmail parsing, WAV joining, the 200-character voice chunking, task de-duplication, the 110-word cap, consent and cooldown enforcement, urgent calls, the daily schedule, and signed links.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Backend exits at start listing `.env` values | A setting is missing or invalid. Fix the listed line in `backend\.env`. |
| MongoDB connection failed | The service is not running. `Get-Service MongoDB*`, then `Start-Service MongoDB`. |
| Clerk: "This app uses an outdated version of Clerk" | The frontend must use `@clerk/react`, not `@clerk/clerk-react`. Run `npm install` in `frontend`. |
| Frontend shows a missing Clerk key message | Create `frontend\.env` with `VITE_CLERK_PUBLISHABLE_KEY`, then restart `npm run dev`. |
| Google: `403 access_denied`, "has not completed verification" | Add the Gmail address under **Audience → Test users** in Google Cloud. |
| Google: `redirect_uri_mismatch` | The redirect URI in Google must be exactly `http://localhost:5000/api/gmail/callback`. |
| Gmail stops working after about a week | Testing-mode tokens expire after 7 days. Reconnect in Settings. |
| "No Groq API key configured" | Save your key in onboarding or Settings. |
| Voice generation fails with a terms message | Accept the Orpheus model terms in the Groq console Playground. |
| Emails show "Analysis failed" | A bad AI response. Failed emails are kept; call `POST /api/gmail/retry-failed` (there is no button for it yet). |
| Twilio: "trial accounts have limited parameter access" | Set `PUBLIC_BASE_URL` to a running tunnel. Trial accounts cannot send inline call instructions. |
| Twilio: number not verified | On trial, verify the destination under **Verified Caller IDs**. |
| Twilio call fails to India | Enable India under **Voice → Settings → Geo permissions**. |
| Call rings but you only hear Twilio's voice | `PUBLIC_BASE_URL` is empty or the tunnel is down or changed. Restart the tunnel, update `.env`, restart the backend. |
| "Please wait ... between calls" | The cooldown on calls you trigger yourself (`CALL_MIN_GAP_MINUTES`). |
| Daily call did not happen | The backend must be running at the preferred time, consent and daily briefing must be on, and only one scheduled attempt is made per day. Check **Calls** for a failed row. |
| Port already in use | Another process holds 5000 or 5173. Stop it, or change `PORT` and the Vite proxy. |

Logs are written to `backend/logs/combined.log` and `backend/logs/error.log`. Twilio rejections are logged with Twilio's own error code.

## Limitations and roadmap

**Not built yet**
- Weekly reports and Excel export
- Conversational agent for asking questions about your mail
- Incremental Gmail sync with history IDs (the history ID is already stored)
- Local Piper voice as a fallback
- A free Telegram delivery option

**Known limits**
- Local only. Scheduled work runs inside the API process, so the backend must be running.
- Call status is polled by the web app while a call is live; there is no provider webhook because the server is local.
- Gmail is the only supported mailbox. English voices only.
- The Twilio flow and the Clerk, Google and Groq flows were verified by hand, not by automated tests, which use fakes.
- `backend/.venv` is an unused Python virtualenv that was already in the folder; it is git-ignored.

## Credits

- Interface design pass guided by the unslop skill by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), licensed CC BY 4.0.
- Built with [Clerk](https://clerk.com), [Groq](https://groq.com), [LangChain.js](https://js.langchain.com), [Twilio](https://www.twilio.com), [MongoDB](https://www.mongodb.com), [React](https://react.dev) and [Tailwind CSS](https://tailwindcss.com).
