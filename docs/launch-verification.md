# Production launch verification

The frontend production address documented in the repository is https://loomora-craft.vercel.app. Confirm that the production deployment serves the approved revision and that the backend health endpoint returns HTTP 200.

- Check the landing page, sitemap and robots file on the public domain.
- On a fresh browser, open Today as a guest, create a test task and verify that it survives an offline reload after the service worker has installed.
- With a designated test account, verify sign-in, an account task save, and the same task on a second browser.
- Check mobile navigation, keyboard focus and the install flow before announcing the release.
- Record the known-good frontend and API deployments in the release notes so each can be restored independently.

Search metadata and the sitemap are included here. Live analytics, Google Calendar consent, account offline writes and production-scale database testing remain open.
