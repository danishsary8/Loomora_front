# Owner steps: do these all at once

These steps need your accounts (Vercel, Render, GitHub) or a real phone, so Claude can't do them. Do them in this order. Tick each box as you go.

## 1. Check the trackers chart while signed in (2 min)

Both PRs are merged and deployed (checked 2026-12-15). As a guest, the live Insights page already shows the card.

- [ ] Sign in on https://loomora-craft.vercel.app, log some water on Today, then open Insights. The Trackers card should show today's bar.
- [ ] Tell Claude "trackers live ok". Claude then closes F-064.

## 2. Give preview links the live API (3 min, optional)

Production already has `VITE_API_URL` (checked 2026-12-15): **Continue with Google** on the main site works. Only the preview links in PR comments lack it, so Google on a preview opens a "localhost refused to connect" page.

- [ ] Vercel → loomora-craft → Settings → Environment Variables → `VITE_API_URL` → Edit → also tick **Preview**. Keep the same value, `https://loomora-api-sg.onrender.com/api/v1`.
- [ ] The next preview build picks it up. Google sign-in from a preview also needs the backend to accept that preview address, so use the main site for real sign-ins.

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
6. [ ] Focus end test (F-065 and B-065): on Focus pick **Custom**, 1 minute, Start, then close Loomora completely. After the minute, run **Reminder scheduler** once more. A "Focus time is up" notification should arrive, and tapping it opens Focus.
7. [ ] When they all arrive, tell Claude "push works". Claude will then close UX-044 and F-065 (front) and B-061 and B-065 (back).

Until the scheduler runs on its own, a push only goes out when you run the workflow. To make it run every minute, follow `loomora_back/docs/DEPLOY-cloud-run.md` (move the API to Cloud Run and add a Cloud Scheduler job). With that, a notification can arrive up to a minute late.

Keep the VAPID keys the same from now on. Changing them signs out every device's notifications.

## 5. Set the UptimeRobot monitor so it does not cost free hours (2 min)

The API runs on Render's free plan, which sleeps after 15 minutes without visitors. The first request after that wakes it (about 20 to 60 seconds, sometimes a quick 503 while it starts). An UptimeRobot check that lands on a sleeping server counts as **Down**, even though the app works for people.

Do **not** check more often than every 15 minutes to keep it awake: on 2026-11-30 a 5-minute check kept it awake all month, the Render workspace ran out of its 750 free hours, and every free service was suspended.

1. [x] URL: `https://loomora-api-sg.onrender.com/api/v1/health` (done).
2. [ ] Edit → interval **30 minutes** or longer, so checks do not keep the server awake.
3. [ ] Read **Down** on this monitor as "asleep", not "broken". To check it yourself, open the URL above: after a short wait it shows `{"status":"ok"}`.
4. [ ] For a monitor that is really green all day, the API has to leave Render's free plan: the free Cloud Run move in `loomora_back/docs/DEPLOY-cloud-run.md` (needs a Google Cloud billing account), or a paid Render plan. Your call; tell Claude which.

## 6. Optional

- [ ] **Ask Loomora assistant:** pick a provider, then on Render set `ASSISTANT_API_KEY` (and `ASSISTANT_MODEL` if you don't want the default). Never put the key in the repo or in chat.
- [ ] **Testers:** give the live site to 3 to 5 people for a week and collect what annoyed them. Ask them to try Today's trackers and the Insights chart.
