# Prompt: add real push notifications to Loomora

Copy everything below the line into the AI coding tool.

---

## Goal

Add **Web Push notifications** to Loomora, so to-do reminders (and the end of a Focus timer) pop up on the user's phone or laptop **even when Loomora is closed**.

Today reminders only show inside the open app, as a banner on Today. Keep that banner exactly as it is; push is an addition.

## Repos and branches

- Frontend: `danishsary8/Loomora_front`, base branch **`v2-rebuild`** (this is production on Vercel). React 18, TypeScript strict, Vite 7, Tailwind 3, TanStack Query, Zustand, Dexie (guest mode), i18next, `vite-plugin-pwa` (Workbox).
- Backend: `danishsary8/loomora_back`, base branch **`v2-rebuild`** (production on Render, service `loomora-api-sg`, Singapore). Laravel 12, PHP 8.2+, PostgreSQL (Neon, Singapore), Sanctum bearer tokens.
- **Never touch or merge `main`** in either repo: it is the old app.
- One task = one branch = one PR into `v2-rebuild`. Conventional Commits. Never force-push. Never commit secrets.

## Read first (both repos)

1. `CLAUDE.md` and `AGENTS.md` (repo rules).
2. `docs/TASKS.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`.
3. `docs/02-feature-list.md`: push notifications are currently **"Later"**. Your first commit must move it into the current release and add a decision entry (`DEC-00x`) in `docs/DECISIONS.md` describing the approach below.
4. Backend: `docs/08-data-model.md`, `docs/09-api-design.md`, `docs/openapi.yaml` (the API contract; any endpoint change updates it in the same PR).

## What already exists (reuse, don't rebuild)

- To-dos have `remind_at` (UTC). Backend routes: `GET /api/v1/reminders/due`, `POST /api/v1/todos/{todo}/reminder/dismiss`, `POST /api/v1/todos/{todo}/reminder/snooze`.
- Frontend: `src/features/reminders/ReminderWatcher.tsx` polls due reminders and shows `ReminderBanner.tsx` (Done / Snooze / Dismiss).
- Guest mode keeps data in IndexedDB on the device, so **guests have no server to push from**. Push is for signed-in accounts only. Guests keep the in-app banner, and the UI explains that push needs an account.
- PWA: `vite.config.ts` uses `vite-plugin-pwa` with `registerType: 'prompt'` and a generated service worker. Push needs custom `push` and `notificationclick` handlers, so switch to the **`injectManifest`** strategy with a small `src/sw.ts` that keeps the current precache and offline behaviour.
- Security headers: `vercel.json` has a strict CSP. `connect-src` allows only `'self'` and `https://loomora-api-sg.onrender.com`. Keep it strict.

## Design to implement

### Backend (`loomora_back`), task B-0xx
1. Package: `laravel-notification-channels/webpush`, or `minishlink/web-push` directly. Pin the version.
2. Migration and model `push_subscriptions`: `user_id`, `endpoint` (unique), `public_key`, `auth_token`, `content_encoding`, `user_agent`, `created_at`, `last_used_at`. When a push returns 404/410, delete that subscription.
3. Endpoints (auth required, rate-limited, in `openapi.yaml`):
   - `GET /api/v1/push/public-key` → `{ data: { key } }` (VAPID public key).
   - `POST /api/v1/push/subscriptions` → store or update the browser's subscription.
   - `DELETE /api/v1/push/subscriptions` (body: endpoint) → remove it. Also remove a user's subscriptions on sign-out-all and on account deletion.
4. Sender: a console command `reminders:push-due` that finds to-dos with `remind_at <= now`, not done, not dismissed and not already pushed. It sends one push per subscription and stamps `reminder_pushed_at` so a reminder is never sent twice (add that column). A snooze clears `reminder_pushed_at`.
   - Payload: `{ type: 'reminder', todo_id, title, body, url: '/today' }`. Short and no private notes; title only.
