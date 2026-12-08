**Goals and guardrails** (2026-11-11)

- The point: help students finish early, be more disciplined and do better in their classes. A planner, not a homework helper, not a calendar app, not a dashboard of everything.
- Keep it simple, modern and intuitive. It already works well: improve it without piling on. Each new thing should replace confusion, not add it, and ideally needs no explaining.
- Claude: if an idea here doesn't fit these goals, or the extension starts getting heavy or bloated, say so plainly and suggest something smaller.

**1.6 plan** (decided 2026-11-16, target end of week, before Thanksgiving 2026-11-26)

**Status 2026-11-16: built, not released.** Everything below is done, tested (172 unit tests, 168 click-through checks, lint clean), bug-hunted, design-reviewed and checked in Chromium. Version 1.6.0, zip in `web-ext-artifacts/planner_for_canvas-1.6.0.zip`. Nothing pushed yet. Tomorrow:
1. Upload the zip to AMO (listed, "On this site") and the Chrome Web Store.
2. Paste the updated `PRIVACY.md` into both listings (now mentions class scores and group weights).
3. Download the signed `.xpi` from AMO into the project folder.
4. Ask Claude to push and publish GitHub Release `v1.6.0` with the file as `canvas-planner.xpi`.
Watch after release: whether chips look right in weighted classes (the course list's `apply_assignment_group_weights` comes from the first real sync), and how people use +30m / +1h (input for the layout pass).

In this order: logging-time bug, split picker, exam day and study time, holiday icons and bars, forecast grey, idle pause, Grades step 1, more time today, Thanksgiving background (% of grade chip, Catch up ordered by grade impact, class grade in sidebar behind "Show grades"). Grades needs real `assignment_groups` and `total_scores` data in `test/fixtures/` first. Cutoff: if Grades isn't done and checked by about 2026-11-22, ship the rest as 1.6 and Grades as 1.7.

**1.7 plan** (started 2026-11-17, scope decided 2026-11-20)

1.6.1 (open exams due next week show in the Exams card, commit "Version 1.6.1") is not released on its own: it ships in 1.7.0, and its changelog line merges into 1.7.0's.

In this order:
1. Fix `npm run check:ui` dates (dev only): run on a fixed weekday so it doesn't fail late in the week (10 split/exam checks fail on Fridays today). First, so every later step has a working check. **Done 2026-11-20:** the page runs on the Monday after the fixture snapshot; 191/191 pass.
2. Measured time: from opening an assignment to checking it off, starts "Log time" (details under Rules). Decided 2026-11-17. **Done 2026-11-20** (planner and popup title links; last open counts).
3. Stats catch-up: click the streak card to open Stats; same Week/Day flames; current and best streaks (see Cheers and streaks). **Done 2026-11-20.**
4. Fixes from the 1.6 design review (list under Next update → layout pass): exam card on narrow screens, a picked day over its hours, stacked banners, red-accent themes, long class names, exam card wording. **Done 2026-11-20:** "pick a day" chip below 1220px; banner "over" numbers leave out work you moved there (same rule as the day); the "target day has passed" banner hides when "don't fit" shows; full class name as tooltip; Christmas/Patriotic accent a deep cranberry (#9b2335 / dark #e57a86, your choice over swapping to green/blue); one name "Split across days"; shorter exam hint.
5. Top row alignment: workshop 2-3 options as screenshots with the design-review agent, then pick together. **Done 2026-11-20:** option B (same height: + Add task stretches to the streak card, title centered), picked after a design review of A/B/C in light, dark and narrow.
6. Settings sync (`storage.sync`): settings, rules, class names and colors only. **Done 2026-11-20:** on by default, school included (fills in a computer with none), switch in Settings → General.
7. New tab on/off: check first what each browser allows; if "off" can only be a blank page, ask before building. **Done 2026-11-20:** "off" can only be a blank page (Chrome has no optional new tab; Firefox blocks about:newtab/about:home). You chose both: the welcome card says the planner is the new tab page, and Settings → General has "Show the planner on new tabs" (off = nearly blank page with an "Open planner" link). Explicit opens carry `?open=1`.
8. Review invite: once ever, after real use. **Done 2026-11-20:** a line under the check-off toast ("Leave a review" / "No thanks") once 10+ items are done and the first was 14+ days ago; marked asked the moment it shows (setting `reviewAsked`, so it syncs); off with Celebrations; AMO or Chrome Web Store link by browser.
Then bug hunt, design review, release checks.
Bug hunt and design review done 2026-11-20, all fixed: settings sync reworked (a new computer never sends its defaults; computer ids and stamps instead of comparing clocks; class settings only between computers on the same school; Import/Reset keep this computer's switch), "Clear this computer" plus "Clear every computer" (two confirms), a split exam due next week keeps its parts put on this week, review invite counts only check-offs in the planner and waits when a cheer is showing, blank new tab no longer redraws; design: neutral Today border in cranberry themes, Stats dots without red (missed = grey ring) and no "Best" until it's higher than now, one-line exam hint and help texts, invite link styled like a button, more screenshots (dark Stats/General/welcome, blank new tab).

**1.7 status (2026-11-20, end of session): released on AMO and GitHub.** 1.7.0 is uploaded to AMO, pushed (main at e94beb7), and GitHub Release v1.7.0 has the signed file as `canvas-planner.xpi` (the README's latest/download link serves it; checked). Release notes are on the GitHub Release.
Still to do:
- Chrome Web Store: **done** (1.7.0 live, confirmed 2026-12-05). Was: Chrome hadn't finished reviewing the previous upload. Once it has, upload `web-ext-artifacts/planner_for_canvas-1.7.0.zip`, and paste the 1.7.0 description, the "storage" justification (both in STORE.md) and PRIVACY.md (plain text) into the listing.
- Michael's manual checks in Chromium and Firefox: his two real exams in the Exams card; open an item from the popup, wait, check it off, Log time starts with the measured time; streak card opens Stats; settings sync between two browsers signed in to the same account (set up the second one fresh: it must take your settings, not reset the first); Clear this computer leaves the other alone; the review invite shows once on a check-off and its link opens the right store page; switch "Show the planner on new tabs" off and open a new tab (blank page with Open planner; toolbar still opens the planner); AMO didn't flag data collection for storage.sync (manifest says data_collection_permissions "none"; not verified).
- Watch after release: settings sync between real browsers (how Firefox/Chrome deliver synced data to a new computer wasn't testable here), and how grade chips look in weighted classes.
- Not verified: whether Firefox Settings → Home lets you pick another new tab while an add-on controls it (thought to show only "Disable extension"); the help text doesn't claim either way.
- Dev notes: `npm run check:ui` pins the page clock to the Monday after the fixture snapshot (tools/ui-check/run.mjs CHECK_DAY); script-driven screenshots (task form, review invite) hold the load event with a slow image so their script runs first.
- Local branch `backup-before-scrub` (pre-scrub history from 1.6.0): never push it; delete only when Michael says.

**1.8 status (2026-12-06, end of session): uploaded to both stores, pushed.** Michael uploaded `web-ext-artifacts/planner_for_canvas-1.8.0.zip` to AMO and the Chrome Web Store and pasted the 1.8.0 release notes and description (STORE.md); Chrome's Privacy tab didn't change (same permissions, PRIVACY.md unchanged since 1.7.0). Pushed: main at b88a464. Store shots in `web-ext-artifacts/store/1.8.0/`.
Pick up here next session:
1. GitHub Release `v1.8.0` (Michael OK'd it, 2026-12-06): once AMO signs 1.8.0, he downloads the `.xpi` into the project folder; publish with the 1.8.0 release notes from STORE.md and the file attached as `canvas-planner.xpi` (CLAUDE.md release step 4). Check the README's latest/download link afterwards.
2. Watch Chrome's review: it must be live before the showcase on Wed 2026-12-09.
3. Michael's checks in Chromium after reloading the extension: toolbar badge and the popup's real size (headless can't show either). Optional: a full demo dry run (Settings → General → Show example semester runs the tour).
4. Showcase day: card with store QR codes at `web-ext-artifacts/showcase/showcase-card.png` (not committed).
Then: 2.0 (UI/UX overhaul, Readings, phones; see below).
What went into 1.8 after the 2026-12-05 build: new installs take the tour on the example semester, then the welcome card; the example skips the Christmas and New Year weeks and has a few next-week items pulled into today past the target day; pulled-in work is never "behind plan"; grade charts each have their own range (100%, 110%, or the class's own high); full design review fixed (tour text and order, What's new 1.8, Get ahead bar without greyed row buttons, Settings checkboxes, phone Stats, popup today-first with a "N overdue to catch up" link, login error titles without HTTP codes); Michael's calls: no Week-tab "won't fit" line, normal titles for work due today, two fewer Stats cards.
Left from the 1.8 design review (not done, low priority): the Semester grid works by mouse only (hover tooltips, click a day; the day tabs do the same job). `check:ui` gaps: no 390 px, popup-dark or class-view shots; the login/access shots have no school saved, so the real error cards never show (the stub needs a way to set `canvas.host`); no axe check. Not seen in any review: the ⋮ menus opened, the late-night note, a true 200% zoom.
Dev notes: the Claude in Chrome tool can't open `chrome-extension://` pages, so Chrome checks run as a scratchpad copy of `tools/ui-check/run.mjs` with `chromium --headless=new` (screenshots: `--screenshot=file --window-size=w,h --virtual-time-budget=4000`); all checks passed that way on 2026-12-06. Chrome's grey bar on the new tab is Chrome's own footer: users hide it in Customize Chrome → Show footer (in the README).

**1.9 plan** (2026-12-07/08, from a friend's first install; built overnight 2026-12-08, not released)

Where it came from: Michael set the planner up for a friend (Shelby) on 2026-12-07. Her overdue work showed under its classes with red "missing" chips and no Catch up header, and today said 33+ hours. Findings: nothing in the code hid Catch up for old items (checked with the fixture, the example semester path and day tabs); the likely causes were the small, easy-to-miss "Catch up" label on a long list, items she dismissed (Dismissed showed 25), and closed-in-Canvas items vanishing a day after closing. Decided with Michael: overdue = due before today (work due earlier today stays on today until tomorrow); overdue gets its own page; closed items stay findable there.

Built (each its own commit, tests and check:ui passing):
1. **Catch up page** (`#catchup`, sidebar entry with a count, only while there's something): open overdue work by grade share then quickest, "Do today" (sets `plannedOn` to today; ⋮ → Back to Catch up), Closed in Canvas listed last until done or dismissed, the same Dismissed panel as This week. Today shows one line "N overdue · Xh · Catch up →" instead of the list, and overdue no longer counts in today's hours unless picked. Popup: picked items under Catch up, the rest one link to the page; badge counts today's list only.
2. **Search**: magnifier in the header (every view but Settings) → box; results replace the page; Unfinished/Finished; "Search descriptions too"; Escape/×/navigating closes it.
3. **Text size** slider 90-130% (all sizes in rem) and **font** choice: System, Lexend, OpenDyslexic, Comic Neue, Lora, Courier Prime (bundled, OFL; swapped in 2026-12-08 for variety). Planner and popup.
4. **Sidebar color per theme** (soft tint of each color theme, light and dark; Plain and Neon unchanged), **Custom sidebar picker**.
5. **Shelby theme**: always light, her BetterCampus pinks exactly; hidden until "!shelby!" is typed in search ("Welcome, Shelby!!" toast with Undo; stays in the theme list after). "Easier-to-read text" toggle (only with Shelby) deepens the pinks to 4.5:1.

**Status 2026-12-08 (overnight): built and reviewed, not released.** Four review agents ran (bug hunt, design review of every surface, code quality, from-scratch new-user review). All bugs and most design findings fixed in cbfe4c4 (243 tests, check:ui all passing, lint clean). Biggest change from review: one Catch up count everywhere (open overdue work not on today; closed items don't count), today's line grey instead of red. Five small design calls left for Michael and the whole from-scratch / big-update write-up are in `review-2026-12-08.md` (not committed; read it together). Nothing pushed.

**Status 2026-12-08 (day): 1.9.0 built, ready to upload.** After Michael's review: design calls made, slider no longer jumps, fonts swapped for real variety (System, Lexend, OpenDyslexic, Comic Neue, Lora, Courier Prime), grade chart readout, Shelby toast smiley. Version 1.9.0, zip `web-ext-artifacts/planner_for_canvas-1.9.0.zip`, store shots `web-ext-artifacts/store/1.9.0/`, STORE.md updated (release notes + description). Tests 243, check:ui 226/19/12/6 in Firefox and Chromium, lint clean. Next: push (Michael's OK), upload to AMO and Chrome, then GitHub Release v1.9.0 once AMO signs.

(Older note) Not done yet for release: version bump, What's new 1.9 entry (src/ui/notes.js), README changelog line, STORE.md notes and new store shots, Chromium check, the release steps in CLAUDE.md. Michael's checks: the Catch up flow on a real account with overdue work; Shelby's own install (does her overdue now land on Catch up?); the popup's real size at 130% text.

**Showcase 2026-12-09** (student showcase, students and faculty; live demo on Michael's laptop plus people installing). Release the new things first.
- Demo/sample data, the Semester view, polish. Not Readings, the layout pass or Stats (talking points for "what's next").
- Built 2026-12-05: example semester, Semester view + heat map, grades on Stats (chart + what you need), how early you finish. Showcase card with store QR codes: `web-ext-artifacts/showcase/showcase-card.png` (not committed). Released as 1.8.0 on 2026-12-06 (see 1.8 status above).

**Canvas capture 2026-12-05** (`tools/fixture-explore.js` → `test/fixtures/canvas-explore.json`, a sample of every student endpoint). What it showed:
- Term dates: yes, see Semester view.
- Canvas's own Planner items: only assignments and quizzes. BYU-I pages have no to-do dates, so no shortcut for Readings.
- Modules: 81 Pages, 28 links, 112 assignments in 8 classes. 27 completed "mark as done" requirements, likely readings: Readings via modules works, with done state, but module items have no dates.
- Course progress (module requirements done/total) per class, e.g. 56 of 64. Possible "class progress" bar.
- The user's Canvas course colors (`users/self/colors`): the planner could match them.
- Not useful at BYU-I: calendar events (none), classic quiz time limits (none set), grading periods (none). Pages and quizzes lists are hidden (404) in 6 of 8 classes.

**Phones** (asked 2026-12-05). Chrome on phones has no extensions; iPhone needs a Safari app through the App Store. Firefox for Android does run extensions: mark the add-on Android-compatible on AMO, no new-tab override there (open the planner from the toolbar menu), the narrow layout has to work at phone width. Needs testing on a real Android phone first. After the showcase.

**Next update**
- Split picker (2026-11-16): "Split across days…" in the ⋮ menu opens a small form like Add task, with mini day cards (a touch smaller than the top ones) showing each day's free time. Tap the days you want; the number of days is the number of parts, split evenly. The planner's own suggestion starts selected, so one click confirms. Days it can't go on (before it opens, after it's due, days off) are greyed out. Each part goes on its chosen day like a moved item; if that day passes undone, the planner places the part as usual. Old splits (a count, no days) keep working. Each part can be moved like any item (Move to, Let the planner decide, Start one from tomorrow). **Done 2026-11-16.**
- Exam day and study time (2026-11-16, replaces "exam takes no time"; real data: most exams are online quizzes with an open window, e.g. an exam that opens Fri and is due Tue). The exam card asks "When will you take it?" with a button per day in its window; until you pick, the planner picks. The exam uses that day's hours (a testing center trip still eats your evening). Days only, no clock times (not a calendar app). Fixed-date exams with no submission in Canvas (in class, on paper) skip the day question and take no time. Then one yes/no: "Want to plan study time for it?" with a short encouraging line; No thanks means never asked again for that exam. Yes: 30m / 1h / 2h / custom, as a task in that class pinned to the day before the exam day, with an optional "Spread it out" that opens the split picker. The study task follows the exam if Canvas moves it, and goes away if it's marked Not an exam or dismissed (unless done or logged). **Done 2026-11-16** (study is a yes/no with an encouraging line; "Spread it out" shows once study is added).


- Invite people to leave a review, without being annoying. Only ask once, ever: whether they click the link, dismiss it, or ignore it, it never comes back. A small note inside the planner page, not a browser notification (no new permissions). Show it after a good moment, like finishing an item, and only once they've used the planner for a while (maybe 2+ weeks and 10+ items done). Link to the AMO or Chrome Web Store page depending on the browser.

- Top row isn't aligned at the top: the streak card, "+ Add task" and the "Due in the next 14 days" panel start at different heights (`.title-row`, `planner.css:167`, centers its items and the streak card is taller than the button). **Decided 2026-11-11:** workshop it with the design-review agent: show it two or three options as real screenshots (light and dark, wide and narrow), then pick together. Fold into the layout pass below if that happens first.
- Theme icons (leaf, pumpkin, snowflake, star next to the name, `icons.js` LOOK_ICONS). **Decided 2026-11-11: (b) + (c).** Redraw the set in one style matching the logo (same stroke and size, filled, theme color), and show one only on holiday looks (Halloween, Thanksgiving, Christmas, July 4), not plain Fall. Keep them simple; that's what's nice about them. Same rule for the bars: plain Fall gets plain solid progress bars; the striped "fancy" bars only on Thanksgiving (today `planner.css` ~line 581 gives Fall and Thanksgiving the same stripes). Plain looks plain, holiday looks festive. **Done 2026-11-16**, with changes you asked for: the Christmas theme keeps its stripes and snowflake, and Christmas Day adds a tree icon, gold in the stripes and more snow. Patriotic has no icon and gives each day's bar a turn as red-and-white stripes, white, or blue (red striped, since solid red means over).
- Forecast bars look flat in grey, mostly in light mode. Grey was picked so amber "too much" days stand out in every theme. Ideas: a soft tint of the theme accent at low strength (check it doesn't blend with amber in Fall/Halloween), or a darker/warmer grey just for light mode. A tweak, not a redesign. **Done 2026-11-16:** solid grey with 30% of the theme's planning color (light and dark bases); amber still the only strong color.

- UI/UX overhaul (2026-12-05): this is the layout pass below, done as a full overhaul after the showcase, using the new design reviewer and guidelines Michael is rewriting. Idea: ship it with the Semester view and maybe Readings as **2.0** at the start of Winter semester.
- Simple layout pass (bigger, its own update). Goal: someone opening the page for the first time can tell in a few seconds what to do today, and nothing on the page needs explaining. Not new features; mostly moving, merging and removing. Process:
  1. Design review of the current page as-is (every screen, light and dark, wide and narrow), listing what's repeated, crowded or unclear.
  2. Agree on a short list of principles (e.g. one place for today's numbers, one card style, consistent spacing and top edges) before changing anything.
  3. Change in small steps, with screenshots after each and a design review every round, until it's simple. Bug hunt before release as usual.
  Watch for bloat: a redesign that adds panels or settings has missed the point.
  From the 1.6 design review (2026-11-16), for this pass:
  - Below 1220px the side column (exam card) drops under the whole day list, 3000+ px down. Smallest fix: a "pick a day" chip on the exam's item that jumps to the card.
  - A day you chose yourself (picked exam day, moved items) can go over its hours without turning red, while the "goes over" banner's numbers disagree. Flag the day or soften the banner.
  - Up to three banners can stack above the plan (theme offer, won't fit, goes over).
  - With grades shown, long class names are cut off; use the full name as the link's tooltip.
  - Red-accent themes (Christmas, Patriotic) put red on things that aren't problems (exam link, Show grades, Today border).
  - Exam card hint is wordy ("Not an exam? Use ⋮ on it."); one name for split ("Spread it out" / "Split across days").

**Bugs (fix first, users are hitting these)**

- Overdue items disappearing. Cause found: an item Canvas marks `graded` counts as done, even with no submission. A teacher grading a missing item 0 (fixture: "L03 Prepare: Checkpoint", `missing: true`, score 0) makes it vanish from Overdue. Fix: `missing: true` (nothing submitted, not excused, score 0) stays overdue, with a "missing" chip, until submitted or dismissed. Other graded-without-submission items stay done: they're surveys, paper check-ins and 0-point evaluations. **Done 2026-11-11** (see SPEC sections 3, 4, 6). Missing items Canvas has closed (lock date passed, can't submit anymore): greyed out in their own small "Closed" box for a day or so, then they drop off. Still restorable from Dismissed.
- "N hr won't fit by Friday" that Add a day can't fix. Cause: an item due before the target day (e.g. due Tuesday) can only go on days up to Tuesday. If those are full (overdue items dumped on today, a 2 h exam, a heavy due day), it lands in "won't fit", and moving the target day changes nothing. Fix idea: only items that more days would actually help go in "won't fit" (with Add a day). The rest go on their last possible day anyway, over capacity, and that day turns red: "Tuesday is 1h 20m over. Move something, or give Tuesday more time." **Done 2026-11-11.**
- Overdue items crowding today: they are placed on today first and use up today's hours, pushing today's real work into "won't fit". Decided 2026-11-11: both. Overdue goes in its own "Catch up" list that doesn't push today's real work off today, and today can still show as over its hours. **Done 2026-11-11** (the grade-based order comes with grades). Once grades are in: order Catch up by what helps your grade most (points and weight), and suggest that one as up next. Until then Up next is today's first non-overdue item (fine, 2026-11-11).
- Exams default to 2 h on the exam day, so one exam can wreck the whole week's plan. Decided 2026-11-11: the exam itself takes no homework time (like in-class items); instead, plan study time before it. When an exam shows up, its card in the side column asks "How long do you want to study?" with 30m / 1h / 2h / custom (and "No study time"). The answer becomes study time planned before the exam (reuses tasks and splitting). **Decided 2026-11-16:** one block the day before by default; an optional "Spread it out" choice in the exam card spreads it over the days before. **Superseded 2026-11-16** by "Exam day and study time" (1.6 plan): online exams keep their time on the day you pick; in-class exams take none.

- Extra credit (2026-11-11): Canvas has no extra-credit flag, so go by title ("extra credit", "bonus"; fixture: "Stand Forever --Extra Credit", 0 pts). Show an "optional" chip, plan it only into time left over after required work (it never makes a day go over or causes "won't fit"), and don't let it break streaks. Dismiss still works. **Done 2026-11-11.**
- Day line was confusing ("2 items · 10m + 3h 50m done of 4h"). Now just "3h 5m / 4h" (planned incl. done / hours), the same as the day tab. What you finished today is only in the green header line. **Done 2026-11-11.**
- Auto-sync default 60 → 30 min. Sync only runs when you open the planner or visit Canvas (no timer in the background), so the cost is a few more requests to Canvas, only then. Existing users on 60 move to 30 too (60 was the default, so almost nobody chose it). **Done 2026-11-11.**
- Sync when you come back to an open planner tab (2026-11-11). A user said "I don't think it updates with Canvas": they left the tab open, came back, and items they'd submitted weren't checked off. The page only syncs when it first loads. Fix: also sync when the tab becomes visible again and the last sync is older than the interval. No new permission. Maybe the toolbar popup too. A true background timer needs the `alarms` permission; only if this isn't enough. **Done 2026-11-11.**

- Logging time on a done item resets the page (2026-11-16): the logged-items card closes and the page jumps back to the top. It should stay where you were: card still open, same scroll position. Probably a full re-render after the save; keep the open card and scroll position across it. **Done 2026-11-16:** panels now remember open/closed across redraws (Dismissed, Extra credit, etc. had the same problem).

**Cheers and streaks**

- Celebrate getting ahead and finishing on time. Users rarely see the "N days ahead" cheer: it needs all of tomorrow's work done too, and the planner never moves tomorrow's work into today on its own, so it almost never fires. Add small, quiet cheers for things that do happen: finishing an item early ("Done 2 days early"), clearing today's list, finishing the week by the target day. Short toasts, respect the Celebrations setting, don't repeat the same one over and over. **Done 2026-11-11.**
- Streaks: simpler look. Two small counters: a label on top ("Week" / "Day") and a flame with the number under it (the layout you described). Use a small flame icon drawn in the page, not the emoji (emoji look different on every system and can't take the theme's colors). **Done 2026-11-11.**

- Click the streak card to open Stats (later Insights, see below). Stats should catch up with the 1.5 streaks: same Week/Day names and flame look, show current and best streaks, and which days/weeks counted (dismissed items don't count against you, extra credit isn't required). Wanted 2026-11-11.

**Onboarding**

- Choose your classes on first sync: a checklist before the plan shows ("Which classes do you want to plan?"). Pre-uncheck classes that look like announcement shells (e.g. "CSE Majors": no assignments, or nothing but old/overdue items, or no term). Ask again when a new class shows up mid-semester.
- Welcome card: lead with "Open Canvas in another tab and log in. The planner picks up your school from there." (Half works today: visiting Canvas opens the planner with the address pre-filled, if "open on Canvas visit" is on, but you still have to click Save). Typing the address becomes the fallback. Better still: the open welcome page fills in the school on its own when you visit Canvas, without a reload. **Done 2026-11-11.**
- Examples say byui.instructure.com (welcome text, error message). Change to a generic `yourschool.instructure.com` (the input placeholder already is). Note: Canvas addresses are `.instructure.com`, not `.edu`. **Done 2026-11-11.**
- Short walkthrough on the Settings page, like the main tour: one pop-up per tab (Week, Rules, Classes, Appearance, General, Data).

**Sync between computers, accounts, AI** (thought through 2026-11-11)

- Don't lose your rules and settings: use the browser's own sync (`storage.sync`), not a server of ours. Firefox (signed in to a Firefox account) and Chrome (signed in to the browser) carry it to your other computers. No new permission, no data on our side. Small space (about 100 KB), so settings, rules, class names and colors only; assignments come back from Canvas anyway. Export/Import already covers backups. Good candidate for the next update.
- No server, accounts or analytics of our own: CLAUDE.md says no server, no accounts, no analytics, and it keeps the privacy story simple ("nothing leaves your browser"). Stats already run on your own data.
- Mobile: Firefox for Android runs add-ons but can't replace the new tab page, and Chrome on phones runs none. Not worth it now.
- AI help with assignments: no. It would read coursework (the planner never does), send student data to a third party, cost money per use, and drift toward a homework helper. If AI ever comes back, only for planning (e.g. better time estimates), opt-in, and talked through first.

**Rules**

- Home page notice when there's a new suggested rule (the suggested rules from logged times, Stats → suggested rules): "New rule suggestion: Physics reports take you about 24 min (rule says 45). Review" with a link to Settings → Rules, and one or two lines on how rules work. Once per suggestion, dismissible.
- Revamp the Rules page. Ideas: write rules as a sentence ("In [class], [type] with '[word]' in the title takes [time]"); show which upcoming items each rule matches ("matches 4 items: ...") so you can see it working; show, on each item, which rule set its time (we already track `source`); drop up/down ordering by sorting specific rules above general ones automatically. Problem today (2026-11-11): even I don't know how to add or edit a rule and make it take effect. Either explain it much better or rethink it.
- Suggest a rule from your own edits, not just logged times: few users log times, but they do change estimates. If you change the time on items that match the same pattern (same class + type or title word) about 3 times, suggest a rule ("You set 3 CSE 340 quizzes to 10 min. Make that a rule?").
- Measure the time instead of guessing it (2026-11-17). When you open an assignment from the planner (its title link; maybe the popup too), remember when. When you check it off, the "Log time" form starts with the time since then instead of the estimate; you still confirm or change it. Only suggest a measured time when it's believable: the last open, same day, between about 2 minutes and 6 hours; otherwise the estimate as now (opening to peek, or leaving a tab open overnight, shouldn't count). One timestamp per item, local only, cleared when it's checked off. Clicks from the planner only: watching Canvas tabs would need more permissions and feel like tracking. Feeds better logged times, so better suggested rules. **In the 1.7 plan.**
- "Reset default rules" button: puts back the All-classes defaults (report/essay/exam... 2 h, survey/evaluation 5 m, quiz/reading 20 m) without touching class rules or rules you added. My setup has only 2 All-classes rules; likely because it was set up before the defaults were added (the old keyword rules carried over), so early users probably have the same gap. Check before building.

**Planner page**

- Sync progress bar: "Syncing class 3 of 7" with a bar. Sync already goes one class at a time, so this is cheap. **Done 2026-11-11.**
- Day cards smaller. Options: (a) just shrink them; (b) week summary card above them; (c) make them meters like the forecast. Leaning (a): the forecast already uses bars, and a third style for "hours per day" could confuse.
- "Open Canvas" link (in the sidebar, under Settings). No other quick links (decided 2026-11-11: the planner replacing the new tab page is partly about cutting distractions). **Done 2026-11-11.**

- More time today, from the home page (2026-11-16). A quick "+30m / +1h" on today's hours, right where today's list is, for when you have a free evening. The planner can already change one day's hours (per-date override, `plan.js` ~line 171); this is just a shortcut to it, not a new setting. Only for today (other days stay in the week view). Watch it doesn't crowd the top row. **Done 2026-11-16**, in 1.6 on purpose: see how people use it before the layout pass.
- New tab page on/off (2026-11-16). Taking over the new tab stays the default, but say so in setup ("The planner is your new tab page. Keep it?") and add a switch in Settings → General, so nobody has to go to browser settings or disable the add-on. Catch: the override is fixed in `manifest.json` and neither browser lets an add-on turn it off itself. So "off" would mean the page steps aside: a blank page, or forward to a page the user picks. Check first what each browser allows (Firefox may refuse to open `about:newtab`/`about:home` from an add-on; Chrome may not let it open its own new tab page), and whether that needs a new permission (it shouldn't). If "off" can only be a blank page, say so plainly in the setting.

- Semester view (wanted 2026-12-05). One screen that shows how far off the big things are. Weeks Sun–Sat as rows, from today to the end of term (past weeks collapsed), so you can see "the final is 6 weeks out" at a glance. Two things on it:
  1. **Big dates first:** exams/finals (already detected by `isExam`) as markers on their day, then projects (by title or rule keyword, e.g. report/essay/project, same as the 2 h default rules). Filter chips: Exams · Projects · All.
  2. **Workload by week:** a small bar per week (planned hours from the plan, plus due-item estimates further out), so heavy weeks stand out before you get there. Reuse the forecast bar style; no new chart type.
  Readings: depend on the Modules work below (they aren't assignments, so Canvas doesn't list them yet). Add a "Readings" chip only once module items can be added to the plan.
  Guardrails: read-only overview, no editing or dragging (that stays in the week view), no clock times, no month grid (not a calendar app). Check overlap first: the "Due in the next 14 days" panel and the forecast already cover the near term; this should cover the rest of the semester, not repeat them. Could replace the 14-day panel's role rather than add a third view.
  **Decided 2026-12-05:**
  - Where: a switch on the forecast ("Next 14 days / Semester"), not a new page or sidebar link.
  - Semester end: compare Canvas's term end with the last due date and take the later one, unless it's absurdly later (say 3+ weeks past the other, e.g. a term that ends long after finals for grading), then take the earlier one. Use the latest across all planned classes (block classes like AI 101 end early; classes with no due dates, like CSE Majors, are ignored). If there's no term date, use the last due date.
  - Before building: term dates aren't in `test/fixtures/` (the course objects there have only id, name and code), and sync doesn't ask for them. Capture a real `/api/v1/courses?include[]=term` response (read-only, no new permission) and check how BYU-I's term end compares to the last due dates (Dec 15–17 for fall 2026). Pick the "absurdly later" cutoff from that.
  - **Checked 2026-12-05** (`test/fixtures/canvas-explore.json`): Fall 2026 term runs 2026-09-12 → 2026-12-20 on every class; last due dates are Dec 15–17. They agree within days, so the rule picks the term end (Dec 20). The 3-week cutoff holds. "CSE Majors" is in a "Non-Academic" term with no dates: skip terms without an end. The term start also gives "Week 13 of 15".
  - **Changed 2026-12-05/06** (1.8, as shipped): the grid has weeks as rows and days as columns, scrolls on its own, and clicking a day this week or next opens it; the week list and Exams/Projects/Other chips were removed (Michael's call). Term end: the term end wins; the last due date stretches it only if later by at most 21 days. Original build notes:
  - **Built 2026-12-05** (1.8): the switch, week rows with bars, Exams/Projects/Other chips. Plus a heat-map grid of the whole term above the weeks (Michael's idea, 2026-12-05; overrides the "no month grid" guardrail: it's a glance, not a calendar): one column per week, days colored by exam class or, with a switch, by workload; today outlined; hover shows what's due.

**Grades** (WIP idea)

- Grade per class next to its name in the sidebar (one extra read-only call). Hidden by default (anyone can see a new tab), with a small "Show grades" toggle. Keep it uncluttered. **Done 2026-11-16** (1.6).
- How much an assignment affects your grade: from points and assignment group weights (`/courses/:id/assignment_groups`, read-only). E.g. "Worth 4% of your grade" chip, or "a 0 here drops you from 93% to 89%". Start with the simple "% of grade" chip. **Done 2026-11-16** (1.6): chip on items worth 5%+; classes with no score (e.g. CSE Majors) show none.
- **Step 1 done 2026-11-16:** "% of grade" chip on items worth 5%+, Catch up ordered by grade share (Up next stays today's work), class score in the sidebar behind Show grades. Sync adds `include[]=total_scores` and one `assignment_groups` call per class.
- Per-class grade breakdown on Insights (wanted 2026-11-16): each class's groups and weights, how you're doing in each, with the other stats.
- Grade analytics on Stats (wanted, 2026-11-11): grade per class, how on-time/early work lines up with grades, and how upcoming assignments could move your grade. Needs a workshop before building: make it usable, helpful, maybe even fun, without turning Stats into a dashboard. Same "Show grades" toggle.

**Modules / things you don't submit**

- Readings, prep and study modules don't show because they aren't assignments. Canvas has a read-only modules API (`/courses/:id/modules?include[]=items`) with module items and, when the teacher sets requirements, whether you've completed them. Need to check what real BYU-I modules look like: pull a real sample into `test/fixtures/` when we start this.
- Step 1: a Modules tab in the class view (click a class) listing every module and item with links, done ones checked.
- Step 2: "Add to plan" on a module item makes it a task (reuses tasks) with a due day, or a repeating task ("Religion reading before Tuesday class, every week").
- Maybe later: a "show everything" switch that plans module items automatically, if their dates are usable.

**To Add**

- Setting it up so TAs can see what needs to be graded. Idk how that works for BYUI yet though so not necessary right now. 
- Also, do assignments that aren't submittable in Canvas show up? Or is there a way to add them? (Assignments with no submission do show, setting "Include non-submittable". Readings that are only module pages don't: see Modules above.)
- Chrome compatibility if possible. (Later) 
- Show class grades (optional, not necessary; see Grades above). Current score per class in the class view and/or Stats. Needs one more read-only call (`/courses?include[]=total_scores`). Display only: don't reorder the normal schedule by grade (Catch up may be ordered by grade impact, decided 2026-11-11). Maybe: a "late"/"missing" chip from the submission data we already sync. **Done 2026-11-16** (1.6, sidebar behind Show grades).

**Themes and look** (wanted 2026-11-11; workshop before building)

- Overall: the themes are great as they are. After living with them and hearing what users think, do a round of tweaks. Workshop it: screenshots of each theme in light and dark, design review, pick changes together. Collect people's reactions in the meantime.
- Plain looks plain, holidays festive (see the icon and bar notes under Next update).
- Fall: keep the falling leaves.
- Pause animations when idle (2026-11-16): falling shapes and the holiday splash freeze after a minute with no mouse, keyboard or scrolling, or while the tab is hidden; any input resumes. **Done 2026-11-16.**
- Halloween only: swap the falling leaves for pumpkins, bats and ghosts that fly around (an animation update, not just a new shape falling). Must respect reduced motion (no movement when the system asks for less) and stay light on CPU.
- Backgrounds, subtle: Halloween gets a slightly Halloween-y background; Thanksgiving gets one too (cornucopias, pilgrim hats or turkeys, something small and faint). Same faintness as today's leaf background so text stays easy to read. Thanksgiving **done 2026-11-16** (acorns, leaves, a little pie). Halloween: next fall.

**Accessibility** (wanted 2026-11-11; research first)

- Dyslexia-friendly font option (OpenDyslexic shipped in 1.9 with a little extra spacing; research 2026-12-08: a 2026 meta-analysis found no reliable reading benefit from dyslexia fonts, spacing and familiar sans-serifs matter more. A spacing setting is the evidence-backed next step). Research first and find hard data, not marketing: you found two fonts said to help. My understanding (to verify): studies of OpenDyslexic and Dyslexie mostly found no reading benefit over a plain sans-serif, while larger text, more letter/line spacing and shorter lines did help. So the option might be "easier reading" (font plus spacing), not just a font. Fonts must be bundled in the extension (no remote fonts) with a license that allows it (OpenDyslexic is SIL OFL; Dyslexie is commercial). Candidates to look at: your two, Lexend, Atkinson Hyperlegible.
- Colorblind toggle, maybe. First check whether it's needed: color should never be the only signal (chips already have words: "due today", "missing"), and run each theme through a colorblind simulator (red vs green done/over, amber vs gold). Only add a toggle if that check finds problems a palette fix can't solve; a toggle is one more setting to explain.

**Insights: Stats page overhaul** (wanted 2026-11-11)

- Rename Stats to Insights and overhaul it: more helpful analytics and insights into how you work and your homework time, not just numbers. Each insight should say something you can act on ("Physics takes you 40% longer than planned: raise its estimate?"). Workshop which ones before building; pick a few good ones, not all. Includes the streak follow-up above, grade analytics (under Grades), and the list below.

**Stats ideas** (pick some, not all)

- How early you finish: average days before the due date, overall and by class. The whole point of the planner, so probably the headline number. **Overall done 2026-12-05** (1.8: typical days early over 4 weeks, trend, share done a day early). By class: later.
- On time vs late: count/percent per class (Canvas `late` flag or submitted after due).
- Hours per week over the semester: small bar chart, maybe with planned vs actual.
- When you submit: time of day (late-night submissions), from `submittedAt`.
- Sticking to the plan: % of items finished on the day they were planned vs moved/pushed.
- Estimate accuracy over time: is "% of estimated time" getting closer to 100%?
- Hardest class: average difficulty and time per item side by side.
		
