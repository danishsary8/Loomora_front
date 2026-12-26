# Phase 2

## Daily planning

On Today, choose **Plan my day**. The planner ranks open tasks by priority and due date. It reserves weekly commitments, uses 25-minute blocks by default and leaves five minutes between suggested sessions. Replan after changing the duration or start time. Drag a task onto another to swap them, use the arrow controls, or enter a new start time. Open a title to start a linked Focus session. Save stores only task IDs and wall-clock times on this browser, separated by user and date. Reopen the planner to see saved sessions. Replanning replaces the draft, leaving the last save intact until you save again.

## Google Calendar

Without configuration, each calendar link opens an individual event draft for manual confirmation. These links do not check for duplicates.

For on-demand sync, enable the Calendar API in Google Cloud and create an OAuth web client with the exact deployed frontend origin. Configure consent for calendar.events.owned, add test users while in testing, and set VITE_GOOGLE_CALENDAR_CLIENT_ID to the public web client ID at build time. Never put a client secret in the frontend. Redeploy and verify with a dedicated test calendar account.

Choose **Load Google sign-in**, then **Check busy times**. Replan to avoid busy events. **Publish sessions to Google** checks again before writing to the selected Google account's primary calendar. Task titles and times are sent to Google. Publishing updates matching Loomora events by date and task ID. Removing a local task does not delete remote events. No background synchronization runs. Tokens are scoped to the current request. If publishing stops midway, check the calendar before retrying.

## Shortcuts and preferences

Press Control+K or Command+K, or select the search icon. Search for actions, pages or open tasks. In Notes, formatting uses plain-text markers, folders use a folder: tag from the existing five-tag allowance, and task links open Focus. Choose a theme and sky in Profile. Select plants in the weekly Insights view to see daily activity.
