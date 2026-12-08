# SPEC: Planner for Canvas (v1; called Canvas Planner before 1.4.1)

## 1. Problem
Canvas shows when things are due, not how much lands on one day. One Saturday had 16
items due. This tool gives every unfinished item a self-assigned target date so this
week's work is done by a target day (default Wednesday), spread within a daily capacity
I choose, and never later than the real due date.

## 2. Scope
**In v1:** sync from Canvas, plan, done tracking, add-a-day, pull-next-week, per-item
size override and pin, 14-day due-load forecast, settings editable in a GUI,
export/import.

**Out of v1 (design so they can be added, do not build):** LLM time estimates (keep the `estimate.source` field for this), homelab or
phone sync, notifications, other Canvas sites, anything that writes to Canvas.

**Time tracking (moved into v1 as M5 on 2026-10-04):** when I check an item off, it
asks how long it actually took and how difficult it was (a slider), both optional. A
stats page shows how long I typically spend by class, by assignment type and by
weekday, and suggests estimate rules from my averages (e.g. "Physics reports: you
average 24 min over 6 logged; rule says 45") with an Apply button. Nothing changes
estimates without me applying it. Keep estimates explainable by `estimate.source`.

## 3. Canvas data
Sync uses my existing logged-in browser session. No access token (student tokens are
disabled at my school).

- `GET /api/v1/courses?enrollment_state=active&include[]=total_scores&include[]=term&per_page=50`.
  Skip courses that come back restricted or without a name. `total_scores` adds your
  student enrollment's `computed_current_score`; `apply_assignment_group_weights` says
  whether groups are weighted (1.6). `term` adds the term's `start_at`/`end_at` (1.8,
  Semester view; checked 2026-12-05 in `test/fixtures/canvas-explore.json`: Fall 2026
  runs Sep 12 to Dec 20 on every class; a "Non-Academic" shell has no dates).
- `GET /api/v1/courses/:id/assignments?include[]=submission&per_page=100`. Follow the
  `Link` header (`rel="next"`) for pagination. Strip a leading `while(1);` from the
  body if present.
- Quizzes, discussions, uploads and external tools all appear in this one list.
- `GET /api/v1/courses/:id/assignment_groups?per_page=100` (1.6): group weights for
  "% of grade". Optional: if it fails, that class shows no grade info (last sync's
  groups are kept). Assignments carry `assignment_group_id` and `omit_from_final_grade`.

Grades (1.6, decided 2026-11-16; confirmed from `test/fixtures/canvas-grades.json`: 7
of 8 classes weighted, several 0% groups, one class drops the lowest in two groups).
`src/planner/grades.js` gives each counting item (points > 0, not omitted, not a task)
its share of the class grade: weighted, points over the group's points times the
group's weight over the weights of groups that have items; unweighted, points over all
points. Drop rules are ignored. A class with no synced groups gets no shares, nor does
an unweighted class with no current score (likely not graded, e.g. an advising shell). Items
worth 5% or more show a "N% of grade" chip; Catch up puts those first (largest
first), Up next stays today's own work. Class scores show in the sidebar only after
**Show grades** (setting `showGrades`, off by default).

How early you finish (1.8, decided 2026-12-05; `earlyStats` in `src/planner/stats.js`):
on Stats under the streaks, the median days between the day you finished each Canvas
item (`doneDay`) and its due day, over the last 4 weeks by finish day, with the 4 weeks
before as a trend ("up from 0.5 days early"), and the share done a day or more early.
Exams, extra credit, your tasks, non-submittable items and hidden or dismissed ones
don't count. Hidden under 3 items.

