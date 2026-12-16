# Relay

Relay is a momentum-aware project management workspace for small teams.
It helps teams see which work is blocked, overdue, stale, or missing a clear
next action—then gives them the context needed to move it forward.

The product combines a calm Forest & Chalk interface with workspace-scoped
task management, deterministic focus signals, authentication, collaboration
data, and operational insights.

## What Relay provides

- Public product landing page at `/`
- Authenticated workspace at `/app`
- Registration and sign-in
- Workspace membership and tenant isolation
- Searchable project board with task statuses and priorities
- Focus Queue for blocked, overdue, stale, and directionless tasks
- Task detail editing for descriptions, due dates, priorities, next actions,
  and blocked reasons
- Workspace insights and recent activity
- Collaboration API foundations for notes, comments, invitations, and activity
- SMTP-powered workspace invitations with secure, expiring acceptance links
- Read-only workspace assistant that answers questions about the current
  workspace's tasks (optional; needs an LLM API key)
- Health and database-readiness endpoints
- Responsive, keyboard-friendly interface

## Architecture

Relay is a monorepo managed with npm workspaces:

```text
relay/
├── frontend/                 React + TypeScript + Vite client
│   ├── src/main.tsx          Landing page and authenticated workspace UI
│   ├── src/styles.css        Forest & Chalk design system
│   └── vite.config.ts        Dev server and local API proxy
├── backend/                  Node.js + Express API
│   ├── src/app.js            Express middleware and public API setup
│   ├── src/server.js         Local server entry point
│   ├── src/runtime.js        Serverless-compatible application factory
│   ├── src/auth.js           JWT authentication and workspace authorization
│   ├── src/task-model.js     Mongoose task schema
│   ├── src/task-routes.js    Task CRUD and validation
│   ├── src/mailer.js         Nodemailer invitation delivery
│   ├── src/momentum.js       Deterministic focus-signal rules
│   ├── src/assistant.js      LLM prompt building and provider client
│   ├── src/assistant-routes.js  Workspace assistant chat endpoint
│   └── test/                 Node test runner coverage
├── api/index.mjs             Vercel serverless API entry point
├── vercel.json               Single-project Vercel routing
└── package.json              Root workspace scripts
```

### Request flow

```text
Browser
  │
  ├── Vite dev proxy ────────> Express API ────────> MongoDB Atlas
  │
  └── Vercel same-origin ────> /api serverless entry
                                  │
                                  └───────────────> MongoDB Atlas
```

The backend scopes protected data by the authenticated user's workspace
membership. Task, focus, collaboration, and insight requests require a valid
JWT and workspace authorization.

## Local development

### Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- MongoDB locally or a MongoDB Atlas database

### Setup

```bash
git clone https://github.com/meharCodes1027/Relay.git
cd relay
npm install
cp .env.example .env
```

Update `.env` with a real database connection and strong secrets. Local values
can use MailHog or another local SMTP server; production values should come
from an SMTP provider and your deployment platform's secret manager.

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/relay
CLIENT_ORIGIN=http://localhost:5174
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters-long
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
MAIL_FROM=Relay <no-reply@example.com>
APP_URL=http://localhost:5174
LLM_API_KEY=
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-120b
```

| Variable | Purpose |
| --- | --- |
| `PORT` | Backend HTTP port |
| `MONGODB_URI` | MongoDB connection string |
| `CLIENT_ORIGIN` | Allowed frontend CORS origin |
| `JWT_SECRET` | JWT signing secret; use at least 32 random characters |
| `VITE_API_URL` | Optional frontend API override; leave unset for same-origin deployments |
| `SMTP_HOST` | SMTP provider hostname |
| `SMTP_PORT` | SMTP provider port, commonly `587` or `465` |
| `SMTP_SECURE` | Set `true` for implicit TLS, usually port `465` |
| `SMTP_USER` | SMTP account username |
| `SMTP_PASSWORD` | SMTP account password or app password |
| `MAIL_FROM` | Verified sender name and address |
| `APP_URL` | Public frontend URL used in invitation links |
| `LLM_API_KEY` | API key for the workspace assistant's LLM provider; leave empty to turn the assistant off |
| `LLM_BASE_URL` | OpenAI-compatible API base URL (default `https://api.groq.com/openai/v1`) |
| `LLM_MODEL` | Model name at that provider (default `openai/gpt-oss-120b`) |

Start the application:

```bash
npm run dev
```

Open:

- Frontend: http://localhost:5174
- API: http://localhost:3000
- API health: http://localhost:3000/api/health
- API readiness: http://localhost:3000/api/readiness

## Commands

Run these from the repository root:

```bash
npm run dev       # Start frontend and backend together
npm test          # Run backend tests
npm run build     # Create the production frontend build
npm start         # Start the backend production server
```

## API surface

### Public

```text
GET  /api/health
GET  /api/readiness
POST /api/account/register
POST /api/account/signin
```

### Authenticated and workspace-scoped

```text
GET    /api/projects
POST   /api/projects
PATCH  /api/projects/:id
DELETE /api/projects/:id
GET    /api/tasks
POST   /api/tasks
PATCH  /api/tasks/:id
DELETE /api/tasks/:id
GET    /api/focus
GET    /api/insights
GET    /api/collaboration/activity
GET    /api/collaboration/notes
POST   /api/collaboration/notes
GET    /api/collaboration/tasks/:taskId/comments
POST   /api/collaboration/tasks/:taskId/comments
POST   /api/collaboration/invitations
GET    /api/collaboration/invitations/:token
POST   /api/collaboration/invitations/:token/accept
POST   /api/assistant/chat
```

Projects can contain one level of subprojects. Tasks may be assigned to a
project and an optional subproject; project and task assignments are scoped to
the current workspace. A project cannot be deleted while it has subprojects or
tasks, so delete its subprojects and reassign tasks first.

