# Owner steps: do these all at once

These steps need your accounts (Vercel, Render, GitHub) or a real phone, so Claude can't do them. Do them in this order. Tick each box as you go.

## 1. Merge the trackers chart (5 min)

- [ ] Merge the backend PR first (`loomora_back`, B-064: `GET /stats/trackers`), and wait for Render to finish deploying.
- [ ] Then merge the frontend PR (`Loomora_front`, F-064: the Trackers card on Insights).
- [ ] Check: sign in on the live site, log some water on Today, then open Insights. The Trackers card should show today's bar.

## 2. Point the live site at the live API (5 min)

This fixes the "localhost refused to connect" page you get after **Continue with Google**.

- [ ] Vercel → the Loomora project → Settings → Environment Variables.
- [ ] Add `VITE_API_URL` = `https://loomora-api-sg.onrender.com/api/v1` for Production (and Preview if you use it).
- [ ] Deployments → the latest one → **Redeploy**. Vite reads this value at build time, so the rebuild is required.
- [ ] Check: on the live site, **Continue with Google** opens Google's sign-in page, not a localhost error.

## 3. Publish the API docs (3 min)

- [ ] GitHub → `loomora_back` → Settings → Pages → Source: **GitHub Actions**.
- [ ] Actions → **API docs** → Run workflow (on `v2-rebuild`).
- [ ] Check: https://danishsary8.github.io/loomora_back/ shows the API reference.

## 4. Turn on Web Push reminders (15 min, then phone tests)

The code is merged (B-061 and UX-044). It only needs keys and a timer.

1. [ ] Make a VAPID key pair once, on your computer:

   ```bash
   npx web-push generate-vapid-keys
   ```

2. [ ] Render → the API service → Environment, add:
   - `VAPID_PUBLIC_KEY` = the public key
   - `VAPID_PRIVATE_KEY` = the private key
   - `VAPID_SUBJECT` = `mailto:` followed by an email you read
   - `SCHEDULER_TOKEN` = a long random string, for example the output of `openssl rand -hex 32`
3. [ ] GitHub → `loomora_back` → Settings → Secrets and variables → Actions → New repository secret: `SCHEDULER_TOKEN` with the **same** value as on Render.
4. [ ] Actions → **Reminder scheduler** → Run workflow once. It should end green.
5. [ ] Live delivery tests: turn on reminders in Profile, set a to-do reminder 2 minutes ahead, then lock the screen:
   - [ ] Android Chrome
   - [ ] Desktop Chrome
   - [ ] iPhone, with Loomora added to the Home Screen (Safari → Share → Add to Home Screen)
6. [ ] When all three arrive, tell Claude "push works". Claude will then close UX-044 (front) and B-061 (back).

Keep the VAPID keys the same from now on. Changing them signs out every device's notifications.

## 5. Optional

- [ ] **Ask Loomora assistant:** pick a provider, then on Render set `ASSISTANT_API_KEY` (and `ASSISTANT_MODEL` if you don't want the default). Never put the key in the repo or in chat.
- [ ] **Testers:** give the live site to 3 to 5 people for a week and collect what annoyed them. Ask them to try Today's trackers and the Insights chart.
