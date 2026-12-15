# Loomora: Feature List (A2, v0.1)

Priority: **Must** = needed for that release to ship. **Should** = planned in that release if time allows. **Later** = after the four releases.

## R1 Today
| Feature | Priority |
|---|---|
| To-do: add, edit, delete, check off (title, optional due date, category color) | Must |
| Today screen: to-do list as main view | Must |
| Fixed weekly schedule: add items with time and repeat days | Must |
| Schedule strip: Now + Next, tap to expand the full day | Must |
| Week view of the schedule (day strip on phone, 7 columns on tablet/desktop) | Must |
| "Only today" vs "All repeats" when editing a repeating schedule item | Must |
| Unfinished to-dos carry over with "Overdue" badge | Must |
| Guest mode (local storage) | Must |
| Account: email and Google, guest data migrates on signup | Must |
| Streak counter (day counts if 1+ item checked off) | Must |
| Check-off stamp animation, progress ring | Should |
| Settings (name, sign out, delete account) | Should |
| Feedback button | Should |
| Installable PWA, offline-friendly | Should |
| Copy a day to other days | Should |

## R2 Repeat, subtasks, reminders
| Feature | Priority |
|---|---|
| Subtasks inside a to-do | Must |
| Repeating to-dos (daily, weekly, custom days) | Must |
| In-app reminders | Must |
| Priority and notes on a to-do | Should |
| Push notifications for signed-in to-do reminders | Should (current v2) |

## R3 Focus
| Feature | Priority |
|---|---|
| Focus timer attached to a to-do or schedule item | Must |
| Countdown timer (25 / 50 / 90 min presets + custom) | Must |
| Stopwatch with laps (1/100 s) | Must |
| Time tracking from sessions | Must |
| Timer history | Should |
| Timer-end sound with mute | Should |

## R4 Review
| Feature | Priority |
|---|---|
| Analytics (completion trends, focus time, streak history) | Must |
| Notes (standalone and attached to items) | Must |
| Weekly recap | Should |
| Plan vs Reality | Should |

## After R4
Khmer language, accessibility and performance polish, Focus timer end push notifications, quick-add by typing ("Gym 6pm Mon-Fri"), shareable stamp card, data export.

## Out of scope
Multiple themes (one Elemental Edition identity; see `docs/DECISIONS.md` DEC-003), teams/sharing, native mobile apps.

## Added 2026-11-19 (from the Daycraft analysis, docs/research/)
| Feature | Priority | Release |
|---|---|---|
| Undo after deleting a to-do (5 s) | Should | R1 |
| Time format (12 h / 24 h) and week start settings | Should | R1 |
| Daily intention (one line per day) | Should | R1 |
| Error, offline and not-found states on every screen | Must | R1 |
| Focus cycles with short and long breaks, end early keeps time, timer survives page changes and reloads | Must | R3 |
| Sound picker, volume and play mode for the timer alarm | Should | R3 |
| Focus presets, full-screen focus view | Should | R3 |
| History filters, search and delete with undo | Should | R3 |
| Notes: tags, pin, color, search | Should | R4 |
| Today insight sentence | Later | R4 |
| Server-side achievements, avatar, custom alarm sound | Later | After R4 |

## Added 2026-11-28 (owner request: AI chat)
| Feature | Priority | Release |
|---|---|---|
| Ask Loomora: AI chat for signed-in users. Answers questions about the user's own plan, focus and stats, suggests to-dos, subtasks and schedule items that are saved only when the user taps Add, and answers support questions from the help guide with a hand-off to Send feedback. Design: `loomora_back/docs/B-058-ai-assistant-design.md` | Should | Current (v2) |

## Added 2026-11-29 (owner request: usability round)
| Feature | Priority | Release |
|---|---|---|
| Daily intentions: up to 5 per day, each pinned on Enter, with Edit and Remove (B-060) | Should | Current (v2) |
| Wheel time picker (hour, minute, AM/PM) with quick picks for every time field; typing still works | Should | Current (v2) |
| Priority color strip on the left edge of each to-do (High, Normal, Low) | Should | Current (v2) |
| Ask Loomora split into an offline App guide (built-in help topics, works for guests) and the online AI planner (DEC-006) | Should | Current (v2) |
| Week redesign: desktop time grid (blocks placed by time, overlap lanes, current-time line, week totals); phone timeline agenda and a day strip that marks days with blocks | Should | Current (v2) |

## Added 2026-12-01 (owner request: build from the After R4 list)
| Feature | Priority | Release |
|---|---|---|
| Guest "Save your plan" banner on Today with Sign up and Sign in, hidden for the day when closed | Should | Current (v2) |
| Quick add by typing on Today: "Gym 6pm Mon-Fri" opens a filled-in schedule item, "Call mom tomorrow" or "Water plants mon thu" opens a filled-in to-do; nothing saves until the user confirms in the sheet (English keywords only for now) | Should | Current (v2) |

## Added 2026-12-15 (owner request: life dashboard trackers)
| Feature | Priority | Release |
|---|---|---|
| Trackers card on Today: water glasses (goal 8, up to 20) with − and +, mood (Heavy, Low, Okay, Good, Bright) and energy (1 to 5); a second tap clears a pick; saved per day for guests and accounts (backend B-062) | Should | Current (v2) |
| Habits card on Today: up to 10 daily habits, ticked per day, with an edit mode to add and remove them | Should | Current (v2) |
| Trackers history on Insights (owner request 2026-12-15): water per day as a bar chart against the goal of 8, the range's water and energy averages, its most common mood and habits done of possible, with a table view; shown even with no to-dos, hidden until something is tracked (backend B-064) | Should | Current (v2) |

The owner chose these from a "whole life in one place" dashboard reference. Its skin-care routine was left out on purpose, because the app is for every person. Groceries, money and a month calendar are not included.