5. **Scheduling on Render's free plan (no cron there):** expose `POST /api/v1/internal/run-scheduler` protected by a long random `SCHEDULER_TOKEN` header (constant-time compare, no auth cookie, rate-limited). It runs `reminders:push-due`. Call it every minute from a free external scheduler (cron-job.org) or a GitHub Actions schedule. Document both in `docs/DEPLOY.md`. Do not rely on the in-process Laravel scheduler.
6. New env vars (names only in `.env.example` and `render.yaml`, values set in the Render dashboard): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:` owner email), `SCHEDULER_TOKEN`. Generate the VAPID keys once, and tell the owner to paste them into Render. **Never commit them.**
7. Tests (Pest): subscribe, unsubscribe, ownership (a user can't delete another user's subscription), due selection, no double-send, 410 cleanup, the scheduler token is required, snooze re-arms. Run Pint and PHPStan.

### Frontend (`Loomora_front`), task UX-0xx
1. Service worker `src/sw.ts` (injectManifest):
   - `push`: show `self.registration.showNotification(title, { body, icon: '/icon-192.png', badge, tag: todo_id, data: { url }, actions: [{ action: 'done', title: 'Done' }, { action: 'snooze', title: 'Snooze 10 min' }] })`.
   - `notificationclick`: focus an open Loomora window or open `data.url`. For the `done` and `snooze` actions, open `/today?reminder=<id>&action=done|snooze` and let the app perform the action with the user's token. The service worker must **not** store the auth token.
2. Settings UI in Profile, in a "Notifications" settings row:
   - States: unsupported, needs install (iPhone not installed), off, on, blocked.
   - Turning it on asks for permission **only after a tap** (never on page load), subscribes with the VAPID public key, and sends the subscription to the API. Turning it off unsubscribes and calls DELETE.
   - **iPhone:** Web Push only works when Loomora is installed on the Home Screen (iOS 16.4+). If not installed, show the existing "Install the app" guide instead.
   - Guests: show "Create an account to get reminders when Loomora is closed" with the existing account call to action.
3. Sound: a notification uses the device's normal alert sound; a custom alarm can't play while the app is closed. Keep the existing Focus timer alarm for when the app is open. Say this honestly in the help text.
4. Optional, second PR: Focus timer end push. Send the planned end time to the backend when a timer starts, and cancel it on pause or end.
5. Every string goes in `src/i18n/en.json`. Follow the design rules in `CLAUDE.md` (Elemental Edition tokens, 44 px targets, reduced motion), and use the `ui-ux-pro-max` skill.
6. Tests: Vitest for the settings states and the subscribe/unsubscribe calls (mock `PushManager`, `Notification`, `serviceWorker`). Playwright `phone-375`: the settings row renders each state, and the permission prompt is never shown without a tap. Keep the offline and PWA specs green.

## Workflow

1. Plan: write a 3–6 bullet plan per repo in the PR description before coding.
2. **Backend PR first.** Get CI green, merge it, and confirm Render deployed it. The owner adds the VAPID and scheduler env vars, then sets up the every-minute external ping.
3. **Then the frontend PR**, against the deployed API.
4. Before every PR run:
   - Backend: Pest, Pint, PHPStan, and `npx @redocly/cli lint docs/openapi.yaml`.
   - Frontend: `npm run lint`, `npm run knip`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`, and `npx playwright test --project=phone-375 --trace off`.
5. Manual check before calling it done:
   - Android Chrome and desktop Chrome: turn notifications on, set a reminder 2 minutes ahead, close Loomora, and confirm the notification arrives. Tapping it opens Today; Done and Snooze work.
   - iPhone, installed app: the same check.
   - Sign out: no more pushes arrive on that device.
6. Append a note to `docs/PROGRESS.md` in both repos: what changed, how it was verified, open questions.

## Do not

- Do not ask for notification permission on page load.
- Do not put private to-do notes in the push payload.
- Do not commit VAPID keys, `SCHEDULER_TOKEN` or any `.env` file.
- Do not merge `main` into `v2-rebuild`, and do not force-push.
- Do not loosen the CSP beyond what push needs. Push messages arrive through the browser vendor, not through `connect-src`.
