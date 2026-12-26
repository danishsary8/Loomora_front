# Phase 3 · Personalization and automation

- In Profile, Day & night uses the device clock to switch at 07:00 and 19:00. System follows the operating system. The seasonal palettes are manual choices. Theme selection is shared by tabs on this device.
- Planning preferences are stored locally by account ID or guest. Choose a default duration, break length and suggested finish time. They apply to new suggestions and replanning. Manually assigned times and saved sessions are preserved.
- Today shows a window for the next saved task, or ranks open tasks by priority and due date. If 15 minutes fits sooner than the default, Plan my day opens with that shorter duration. Suggestions use Loomora commitments. Google availability is checked separately inside the planner. Changes are saved only on request.
- Open a session title to carry its duration and task into Focus. A running timer keeps its existing settings.
- Download calendar creates an offline iCalendar snapshot. It uses the planning time zone, exports UTC timestamps, and rejects ambiguous or unavailable local times. A file includes task titles and should be treated as personal data. It does not update after import. Google Calendar publishing still needs the public OAuth client ID described in [Phase 2](phase-two.md).
- Start with an empty note to use a template. Checklist item marks a line. Check items in the editor preview and save as usual. The text markers remain editable and use the existing note revision and conflict checks.
