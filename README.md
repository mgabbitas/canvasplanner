# Planner for Canvas

A Firefox and Chrome extension that turns your Canvas assignments into a weekly plan. Instead of
working to the official due dates, every assignment gets an earlier target day, and
the week's work is spread across the time you actually have each day, so it's done by
Wednesday instead of piling up on Saturday.

> Works in Firefox and Chrome with any school's Canvas at an `instructure.com` address
> (like `yourschool.instructure.com`).

## What it does

- **Plans your week.** Each day shows what to work on, grouped by class, with how many
  items and minutes it adds up to. Today's most urgent item is marked **up next**.
- **Shows the whole semester.** Switch the forecast to **Semester** for a grid of the term,
  one row per week: each exam day in its class's color, or each day shaded by how much
  is due, so you know how far off the final is.
- **Flags what's urgent.** Anything due today is red. Overdue work waits on its own
  Catch up page (in the sidebar, most points first, including what Canvas has closed);
  **Do today** puts an item on today's list.
- **Finds anything.** The magnifier at the top searches assignment titles (and
  descriptions if you ask), unfinished or finished.
- **Fits your schedule.** You choose how many minutes you have each day; work that
  doesn't fit is reported, never quietly pushed past its due date.
- **Takes your own tasks.** Add things Canvas doesn't track (study for a midterm, a
  group meeting) to a class, with or without a due date, or repeating on set weekdays.
- **Splits big work.** Break a long assignment into parts on the days you pick, and move
  any part like any other item.
- **Bends to your day.** Move any item to another day, add 30 minutes or an hour to
  today when you have a free evening, start tomorrow's work early when you're done, and watch the "done today" count go up as you work.
- **Keeps a streak.** Two counters in the header: weeks in a row you finished
  everything by the target day, and days in a row you finished everything planned.
  Click them to see your best streaks and which recent weeks and days counted.
- **Learns your pace.** When you check something off you can log how long it took. The
  Stats page shows your real averages, suggests better time estimates, and how many days
  before the due date you typically finish.