Grade stats (1.8, decided 2026-12-05; `src/planner/gradestats.js`). Sync keeps each
assignment's `submission.score`, `graded_at` and `excused`. A score in `pending_review`
(a quiz still being graded by hand) counts as not graded yet, and 0-point items with a
score add to it (extra credit): that's how Canvas computes it. Checked against all 7
real classes in `test/fixtures/canvas-dump-2026-12-05.json` (all within 0.4 points; the
one off has drop rules). Per class with a score: our grade from graded work (as above,
weighted or not); a history, one point per day a grade came back (graded date, else
submitted, else due); and a projection, final grade = A + B x your average on
everything not graded yet, so "what you need for target T" is (T - A) / B. Targets: 95,
90 ... 60, default the highest at or below your grade. A class whose grade differs from
Canvas's by more than 1 point shows Canvas's score only, no chart or target. On Stats,
behind Show grades: a card per class with Canvas's score, the line chart (its own range:
the class's low point up to 100%, or 110% when it goes a little over, or its own high
past that; decided 2026-12-06) and the target
picker ("You need 84% on average on the 20 assignments left", or "You'll stay there
even with zeros" / "Out of reach unless there's extra credit" / "Nothing left").

Example semester (1.8, decided 2026-12-05; `src/storage/sample.js`). Settings → General
→ Show example semester (the only way in or out, so a demo can't start or end by a
stray click) loads five made-up classes
built as Canvas data and put through the real sync code: 14-week term, this is week 6,
past work done by Tuesday of its week and graded, this week's left work fits the hours
until the target day, exams and projects ahead. Stored with `demo: true` and no school.
The tour plays on it. A new install (no school, never synced, not toured) starts in
it too (`demoIntro`, decided 2026-12-05): the tour runs on the example, and when it ends
(done or skipped) the example goes and the welcome card asks for your Canvas. Past the
target day the example has a few of next week's smaller items pulled into today, so the
tour has something to point at. The sidebar and a This week banner say "Example
semester" (the intro's banner adds "Then you'll connect your own Canvas"), with no
button. Leave example semester (Settings) clears it (classes, items, history) and
keeps settings and onboarding; your own classes, items, progress, week changes, task
series and school, set aside in storage (`beforeDemo`) when it started, come back.
Choosing a school, visiting Canvas, or a school arriving from another computer through
settings sync leaves it the same way first. The store screenshots use the same data.

Confirmed from real data (see `test/fixtures/`):
- Fields: `id`, `name`, `due_at` (UTC ISO), `unlock_at`, `lock_at`, `points_possible`,
  `submission_types` (array), `submission.workflow_state`, `submission.submitted_at`,
  `description` (HTML), and `html_url` (present on every assignment).
- `workflow_state` values seen: `unsubmitted`, `submitted`, `graded`, `pending_review`.
  `submission.excused: true` also occurs.
- `graded` can have `submitted_at: null` (0-point evaluations), so "done" must use
  `workflow_state`, not the timestamp. Exception (decided 2026-11-11): a teacher can grade
  a missing item 0 (`submission.missing: true`, score 0, e.g. "L03 Prepare: Checkpoint").
  That is not done.
- Types seen: `online_quiz`, `discussion_topic`, `online_upload`, `external_tool`,
  `online_text_entry`, `online_url`, `media_recording`, `none`, `on_paper`.
  `submission_types` is often a multi-type array (e.g. `online_text_entry` +
  `online_upload`).
- Some assignments have no `due_at` (26 of 426 in the fixture).
- `none` and `on_paper` items can't be submitted online; they only become done when
  graded.
- Points are useless for sizing: readings and weekly reports are all 100.
- Due times are not always end-of-day (some 11:30 PM, some 5:00 PM local).
- Weekly evaluations have `unlock_at` (opens Monday) and can't be done early.
- Titles have stray whitespace (e.g. `Report:  Transcript`). Collapse it for display.

Sync behavior:
- Fetch courses sequentially with a short delay. Back off on HTTP 429.
- If a response is not JSON (login page) or is 401/403, show "Log into Canvas, then
  sync" and change nothing. Never scrape the login page.
- If one course fails, keep its existing items untouched and report the error.

## 4. Data model and storage
Everything in `browser.storage.local`, with a `schemaVersion` and a migration function.
Keys: `settings`, `items` (map by Canvas assignment id), `meta` (`lastSyncAt`,
`lastError`), `weekState` (keyed by week start date: `{ extraDays, capacity }`, where `capacity`
maps a date to that day's minutes and overrides the weekday default; weeks older than
8 weeks are pruned), `courses`
(map by course id: `{ name }`, Canvas names from the last sync), `dayLog` (keyed by date:
`{ left: [item ids] }`, the homework still planned for that day the last time the page
drew it; kept about 13 months; exported with settings).

Derived item fields set by sync: `canvasDone`, `nonSubmittable`, `prevDueAt`, `hidden`.

Item, Canvas-owned fields (overwritten on every sync): `id`, `courseId`, `title`,
`type`, `dueAt`, `unlockAt`, `lockAt`, `points`, `canvasStatus`, `submittedAt`,
`descriptionText` (plain text, truncated), `url`.

Item, user-owned fields (sync never touches these): `manualDone`, `minutesOverride`,
`pinned`, `dismissed`, `pulledIn`, `inClass`, `log`, `doneOn` (local date you checked it
off), `plannedOn` (local date you moved it to), `notExam`. Added 2026-10-06 with defaults of null,
so no migration is needed.

Merge rules:
- Match on Canvas `id`. Never create duplicates.
- `done = manualDone || canvasDone`, where canvasDone means `workflow_state` is
  `submitted`, `graded`, or `pending_review`, or `submission.excused` is true, unless the
  item is missing: `submission.missing` is true, nothing was submitted, not excused, and
  the score isn't above 0 (stored as `canvasMissing`, shown as a "missing" chip).
  Canvas-done items can't be un-checked. Manually-done items can.
- If `dueAt` changes, keep `prevDueAt` and show a "due date changed" chip.
- If an item disappears from a successful fetch of its course, hide it (don't delete).

## 5. Estimates
Each item gets `estimate: { minutes, source }`. Resolution order, highest wins:
1. `minutesOverride` (exact minutes picked on the item), source `manual`
2. First matching estimate rule that names a course, source `rule`
3. Minutes the instructor states in the description (e.g. "should take about 15
   minutes"), times the stated-time scale, source `stated`. Use a conservative regex
   and test against fixtures.
4. First matching estimate rule with no course (keyword is a case-insensitive title
   substring; list order), source `rule`
5. Type default, source `type`
6. Global default size M, source `default`

In-class activities (decided 2026-10-04): an item can be marked "in class" (item-level
`inClass`, or an estimate rule whose value is "in class"). It takes no homework time:
0 minutes, placed on its class day (its local due date, without the before-5-PM shift),
not counted in the forecast, never pulled, and it doesn't keep the pull gate closed.
Past in-class items drop off instead of becoming overdue. An item's own minutes
override beats an in-class rule.

Type resolution: an item's type is the first match in `submission_types`, checked in
this order: quiz (`online_quiz`), discussion (`discussion_topic`), upload
(`online_upload`, `online_text_entry`, `online_url`, `media_recording`), external tool
(`external_tool`). Anything else (including `none`, `on_paper`) is other.

## 6. Planner (pure function)
`plan({ items, settings, weekState, now })` returns everything the UI needs: the days
with their items and minutes, `overdue`, `overflow`, `atRisk`, the pull-next-week
candidates, and the forecast.

Definitions:
- `today` = local date of `now`. Planning week starts on the most recent
  `weekStartDay` on or before today. `cutoff` = first `targetDay` on or after week
  start, plus that week's `extraDays`.
- `dueDate` = local date of `dueAt`, minus one day if the local due time is before
  17:00 (a 9 AM item must be finished the day before).
- In scope: not done, not dismissed, course included, has a `dueAt`, not excluded by
  the non-submittable setting, and (due date is within the planning week, OR before
  the planning week (carried-over overdue), OR `pulledIn`).
- No due date: never scheduled, never pulled, never in the forecast. Returned as
  `noDueDate` and shown in a small list.
- Overdue: in scope, due date before today, including earlier weeks (work due earlier
  today stays on today until tomorrow). Revised 2026-12-08: overdue work lives on the
  Catch up page (`#catchup`, in the sidebar while there's any overdue or closed work; its
  count, today's line and the popup count only open overdue work not on today), ordered by
  share of the grade for items worth 5% or more (the ones with a chip), then quickest, then
  oldest, until done or dismissed. Today shows one neutral line
  ("5 overdue · 3h · Catch up →") instead of the list. **Do today** on the Catch up page
  sets `plannedOn` to today: that item shows on today in a "From Catch up" group at the top
  (⋮ → Back to Catch up undoes it); picked yesterday and not done, it goes back to the
  page. Picked overdue minutes don't use today's hours (decided 2026-11-11), so they never
  push today's own work off today; today's bar still counts them and can go over. Up
  next is today's first non-overdue item. An overdue split item is one row with its
  remaining time, and one check finishes it. "Days ahead" and "week done" wait until
  nothing is waiting on Catch up. A synced due date that moves before a day you moved the
  item to drops that day (it would otherwise read as a Do today pick).
- Closed (decided 2026-11-11, revised 2026-12-08): a missing item whose `lockAt` has
  passed can't be submitted anymore (extra credit and in-class items excepted: they just
  drop off). Never scheduled, never counted. Listed greyed out last on the
  Catch up page under "Closed in Canvas" (with Dismiss), most recent first, until done
  or dismissed. The Catch up page has the same Dismissed panel as This week.

Algorithm:
1. Each item's eligible window: from `max(today, local date of unlockAt)` to
   `min(dueDate, cutoff)`. If the unlock date is after the cutoff, the window is
   unlock date through due date. Blocked weekdays are removed from the window.
2. Work finished today (done day = `doneOn`, else the local date of a Canvas
   `submittedAt`) counts toward today's load at its estimate, so checking items off
   never pulls later work into today. (Decided 2026-10-06.)
3. Moved items are placed on their `plannedOn` day, which counts toward the day's
   load even past capacity. A move is ignored (normal planning resumes) once that day
   is in the past, after the item's last work day, or before it unlocks. Then pinned
   items are placed on their due date, same rule.
4. Sort the rest by due date ascending, then minutes descending, then title.
5. Place each on the earliest eligible day where `load + minutes <= capacity`. A day
   with nothing on it accepts any item, even one larger than the capacity (flag the
   day as over capacity).
6. No eligible day has room (revised 2026-11-11): if the item's last day is after the
   cutoff (more days would help), put it in `overflow`; the UI shows a banner ("N items,
   X min won't fit by Wednesday") with an Add a day button. Otherwise more days can't
   help: place it anyway on the usable day in its window that is least over capacity
   (earliest on a tie), flag it `tight` ("over hours" chip) and list it in `atRisk`. The
   banner names the days that go over ("Tue +1h 20m"). With no usable day at all it is
   only listed.
7. If `today > cutoff` (Wednesday has passed): use `dueDate` as the window end instead
   of the cutoff, schedule as soon as possible, and flag every remaining item
   `behind`. Items that still can't fit before their due date are placed as in step 6.

Add a day: increments `extraDays` for this week (the cutoff moves to Thursday, then
Friday). Also offer Remove a day. Cannot pass the end of the planning week.

Pull next week:
- Gate (decided 2026-10-04): this week's own work (not counting pulled items or
  in-class items) must be done, unless `gatePullOnCompletion` is off. Then pulling
  continues while unfinished pulled work is under `pullCapMinutes` (default 180).
  Every pull, single or bulk, must fit in the room left, except that one item may
  exceed it when nothing is pulled yet (so a big item is never stuck).
- Modes: next day's worth (all undone items due on the earliest upcoming day after this
  week) or by size (choose XS/S/M/L; earliest-due first, ties smallest first).
- Pulled items set `pulledIn` and are planned by the same algorithm. Each has a "send
  back" action. Items that aren't unlocked yet are listed as "not open yet".

Extra credit (decided 2026-11-11): Canvas has no flag, so an item whose title says
"extra credit" or "bonus" is optional ("optional" chip). It is planned after all required
work, only on a day where it fits in the hours left (an empty day doesn't take it over
capacity); otherwise it waits in an "Extra credit" list in the side column. Never
overdue (past its due date it drops off), never in the pull gate, the due forecast,
"days ahead" or streaks.

Exams (decided 2026-10-06): unfinished items whose title contains "exam" or
"midterm", or a quiz with "final" in the title, due from today through the end of the
week, earliest first. A user field `notExam` removes a false match. Shown in the right
column ("Exams", on This week and Next week), hidden when there are none. Each row shows
when it opens ("Open now" once open) and when it's due.

Open early (1.6.1, decided 2026-11-20): the card also lists an online exam due next week
that opens by the end of this week, so you can take it early. Picking a day this week
puts it on this week's plan (and off next week's and the pull list); with no day picked
it stays next week's work, and the card says so.

Exam day and study time (1.6, decided 2026-11-16). An exam you take online keeps its
estimate (it still costs an evening, even at a testing center). If it's open for more
than one day, the card asks "When will you take it?" with a button per day (up to 8);
the answer is the item's `plannedOn`, so the exam goes on that day. Days only, no clock
times. An exam that can't be submitted in Canvas (`nonSubmittable`: on paper, no
submission) is taken in class: 0 minutes, like in-class items, unless you set minutes.
Once the exam has a day (fixed, or the one you picked), the card asks once whether to
plan study time; No thanks is stored as `studyChoice: 'no'` and never asked again.
Study time is a task (`tx<examId>`, `task.examId`) pinned to the day before the exam
day (today if that's past); the exam day is the one you picked, else its last work day.
"Split across days" opens the split picker. On each redraw `syncStudyTasks` moves it with the
exam and removes it (unless done or logged) once the exam is gone, not an exam, or its
day has passed. While the exam is done or dismissed the study task is kept but not
planned, so Undo or Restore brings it back.

Done today: count of homework items finished today and their minutes (logged time if
any, else the estimate), shown in the header.

Streaks (decided 2026-10-24): two counters side by side in the This week header, with
current and best on Stats. Look (2026-11-11): a small label ("Week", "Day") over a flame
icon and the count; the flame is grey at 0, an orange outline while the streak runs,
and filled once this week / today already counts. The header card links to Stats (1.7),
which shows each streak in the same look with its best and a dot per recent week (8)
and recorded day (14): counted, missed, in progress or nothing planned. Cheers (2026-11-11), each a short
toast line, only on a change seen by the page (so a new tab never repeats one), off with
the Celebrations setting: "N days early!" when you check off an item before its due day;
"Today's list is done" when today's last homework is checked off; "N days ahead" as
before; "The whole week is done, 2 days before your Wednesday target! Go touch some grass." (or "right on target") when the week is done by the target day. Neither needs a setting. Homework means not in-class, not
dismissed or hidden, class included.
- Weeks on target, computed from items: a week's homework is what's due in it. Each item
  must be done by that week's target day plus added days, or by its due day if it opens
  after that. A week is a miss once anything is late or still undone past its deadline,
  a hit when all are done in time, pending otherwise (doesn't break the streak). Weeks
  with no homework are skipped. A done item with no known finish day counts as on time.
- Days on plan, from `dayLog`: a past day is a hit if every item left on it was done by
  the end of that day (done day as in section 6, so a Canvas submission made with the
  page closed counts) and something was planned or finished; a miss otherwise. Days
  with nothing planned or done, and days never recorded, are skipped. Today counts only
  once it's a hit. Moving or dismissing an item takes it off a day.

Forecast: for the next 14 days, minutes and count of undone items *due* each day,
independent of the plan. Highlight days over that weekday's capacity (amber, not red;
each bar has its item count on top and weekday and date below; a note explains the
amber only when an amber day is shown).

Semester view (1.8, decided 2026-12-05; `src/planner/semester.js`): a "14 days /
Semester" switch on the forecast panel ("Coming up"). Semester shows "Week N of M ·
ends …" (counted from the week the term starts), the next exam with its class code, and
a grid of the whole term: one row per planning week (same week start as the planner)
from the week the term starts (or this week, with no term dates; at most 26 weeks), one
column per weekday, small enough that a whole term shows; a longer span scrolls and
opens on this week, keeping where you scrolled for the visit. A switch colors the days
by **Exams** (an exam day filled in its class's color, split diagonally when two classes
have one; legend of those classes below) or **Workload** (minutes due that day, done or
not: none, under 1 h, 1-2 h, 2-4 h, 4 h+, in clearly separate steps of the accent
color). Today is outlined; past days are outlines only (their exams and work faded);
days ahead are filled. Hover shows the date and what's due (with class codes); clicking a day this week or next
opens its week on that day's tab (the Week tab for a day off). Screen
readers get the exams ahead, or the busiest day ahead, in words. The week
list with filter chips that sat under the grid was removed (decided 2026-12-05).
Classes count only while their term holds today (last term's stay in storage, next
term's may already be listed). End of term: the latest term end of those classes,
stretched to the last due date (done or not) if that is later by at most 3 weeks; a due
date further out is a stray, and an earlier one says nothing (early in a term only a
few weeks are published) (decided 2026-12-05). No term end: the last due date; neither:
four weeks. Read-only: nothing is moved or planned here.

Over and bonus (decided 2026-11-11): a day is `over` when its load, not counting work you
moved there yourself, is past its hours and it still has unfinished work you didn't move
there. For display, finished work counts at the time you logged, else its estimate (the
same number the header shows); scheduling still uses the estimate (step 2).
Today's finished work alone going past the hours (on a usable day) is `bonus`: the bar and line turn gold, and a cheer says "1h 30m past your hours today".
The header reads "Today: 9 items · 3h 5m left" ("Today: all done" when nothing's left).
The Week tab is over only when the week's load is past its hours; work with no day is
said only by the banner (the tab's "+Xh won't fit" was dropped 2026-12-06). A gold Today tab with
nothing left says "All done" and "4h + 1h 40m extra" instead of "5h 40m / 4h". The header doesn't repeat the overdue count, and its counts leave out extra credit. No overdue banner (today's Catch up
line says it); "Wednesday has passed" only while work is left. Only one of What's new
and the theme offer shows at a time; What's new lists only the newest version. Before
the first sync, only the welcome card shows (no streaks, today line, Finish by, Add task
or sidebar Sync now). Class colors: red is never given out automatically (brown takes
its slot), only if you pick it; overdue rows have no "overdue" chip or red title on
Catch up and today (the page and group say it); search and class rows get the chip. Work due today has a red "due today" chip but a normal title
(decided 2026-12-06: red is for problems, and it's on plan).

## 7. UI (new-tab page, plain HTML/CSS/JS)
- Header: last sync time or error, Sync now, week label, target-day control with the
  add-a-day buttons, gear for settings.
- Banners: overflow, behind plan (while this week's own work is left; work pulled in from next week is ahead, never behind, decided 2026-12-05), at risk. Overdue work is the Catch up page and today's one line (section 6).
- One section per day from today through the cutoff. Each shows a load bar (minutes over
  capacity) and its items: checkbox, title, course, due time, size chip (click to
  change), pin toggle. Clicking a title opens the Canvas page in a new tab with
  `rel="noopener"`.
- Forecast strip, Pull next week menu, collapsible Done section.
- Item menu (⋮, decided 2026-10-06) on every planned item: Move to (today, tomorrow
  or another day in the item's window this week; "Let the planner decide" clears it),
  Pin to due day, Not an exam / It's an exam (only on titles that look like exams),
  Dismiss (any item, with Undo; restored from the Dismissed panel).
  Moved and pinned items show a chip. When today's homework is all done and later days
  have work, today shows a button to start the next open item from the next day
  (moves it to today).
- Checking an item off shows a toast (about 10 s, paused while hovered or focused)
  with Undo and Log time. Undo restores the item exactly. (Decided 2026-10-04.)
- Layout (revised 2026-10-04): one layout. Day tabs (each with item count, load bar and
  minutes; arrow keys switch) plus a Week tab showing every day; opens on today. Each
  day groups items by class (class header with count and minutes; planned order inside
  a class); today's most urgent homework item is marked "up next". The header shows
  today's count and minutes and the target day with -/+. Pull controls are one "Get
  ahead" bar above Next week's day tabs (decided 2026-12-05; a card in the right column
  before), so the right column is the overview. While the gate is closed the bar says
  why once and rows have no Pull button; "Xm of 3h pulled" shows only once something
  is pulled (decided 2026-12-06).
- App shell (decided 2026-10-04): left sidebar with navigation, a class color key and
  sync status (collapses behind a menu button under 820px); main column with header
  and today's count; right column on wide
  screens with the forecast, No due date and Dismissed. Theme (system/light/dark),
  six accents, and per-class colors (auto by course id, or picked); color is never the
  only cue (class name always shown).
- Text size and font (decided 2026-12-08, Settings → Appearance): a slider from 90% to
  130% in steps of 5 (every font size, icon, the sidebar and menus are in `rem`, so they
  grow together; the root is 16px × the scale), and a font: System, Lexend,
  OpenDyslexic, Comic Neue, Lora or Courier Prime (bundled woff2, SIL OFL, Latin subset,
  never fetched). Picked 2026-12-08 for variety (Atkinson, Nunito, Oswald and Georgia
  looked too alike; a saved one falls back to System). No dyslexia font is proven to
  help (studies of OpenDyslexic found no gain over a plain sans-serif); it's offered
  because people ask for it and preference matters, with a little extra spacing. Both apply to the planner and the popup.
- Sidebar colors (decided 2026-12-08): each color theme gives the sidebar a soft tint of
  its own color (light and dark); Custom has a Sidebar color picker (dark mode sinks it
  into the dark); Plain and Neon keep a plain card. Inside the sidebar the usual color
  variables are swapped for sidebar ones (`:root[data-side] .sidebar`), with text, muted
  text and the accent kept at 4.5:1 (theme.js `sidebarFor`, color.js `sidebarVars`).
- Shelby theme (decided 2026-12-08, for a friend): always light, her BetterCampus pinks
  exactly (background #f1e9e9, sidebar #f490b3 with white text, text #ff0088, headings
  #ff0095, a #ff007b line under the page title). Hidden until "!shelby!" is typed in
  search (case ignored): it switches to Shelby, says "Welcome, Shelby!!" with Undo, and
  stays in the theme list (`shelbyUnlocked`, synced). "Easier-to-read text" (only shown
  with Shelby, `readableText`) deepens text, links and muted text to 4.5:1 and makes the
  sidebar text dark plum. Her name only, nothing personal, is in the code.
- Search (decided 2026-12-08): a magnifier at the right of the title row (every view
  but Settings) opens a box. While it has text, the results replace the page (title
  "Search"): every word must be in the title, or in the description and task notes with
  "Search descriptions too"; case and accents ignored. Unfinished (soonest due first, no
  due date last) or Finished (most recent first), at most 50 with the full count.
  Dismissed items are found too (with Restore); hidden items and turned-off classes
  aren't. Rows are the usual rows. Escape, × or going to another page closes it.
- Views: This week, Next week, Catch up (only while there's overdue work), Stats, Settings (tabs: Schedule, Estimates, Classes,
  Sync & behavior, Appearance, Data), addressed by URL hash.
- Class view (decided 2026-10-06, `#class/<id>`, opened from the sidebar's class list):
  every unfinished item of that class, grouped Overdue / This week / Next week / Later /
  No due date, with a title and type filter and "Set all shown to" (auto, in class, or
  minutes) with Undo.
- Respects `prefers-color-scheme`. Keyboard-reachable controls.
- Auto-sync when the page opens, or when you come back to an open planner tab, if data is
  older than the `autoSyncMinutes` setting. While syncing, the sidebar shows "Syncing class
  3 of 7" with a bar.

## 8. Settings (editable in a GUI)
A Settings view in the planner page (gear). `options_ui` opens the same page in a tab.
All values live in `settings` with a single `defaults.js`. The placeholder defaults
below are guesses, not measurements: I'll edit them.

| Setting | Default |
|---|---|
| Week starts on | Monday |
| Target day | Wednesday |
| Daily capacity, minutes per weekday (with a "set all" control) | 120 each |
| Blocked weekdays (never scheduled) | none |
| Minutes per size: XS / S / M / L | 5 / 20 / 45 / 120 |
| Type defaults: quiz / discussion / upload / external tool / other | S / M / M / XS / M |
| Estimate rules (add, delete, reorder), see below | report, essay, paper, project, exam, midterm, final: L. evaluation, feedback, survey: XS. quiz, reading: S |
| Stated-time scale (instructor-stated minutes x this %) | 100% |
| Per-course: include toggle, display name | all included, Canvas name |
| Auto-sync interval, minutes | 30 (min 15; was 60 before 1.5.0, and 60 moves to 30) |
| Gate pull-next-week on completion | on |
| Most unfinished pulled work allowed (minutes) | 180 |
| Forecast strip open (remembered from the strip's toggle) | on |
| Forecast shows 14 days or Semester (`forecastView`, remembered from its switch) | 14 days |
| Include non-submittable items (`none`, `on_paper`) | on |
| Show the planner on new tabs (`newTabPlanner`) | on |
| Same settings on my other computers (`syncSettings`, this computer only) | on |

New tab (1.7, decided 2026-11-20): neither browser lets an add-on hand the new tab back
(Chrome has no optional override; Firefox blocks tabs.update to about:newtab/about:home),
so with `newTabPlanner` off a new tab shows a nearly blank page with an "Open planner"
link. The planner opened on purpose carries `?open=1` (toolbar popup, Canvas visit,
options page) and always shows. First run always shows the welcome card, which says the
planner is the new tab page and where to turn it off.

Settings sync (1.7, decided 2026-11-20): with `syncSettings` on, every save of settings or
the school also writes them to `browser.storage.sync` (keys `cp_*`: settings without
rules or the switch, rules in chunks under 8 KB, school, `updatedAt` in ms) and stamps
`settingsSyncedAt` locally. The planner on load, and the background on startup, install
and any sync change, takes the synced copy when its `updatedAt` is newer, validated like
an import; the switch stays per computer, and a synced school only fills in a computer
with none. With nothing synced yet, a computer that has a school sends its own. Clear all
data removes the synced copy too. Never synced: items, logs, week state, streak history.

Estimate rules replace plain title keyword rules. Each rule has an optional course,
an optional type and an optional title keyword (at least one), and gives either a size
or exact minutes. First matching rule in list order wins, so specific rules go above
general ones (e.g. "Course A + report: 25 min" above "report: L").

Also: Export (one JSON file of settings and user-owned data), Import (validate the
schema, confirm before replacing), Reset to defaults, Clear all data. Validate and
clamp every value, and fall back to the last valid setting on bad input.

## 9. Extension architecture
- Firefox and Chrome, Manifest V3, one codebase and one manifest (Chrome decided
  2026-10-30, see M13). M0: Firefox 156 supports everything needed; background runs as
  an event page, host permissions are granted at install. Chrome runs the same
  background file as a service worker (`background.service_worker`; Firefox ignores
  that key, which is `web-ext lint`'s one expected warning). `src/browser.js` sets
  `browser` to `chrome` where it's missing and loads first in every page and script.
  Icons are PNG (Chrome can't use SVG). Help text that names browser menus checks
  the browser (`IS_FIREFOX` in `src/ui/app.js`).
- New tab override (`chrome_url_overrides.newtab`) hosts the planner page.
- Permissions per CLAUDE.md. The Canvas host is hardcoded in the manifest.
- Canvas visit (decided 2026-10-04): a content script on Canvas pages (not login
  pages) only messages the background script; it reads nothing from the page. The
  first visit per browser session opens the planner with `?sync=1` (setting
  `openOnCanvasVisit`, default on); later visits sync in the background when data is
  stale. With no school saved yet (decided 2026-11-11), the visited Canvas host is saved
  as your school right away and synced; an open welcome page updates by itself. The
  sidebar has an "Open Canvas" link once a school is saved. No extra permissions: the host permission covers the content script and
  `tabs.create` needs none.
- Sync entry point: background script, `fetch` with `credentials: 'include'`. Confirmed
  in M0 (2026-09-29): 200 JSON, all 9 courses, no content script needed.

## 10. Milestones
Each one ends with `npm test` passing, a commit, and a short walkthrough.

- **M0. Spike, no UI.** Also create `package.json` and `.gitignore`. Prove in Firefox
  that the session-based fetch works. Try a background script with host permission and
  `credentials: 'include'` first. If cookies aren't sent, try a content script on a
  Canvas tab that forwards the data. Output goes to the console. Report which approach
  works before building on it.
- **M1. Normalize + planner core.** Pure code and tests against the fixtures. Scenarios:
  1. Sixteen items due one Saturday get spread within capacity by Wednesday.
  2. Overflow appears, then Add a day resolves it.
  3. Wednesday passed: remaining items are flagged behind and scheduled ASAP.
  4. A locked item (weekly evaluation) is never scheduled before its unlock date.
  5. `graded` with a null `submitted_at` counts as done (unless missing, see section 4).
  6. Date math across the DST change on 1 Nov 2026 (the last evaluation is due that
     night).
  7. Blocked weekday, oversized item, pinned item.
  8. Pull next week (by day, by size).
  9. Sync merge keeps `manualDone`, size override and pin, and flags a moved due date.
  10. Stray whitespace in titles is collapsed.
- **M2. Extension shell.** Manifest, sync, storage merge, new-tab page that shows the
  plan and the done checkboxes. Prototype extras: banners, add/remove a day, dismiss
  for overdue items. `web-ext lint` clean. Sync runs from the new-tab page (extension
  pages have the same host permission as the background script).
- **M3. Settings GUI.** Everything in section 8 (including estimate rules by course,
  type and keyword, and the stated-time scale), plus export/import. Also (moved up from
  M4 on 2026-10-04): the per-item minutes chip (a dropdown of minutes: 5, 10, then
15-minute steps; changed from XS/S/M/L sizes on 2026-10-04, schema v3), and a per-date capacity override edited on each day
  in the planner (0 = day off, reset returns to the weekday default).
- **M4. Interactions.** Pull next week, pin, forecast strip. (Add/remove a day and
  banners were done in M2; size chip in M3.) Plus a **Next week** view (decided
  2026-10-04): tabs This week / Next week. Next week shows a projected plan, planned the
  same way as if it were next week's first day and this week's work were done (items
  due this week or earlier are left out), with next week's own target day, added days
  and per-date capacity. Each item there has a "Pull to this week" action, and the
  bulk pull controls (next day's worth, by amount) live there too. Follow-ups
  (2026-10-04): in-class activities, the pull cap, a collapsible forecast strip, and
  a Dismissed panel with Restore.
- **M5. Time tracking and stats.** Check-off prompt for time taken and difficulty
  (both optional), a stats page (by class, type, weekday), and rule suggestions with
  Apply. Decided 2026-10-04: Canvas-done items get a "Log time" button in the Done
  panel (with a "N need a time" count), never a pop-up; weekday stats use the day the
  item was finished/logged; difficulty is a 1-5 slider; a rule is suggested once a
  group has 3+ logs and its average differs from the current estimate by 5+ min.
  Measured time (1.7, decided 2026-11-17/20): opening an assignment's title link in the
  planner or the toolbar popup stores `openedAt` (the last open counts). Checking the
  whole item off (not a split part) stores `measuredMinutes` (open to check-off, same
  local day, 2 min to 6 h, rounded to 5, at least 5) and clears `openedAt`. Log time
  starts with it, or, for an item submitted in Canvas, with open to `submittedAt` under
  the same rules; otherwise the estimate. Nothing watches Canvas tabs.
- **M6. Polish.** Done 2026-10-04: plain-language sync errors, first-run welcome,
  skip link, contrast-checked accents, due-today/tomorrow flags (by real due date,
  no reordering), version 1.0.0, `npm run sign` (unlisted; credentials in a gitignored
  `.amo.env` that is never packaged). `src/ui/planner.js` split into app/shell/
  week/items modules, verified with a headless-Firefox click-through
  (`npm run check:ui`) before and after. Original scope: Error states, dark mode, keyboard access, and instructions for
  installing long-term (signing as an unlisted add-on, or running a Firefox build that
  allows unsigned add-ons).

## 11. Decisions, assumptions, open questions
**Decided with me:** plan only the current week; pull next week is a manual button;
done means submitted or graded; leftover work after Wednesday is scheduled ASAP and
flagged "behind plan"; LLM estimates come later; the
extension replaces the calendar-feed idea because the session API works.

Decided 2026-09-29 after reviewing the fixture: multi-type resolution order (section 5);
items with no due date are listed but never scheduled; non-submittable items are
planned by default with a setting to exclude them; due before 17:00 means the target
is the previous day.

**Assumptions. Verify or ask before relying on them:**
- `pending_review` and `excused` count as done (both states confirmed to occur).
- Week starts Monday; capacity is the same for every weekday by default.

Decided 2026-09-30: overdue items from earlier weeks carry over until done or
dismissed; estimates become editable per course, type and keyword (M3); time tracking
is the planned direction after v1.

Decided 2026-10-04: course-specific estimate rules beat instructor-stated times;
general rules don't (section 5).

Decided 2026-10-29: an item belongs to the week of its **work deadline** (the due day,
or the day before if due before 17:00), always on. So Monday-morning work is planned
the week before, by its target day; Monday-night work stays next week's. Streaks keep
using the due date (so past weeks aren't recounted). A separate "Due next" panel was
dropped as redundant with this rule and the forecast strip.

Decided 2026-10-29 (1.3.0): any school's Canvas at a `*.instructure.com` address. The
user enters it on the welcome card (or a Canvas visit offers it); stored as `canvas.host`,
separate from settings. Stores from before 1.3 that already hold data are BYU-Idaho.
Host permission and content script cover `https://*.instructure.com/*`, but requests
and the Canvas-visit signal only use the saved school (access is checked and requested
for that school only). Changing schools clears everything tied to the old school's
classes: items, classes, per-class names/colors/rules, and your tasks and repeating
tasks; general settings, themes and history stay. A sync that finishes after a switch is
discarded, and an export from another school is refused on import. Instructure's own
sites (community, status, …) are never taken for a school. Schools on their own domains
are not supported (they would need optional permissions and `scripting`).

**Open questions:** none.

Decided 2026-09-30: pull-by-size orders by due date,
then smallest first; the forecast includes not-yet-unlocked items.

## 12. Next versions (decided 2026-10-29)
Two releases. **Next update:** M7–M9. **The one after:** M10–M12. Then Chrome support (M13).

- **M7. Settings redesign.** Keep tabs, restyle and rename:
  - **Week** (was Schedule): week start; one card per weekday with an hours slider
    (0–8 h, 15-minute steps, shown as "1h 30m"; longer days by typing), a labeled
    "Day off" checkbox that greys the card, and a "Finish by" choice on the card that
    highlights the target day.
  - **Rules** (was Estimates): a class picker at the top ("All classes" first). A class
    shows a card edged in its color with that class's rules; All classes also shows
    the type defaults. A class's own rules always beat All-classes rules (already how
    estimates worked); order matters only within a group.
  - **Sizes removed.** Rules and type defaults pick a time from presets (5m, 10m, 15m,
    20m, 30m, 45m, 1h, 1.5h, 2h, 3h, or custom); existing sizes convert to minutes.
    Pull-by-amount uses fixed amounts instead of sizes.
  - **Classes:** name on the left, color on the right.
  - **Appearance:** unchanged until M10.
  - **General** (was Sync & behavior). **Data:** Reset and Clear in a red danger zone
    with confirmations.
  - Each tab ends with a collapsed **Advanced** section: Rules: stated-time scale.
    General: auto-sync interval, pull gate, pull limit.
- **M8. Toolbar button.** Minimal popup: today's items with checkboxes and a link to
  open the planner. Badge shows the count of today's remaining items. No new
  permissions. Today's own work is listed first; overdue items picked for today follow
  under "Catch up", and the rest is one "N overdue to catch up" link to the Catch up page
  (revised 2026-12-08). The badge counts today's list only.
- **M9. Your own tasks and splitting.** Tasks always belong to a class (no general
  tasks or separate categories, to avoid becoming a calendar app). "+ Add task" on the
  main page: class, title and time estimate required; due date and notes optional. No
  due date: the task floats into free time this week; with one, it is planned like a
  Canvas item; either way it can be pinned to a day with the item menu. Repeating
  tasks on chosen weekdays use the normal daily hours. Tasks count everywhere Canvas
  items do (hours, streaks, stats, days ahead), show a small "task" tag, open an edit
  form instead of Canvas, and are kept in history, export/import and the calendar
  export. **Splitting** works on any item: "Split across days" in the item menu breaks
  it into chunks the planner spreads before the due date. Since 1.6 (2026-11-16) it
  opens a day picker (mini day cards with free time; the days you pick are the parts,
  stored as `splitDays`), and each part has the normal Move to / Let the planner decide.
  A chosen day that has passed or left the item's window goes back to the planner.
- **M10. Themes.** Preset themes and color combinations plus a full color picker
  (accent and background tint, with a contrast warning); 4–5 more accents. Seasonal
  themes Fall and Christmas, each with light and dark versions, offered by a banner
  when the season starts (Yes / Not now / Don't ask again), never switched
  automatically. Holiday days (Halloween, Thanksgiving, Christmas Day, 4th of July):
  one opt-in setting, asked once; the look applies that day only. Decorations: colors,
  a small icon by the logo, themed load
  bars, a light background pattern, and falling snow (Christmas) and occasional
  falling leaves (Fall), behind the panels, with an Effects slider (Off / Light /
  Normal / Lots); CSS and small inline SVGs only, off under `prefers-reduced-motion`,
  and paused after a minute with no input or while the tab is hidden (1.6).
  Since 1.6 (2026-11-16), plain looks plain and holidays festive: the icon (filled, in
  the logo's style) shows on the holidays (Halloween pumpkin, Thanksgiving leaf,
  Christmas Day tree, July 4 star) and on the Christmas theme (snowflake), not on Fall
  or Patriotic. Striped bars on the holidays and the Christmas theme; Christmas Day adds
  gold to the stripes and more snow. Fall has plain bars. Patriotic gives each day's bar
  a turn as red-and-white stripes, white, or blue (by date; red is never solid, since
  solid red means over).
  Preset scenes (decided 2026-10-29): Ocean a horizon, Sunset a gradient, Forest a
  thick leaf pattern, Lavender sprigs, Patriotic (also the 4th of July look) faint red,
  white and blue stars. Load bars (revised 2026-10-29): neutral grey track, planned time
  in a tint of the accent, finished time in solid accent; over capacity the whole bar is
  red, overriding any theme. Seasonal and holiday looks (Fall, Christmas, Patriotic,
  Halloween, Thanksgiving) draw the finished part as their pattern; red-accent themes
  tint planned time in their other color so red only means over capacity. Holiday looks are a surprise: Settings only
  says "a surprise on a few special days"; on the day a tilted splash line sits under
  the logo. `?preview=july4` (or christmasday, halloween, thanksgiving) on the
  planner page shows a holiday look without saving anything, for testing. Class colors stay as
  set, with an Appearance > Advanced option to recolor them to the theme.
- **M11. Walkthrough, what's new, celebrations.** After the first successful sync,
  pop-ups pointing at the real page: day tabs, up next, check off and log time, the
  item menu, Finish by −/+, pulling next week, the forecast, sidebar classes and
  sync, Settings. Replay from General. After an update, a dismissible "What's new"
  card at the top, shown once per version. "You're N days ahead": N = how many days
  after today have all their planned work done (today must be done too). Built
  2026-10-29: an `onboarding` record ({ seenVersion, toured }) decides tour vs What's
  new on the first load of a version (already synced = existing user: What's new, no
  tour). The "days ahead" cheer joins the open toast (keeping its Undo) or gets its own,
  and a line shows in the header; one General toggle turns cheers and the late-night
  note off. Late-night
  message: between midnight and 4 AM, the page and the toolbar popup gently say that
  anything due today is already as late as it's going to be, so go to bed (no
  notifications, no new permissions).
- **M12. Calendar export.** Download an `.ics` file: one all-day event per item on its
  target day, with the due date in the description. One-time download (no live feed).
- **M13. Chrome support** (decided 2026-10-30). Spike done 2026-10-30: Chromium 156
  loads the extension, and the service worker syncs with the browser's Canvas login.
  No new permissions. Shim, both background entries and PNG icons as in section 9;
  help text and the bug-report line name the right browser. A service worker stops
  when idle, so in-memory background state (the `syncing` flag) can reset: acceptable,
  worst case one extra sync. Chrome caps `storage.local` at 10 MB; a semester of real
  data is about 310 KB, so no `unlimitedStorage`. Testing: `check:ui` stays on Firefox;
  before each release also Load unpacked in Chromium and check sync, popup, badge and
  the Canvas-visit open. Distribution (decided 2026-10-30): from 1.4.1 (1.4.0 was
  uploaded and deleted, and AMO never reuses a number), listed on addons.mozilla.org
  so Firefox auto-updates it, and on the Chrome Web Store (unlisted or public, chosen
  at submission), the same zip for both. Listing text and the
  checklist are in `STORE.md`, the policy in `PRIVACY.md`; `npm run shots:store`
  makes store screenshots from made-up classes. Renamed to Planner for Canvas for the
  listing ("Canvas" is Instructure's trademark), MIT license. Only shown names changed:
  the add-on ID, the export marker (`canvas-planner`, so old backups import) and the
  calendar event UIDs (so re-importing doesn't duplicate events) stay the same.