`POST /api/collaboration/invitations` (owner or admin) takes `{ email, role, note? }`.
`note` is an optional personal message of up to 500 characters. It appears with
the inviter's name in the invitation email and on the `/invite/:token` page, which
`GET /api/collaboration/invitations/:token` serves as `note` and `inviterName`.

Protected requests use:

```text
Authorization: Bearer <token>
x-workspace-id: <workspace-id>
```

## Workspace assistant

A floating chat button at the bottom-right of `/app` opens an assistant that
answers questions such as "What's blocked?", "What's overdue?" or "What should I
focus on today?" about the **current workspace**.

**What it can see.** Only the current workspace's tasks (title, status,
priority, due date, next action, blocked reason) and their focus signals from
`momentum.js`. It never sees notes, comments, activity, member emails or other
workspaces. To fit free-tier limits the server sends at most 40 non-done tasks
(focus tasks first, long fields cut to 120 characters) plus totals, so counts
stay correct even when the list is shortened.

**It is read-only.** It can only answer. It cannot create, edit or delete
anything, and it tells users where to make changes in the UI instead.

**Configuration.** The assistant uses any OpenAI-compatible Chat Completions
API over plain `fetch`, so switching provider only means changing environment
variables. It is off (the endpoint answers `503`) while `LLM_API_KEY` is empty.
The key stays on the server and is never sent to the browser.

| Provider | `LLM_BASE_URL` | Example `LLM_MODEL` |
| --- | --- | --- |
| Groq (default) | `https://api.groq.com/openai/v1` | `openai/gpt-oss-120b` |
| OpenRouter | `https://openrouter.ai/api/v1` | `meta-llama/llama-3.3-70b-instruct:free` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` |
| Cerebras | `https://api.cerebras.ai/v1` | `llama-3.3-70b` |

Model names change often; check each provider's model list and deprecation
notices before deploying. Groq's current model catalog is at
https://console.groq.com/docs/models. The `gpt-oss` models are reasoning
models, and their reasoning may use part of the 512-token reply budget.

**Free-tier caveat.** Groq's free plan allows roughly 30 requests/minute,
1,000 requests/day and about 8K tokens/minute **per organization**, shared by
every Relay user (limits differ per model; see
https://console.groq.com/settings/limits). Relay therefore limits each user to
10 questions per minute, keeps the prompt small (≤ 40 tasks, last 10 messages
of ≤ 1,000 characters each) and turns a provider `429` into "The assistant is
busy. Try again in N seconds." A free tier is fine for a demo; production use
needs a paid plan.

## Deployment on Vercel

Relay supports a single Vercel project. Vercel serves the Vite frontend and
routes `/api/*` to the Express serverless function in `api/index.mjs`.

1. Push this repository to GitHub.
2. Go to https://vercel.com/new and import the repository.
3. Keep the project root at the repository root.
4. Add these Production environment variables:

   ```text
   MONGODB_URI=your MongoDB Atlas connection string
   JWT_SECRET=your random secret with at least 32 characters
   CLIENT_ORIGIN=https://your-project.vercel.app
   SMTP_HOST=your SMTP provider hostname
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your SMTP username
   SMTP_PASSWORD=your SMTP password or app password
   MAIL_FROM=Relay <verified-sender@example.com>
   APP_URL=https://your-project.vercel.app
   LLM_API_KEY=your LLM provider key (optional; enables the assistant)
   LLM_BASE_URL=https://api.groq.com/openai/v1
   LLM_MODEL=openai/gpt-oss-120b
   ```

5. Leave `VITE_API_URL` unset because the deployed frontend uses same-origin
   `/api` requests.
6. Deploy and verify:

   ```text
   https://your-project.vercel.app/api/health
   https://your-project.vercel.app/api/readiness
   ```

In MongoDB Atlas, configure Network Access so the Vercel deployment can connect.
For an initial prototype, `0.0.0.0/0` is commonly used; restrict database access
further when your hosting/network setup supports stable outbound IPs.

## Deployment on Render

The repository includes `render.yaml` for the backend API. Render's Blueprint
schema does not provision the Vite static site here, so create the frontend as a
separate Render Static Site:

- Build command: `npm ci && npm run build --workspace frontend`
- Publish directory: `frontend/dist`
- Frontend variable: `VITE_API_URL=https://your-api.onrender.com`
- Backend variable: `CLIENT_ORIGIN=https://your-frontend.onrender.com`

## Security and operational notes

- `.env` is ignored and must never be committed.
- `.env.*` files are ignored; only `.env.example` is intentionally tracked.
- `JWT_SECRET` must be at least 32 characters in deployed environments.
- CORS is restricted using `CLIENT_ORIGIN`.
- SMTP invitation delivery requires `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`, `SMTP_SECURE`, `MAIL_FROM`, and `APP_URL`. These must be
  configured as deployment environment variables; never commit them.
- JSON request bodies are limited to 100 KB.
- Authentication attempts are rate-limited.
- `LLM_API_KEY` lives only in the backend environment. Workspace assistant
  requests are limited to 10 per user per minute, and the rate limiter is in
  memory, so on serverless hosts each instance counts separately.
- Baseline security response headers are enabled.
- MongoDB readiness is exposed separately from process health.
- Authentication currently uses browser local storage for the access token.
  HTTP-only secure cookies are recommended before handling sensitive production
  data at scale.

## Testing and quality

Run the local quality checks before deployment:

```bash
npm ci
npm test
npm run build
```

Before deploying, verify registration, sign-in, task creation, task detail
editing, Focus Queue behavior, workspace isolation, and mobile layouts.

## License

This project is currently distributed without a published open-source license.