- **Shows your grades over time.** With **Show grades** on, Stats has a chart of each
  class grade over the semester and tells you what you need on the rest ("84% on the
  20 assignments left") to finish where you want.
- **Stays private.** It only reads your assignments, using your normal Canvas login.
  Nothing is sent anywhere else, and it never submits or changes anything in Canvas.
  Details in the [privacy policy](PRIVACY.md).

Planner for Canvas is an independent project, not made by or affiliated with Instructure.

## Install

1. **Add it to your browser:** [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/planner-for-canvas/) or the
   [Chrome Web Store](https://chromewebstore.google.com/detail/planner-for-canvas/fmcaoocclnfmadbecebgjhhgmnbiahho). Both keep it up to date.
2. **Open Canvas** in a tab and log in. The planner picks up your school from there and
   pulls in your assignments. (Or open a new tab and type your school's Canvas address.)

The planner also becomes your **new tab page**, so it's one Ctrl+T away. The toolbar
button shows how many items are left today; click it to check things off without
opening the planner. (In Chrome, the grey bar at the bottom of a new tab is Chrome's own:
hide it in **Customize Chrome → Show footer**.)

**Without the store (Firefox):** download
[canvas-planner.xpi](https://github.com/mgabbitas/canvasplanner/releases/latest/download/canvas-planner.xpi)
(signed by Mozilla) and drag it onto a Firefox window. To update, do the same with the
newest file; your settings and history are kept.

## Using it

- **Showing it to someone?** **Settings → General → Show example semester** loads
  made-up classes and the tour, so your own grades stay private. Leave it in the same
  place and your classes come back.
- **Check off** an item when you finish it. A message pops up with **Undo** and **Log
  time**; logging is optional but makes your estimates better over time. If you opened
  the assignment from the planner or the toolbar button earlier that day, Log time starts
  with how long it's been since (you can change it). Finished work
  still counts toward today, so today's list doesn't refill as you go, and the header
  shows how much you've done today.
- **The ⋮ menu** on each item lets you **move it** to today, tomorrow or another day
  before it's due, **pin** it to its due day, or **dismiss** it (restore it from
  Dismissed on the right).
- **Done for today?** A button offers to start the next item from tomorrow.
- **Grades.** Assignments worth 5% or more of a class grade show a "% of grade" chip,
  worked out from Canvas points and group weights. Overdue work is listed biggest first.
  **Show grades** in the sidebar shows each class's current score (hidden by default).
- **Exams** due this week are listed on the right (next week's on Next week), plus
  exams due next week that are already open, with when each opens and is due. They're
  found by title; use ⋮ → **Not an exam** on anything that isn't one. For an exam that's
  open for a few days, pick the day you'll take it. Then add study time the day before
  if you like (or split it across days), or say No thanks. On a narrow window, **pick a
  day** on the exam's row jumps to the card.
- **Click a class** in the sidebar to see everything left in it. Filter by title (e.g.
  "Teach") and set all the shown items' minutes, or mark them in class, in one go.
- **Change an estimate** with the minutes button on any item (or pick **In class** for
  things you do during class, so they don't count as homework time).
- **Pick a day** with the tabs at the top, or the **Week** tab to see everything.
- **Running out of time?** Use **+** next to "Finish by" to give yourself another day.
- **Ahead of schedule?** Open **Next week** and pull work into this week.

## Setting it up

Everything is in **Settings** (left sidebar). Changes save automatically.

| Tab | What to set |
|---|---|
| **Week** | A card per day: drag the slider for how much homework time you have, mark days off, and pick the day to finish by (Wednesday by default). |
| **Rules** | How long things take. Pick a class to see its rules, e.g. "*report* → 25 min" for Physics, or use All classes for rules like "any *quiz* → 15 min" and the default time per assignment type. |
| **Classes** | Hide classes you don't want planned, give them shorter names, and pick a color for each. |
| **Appearance** | Light, dark or system mode; a theme (Plain, Ocean, Forest, Sunset, Lavender, Fall, Christmas, Patriotic, Neon, or your own colors); each theme's own sidebar color (pick yours in Custom); text size; a font (including easy-to-read ones); a few holiday surprises, and falling snow and leaves. |
| **General** | Whether visiting Canvas opens the planner, celebrations and late-night notes, whether new tabs show the planner, the same settings on your other computers (through the browser's own sync), **Take the tour**, and **Report a problem**. |
| **Data** | Export a backup, import one (for example on a new computer), download your plan as a calendar file (.ics), reset settings, or clear your data on this computer (or on every computer). |

Each tab has a collapsed **Advanced** section for the finer controls (exact minutes per
day, the instructor-stated time scale, sync interval, pull limits).

**Tip:** after a couple of weeks of logging times, check **Settings → Rules** for
suggested rules and click **Apply** on the ones that look right.

## For developers

Plain JavaScript, no build step, no runtime dependencies.

```
npm install        # dev tools (web-ext)
npm test           # unit tests
npm run check:ui   # click through the page in headless Firefox (needs local test data)
npm start          # open a dev Firefox profile, then Load Temporary Add-on → manifest.json
                   # Chrome: chrome://extensions → Developer mode → Load unpacked → this folder
npm run build      # package for the stores (web-ext-artifacts/)
npm run shots:store  # store screenshots of the example semester (web-ext-artifacts/store/)
```

Requirements and design decisions are in [SPEC.md](SPEC.md). MIT licensed (see
[LICENSE](LICENSE)).

## Planned

- Readings from your Canvas modules.
- Firefox for Android, for students who plan on their phones.
- Later: a grading view for TAs.

## Changelog

- **1.9.0**: Overdue work has its own Catch up page in the sidebar, biggest grade share
  first, then the quickest; **Do today** puts an item on today's list, and work Canvas
  has closed is listed last. Today shows one line about it instead of the whole list.
  Search: the magnifier at the top finds any assignment, finished or not, by title or
  description. Settings → Appearance: a text size slider, six fonts (including
  OpenDyslexic), and a sidebar in each theme's color. The grade charts name the day
  you point at. Fixes from a bug hunt and design review.
- **1.8.0**: Coming up has a Semester view: the whole term as a grid, colored by exams
  or by workload; click a day this week or next to open it. Stats shows how early you
  finish, and with Show grades, a chart for each class and what you need on the rest.
  New installs get the tour on an example semester, then connect Canvas; Settings →
  General → Show example semester brings it back for showing someone. Pulling ahead is
  one Get ahead bar on Next week. The toolbar popup lists today's work first. Fixes from
  the design review: a reordered tour, work pulled in is never "behind plan", clearer
  login errors, Settings checkboxes beside their labels, Stats fits phones.
- **1.7.0**: Your settings, class names and colors follow you to your other computers
  through the browser's own sync (Settings → General). If you opened an assignment from
  the planner, Log time starts with how long it's been. The streak card opens Stats,
  with current and best streaks and which recent weeks and days counted. You can turn
  off the planner on new tabs. An exam due next week that's already open shows in the
  Exams card. "Clear all data" now clears this computer only, with a separate option for
  every computer. A one-time invite to leave a review. Fixes from the 1.6 design review:
  a "pick a day" chip on narrow screens, calmer Christmas and Patriotic reds, aligned top
  row, shorter wording.
- **1.6.0**: Exams: pick the day you'll take one, and add study time the day before
  (or spread it out); exams taken in class take no homework time. "Split across days"
  lets you pick the days, and each part moves like any item. Assignments worth 5% or
  more show their share of the grade, Catch up lists those first, and **Show grades**
  puts class scores in the sidebar. +30m / +1h adds time to today. Holiday looks are
  festive only on the day (Christmas keeps its stripes; Christmas Day adds more snow),
  a Thanksgiving background, a tinted forecast, and animations pause when you're idle.
  Fixes: logging a time no longer closes the Done panel.
- **1.5.0**: Overdue work sits in a Catch up list at the top of today; missing items
  stay there until done, and closed ones move to a "Closed in Canvas" box. Work that
  can't fit is placed on the least-full day and flagged instead of vanishing. Extra
  credit only fills spare time. Days where you did more than your hours turn gold,
  with cheers for finishing early. Streaks show as a small card. Syncs every 30
  minutes and when you come back to the tab, with a progress bar. "Open Canvas" in
  the sidebar; visiting Canvas first sets your school.
- **1.4.1**: Renamed from Canvas Planner to Planner for Canvas. Also runs in Chrome
  (Chrome Web Store listing coming). Listed on addons.mozilla.org from this version,
  so Firefox keeps it up to date. Sync troubleshooting steps name your browser's own
  menus. Exported files are named with your local date (they could be a day ahead in
  the evening). A privacy policy and an MIT license.
- **1.3.0**: Works with any school's Canvas at an instructure.com address: enter yours on
  first run, or change it in Settings → General. Firefox asks to approve access to
  instructure.com sites when you update.
- **1.2.1**: Fixed "null" showing under Today in the toolbar popup. "Report a problem" link
  in Settings → General. Fixes: moving and unchecking tasks with no due date, tasks staying
  hidden after a sync hiccup, semicolons in the calendar file, and a few smaller ones.
- **1.2.0**: Streak counters (weeks on target, days on plan) in the header and on
  Stats. Sync login errors now say what Canvas answered and list what to check, with an
  **Allow access** button if Firefox hasn't given the add-on access to Canvas. Settings
  redesigned: day cards with hour sliders, rules by class, Advanced sections, a danger
  zone for reset and clear. XS/S/M/L sizes are gone; everything is in minutes and
  hours (your old sizes convert automatically). Stats page cleaned up: class colors, time-share bars,
  "faster/slower than estimate" in words, and a weekday column chart. Suggested rules
  moved to Settings → Rules. New toolbar button: today's list with checkboxes, and a
  badge with how many are left. Work due Monday morning is now planned the week before
  (it has to be done by Sunday), so it no longer shows up as a surprise. **+ Add task**
  for your own tasks: one-off (with a due date, or any time this week) or repeating. Split
  big items across days from the ⋮ menu ("Split across days"); each part is checked off
  on its own. Themes: preset color combinations, seasonal Fall and Christmas themes
  (offered when the season starts), your own colors, a few holiday surprises, and
  falling snow and leaves with an Effects slider. Load bars show planned time and, in
  solid color, what you've finished; red only when a day is overbooked. A short tour after
  your first sync, a "What's new" card after updates, a cheer when you get days ahead,
  and a nudge to go to bed after midnight. Download your plan as a calendar (.ics) from
  Settings → Data. A Neon theme (always dark, glowing bars, your own glow colors).
- **1.1.0**: Today no longer refills as you check things off. New ⋮ menu on each item
  (move to a day, pin, dismiss), a "done today" count, a button to start tomorrow's work
  early, a page per class for setting many estimates at once, exams on the right, and
  Undo when deleting a rule.
- **1.0.1**: New logo. Fixed logging times, clearer "due today" vs "overdue", correct
  urgency labels on Next week.
- **1.0.0**: First release.
