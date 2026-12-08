# Store kit: releasing Planner for Canvas

Everything to put a new version on addons.mozilla.org (AMO), the Chrome Web Store and
GitHub. Each text block is a code block: use its copy button (or select inside it) and
paste as is. Paragraphs are single lines on purpose, so the stores don't get stray line
breaks.

Claude keeps this file current every release: version number, "This release" notes,
the description, and fresh screenshots.

## Where things are

| What | Where |
| --- | --- |
| Zip for both stores | `web-ext-artifacts/planner_for_canvas-<version>.zip` (`npm run build`) |
| Screenshots, promo tile, store icon | `web-ext-artifacts/store/<version>/` (`npm run shots:store`) |
| AMO developer hub | <https://addons.mozilla.org/developers/addons> → Planner for Canvas |
| AMO public page | <https://addons.mozilla.org/firefox/addon/planner-for-canvas/> |
| Chrome dashboard | <https://chrome.google.com/webstore/devconsole> → Planner for Canvas |
| Chrome public page | <https://chromewebstore.google.com/detail/planner-for-canvas/fmcaoocclnfmadbecebgjhhgmnbiahho> |
| GitHub releases | <https://github.com/mgabbitas/canvasplanner/releases> |
| Privacy policy | `PRIVACY.md` (AMO wants the text pasted; Chrome wants the URL below) |

## This release: 1.9.0

**Release notes** (AMO "Release notes" box on upload; also the top of the GitHub Release):

```
New in 1.9.0:
- Catch up page: overdue work has its own page in the sidebar, biggest share of your grade first, then the quickest. Do today puts an item on today's list; work Canvas has closed is listed last so you can ask about it or dismiss it. Today shows one line about overdue work instead of the whole list.
- Search: the magnifier at the top finds any assignment, unfinished or finished, by title or (if you like) description.
- Text size: a slider in Settings → Appearance, from 90% to 130%. Menus and the toolbar popup grow with it.
- Fonts: System, Lexend, OpenDyslexic, Comic Neue, Lora or Courier Prime. All built in; nothing is downloaded.
- Sidebar color: each color theme tints the sidebar to match, and Custom lets you pick it.
- Grade charts name the graded day you point at, right under the chart.
- Fixes: overdue work no longer blocks "week done" cheers wrongly or hides from the sidebar, one overdue count everywhere, split assignments finish in one check when overdue, and more.
```

**Listing changes this release:** description updated (paste it in both stores);
new screenshots in `web-ext-artifacts/store/1.9.0/`.

## Every release: steps

### 1. Claude (before you upload)

1. Bump the version in `manifest.json` and `package.json`, add the README changelog line.
2. `npm test`, `npm run check:ui`, `npx web-ext lint`, a quick Chromium check.
3. `npm run build` and `npm run shots:store`.
4. Update this file: "This release" notes, description if features changed.
5. Push to GitHub (with your OK), so the privacy policy link shows the current text.

### 2. Firefox: AMO

1. Developer hub → **Planner for Canvas** → **Upload New Version**.
2. How to distribute: **On this site**. Continue.
3. Upload the zip. Wait for validation; the `service_worker` warning is expected. Continue.
4. Source code: **No**.
5. **Release notes:** paste the block from "This release". Submit.
6. If the description or screenshots changed: **Edit Product Page** →
   - Description: paste **Description** below. Save.
   - Screenshots (under Media): delete the old ones, upload `1-…` to `6-…` in order. Save.
7. If `PRIVACY.md` changed: **Edit Product Page** → Privacy policy → paste its text.
8. When it's signed (minutes to a day): the version's page → download the `.xpi` into
   the project folder, for the GitHub Release.

### 3. Chrome Web Store

1. Dashboard → **Planner for Canvas** → **Package** → **Upload new package** → the zip.
   (A `browser_specific_settings` warning is fine; that's Firefox's section.)
2. If the description or screenshots changed: **Store listing** tab →
   - Description: paste **Description** below.
   - Screenshots: Chrome takes **5 at most**. Remove the old ones, upload `1-`, `2-`,
     `3-`, `5-`, `6-` (skip `4-settings-week`).
   - Save draft.
3. If permissions changed: **Privacy** tab → paste the matching justification below.
4. **Submit for review.** Reviews take a few days. You can't upload another version while
   one is in review.

### 4. GitHub Release (Claude, with your OK)

Tag `v<version>`, release notes from "This release" plus the install line below, the
signed `.xpi` attached as `canvas-planner.xpi` (exactly that name).

```
**Install:** download `canvas-planner.xpi` below (signed by Mozilla) and drag it onto a Firefox window. Or get it from [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/planner-for-canvas/) or the [Chrome Web Store](https://chromewebstore.google.com/detail/planner-for-canvas/fmcaoocclnfmadbecebgjhhgmnbiahho), which keep it up to date.
```

---

## Listing text

Paste these only when they changed (step 2.6 / 3.2), or when a store asks.

**Name:**

```
Planner for Canvas
```

**Summary** (AMO, 250 characters max):

```
Turns your Canvas assignments into a weekly plan with earlier target days, so homework is done by Wednesday instead of the night it's due. Read-only, private, works with any school's Canvas. Not affiliated with Instructure.
```

**Short description** (Chrome reads it from `manifest.json`; nothing to paste):
"Plans self-assigned target dates for your Canvas assignments, so work gets done early."

**Description** (both stores, current as of 1.9.0):

```
Planner for Canvas turns your Canvas assignments into a weekly plan. Instead of working to the official due dates, every assignment gets an earlier target day, and the week's work is spread across the time you actually have each day, so it's done by Wednesday instead of piling up on the weekend.

What it does:
• Plans your week: each day shows what to work on, grouped by class, with how long it should take. Today's most urgent item is marked "up next".
• Fits your schedule: set how much homework time you have each day and which day you want to be done by. Work that doesn't fit is called out, never quietly pushed past its due date. Got a free evening? +30m / +1h adds time to today.
• Plans around exams: pick the day you'll take an online exam, and add study time the day before or spread it out.
• Shows the whole semester: a grid of every week, colored by exams or by workload, so busy weeks don't sneak up on you.
• Splits big assignments: choose the days to work on it, and move each part like any item.
• Shows what matters for your grade: assignments worth 5% or more show their share of the grade, and on Catch up those come first. Class scores stay hidden unless you turn on "Show grades".
• Flags what's urgent: due today and due tomorrow stand out. Overdue work waits on its own Catch up page, biggest share of your grade first, and one click puts it on today's list.
• Finds anything: search every assignment, finished or not, by title or description.
• Takes your own tasks: add things Canvas doesn't track, one-off or repeating.
• Learns your pace: log how long things took, and Stats suggests better estimates. Stats also shows how many days early you typically finish.
• Grades over time (optional): a chart of each class's grade, and what you need on the rest to finish where you want.
• Streaks for weeks on target and days on plan.
• Toolbar button with today's list and a count of what's left.
• Same settings on your other computers, through your browser's own sync.
• Themes, dark mode, text size, six fonts (including OpenDyslexic), holiday looks, and a calendar (.ics) export.
• An example semester with made-up classes, for the first-time tour or for showing someone the planner.

Heads up: the planner becomes your new tab page, and the first time you open Canvas in a browser session it opens the planner and syncs (you can turn both off in Settings → General).

Private by design: it only reads your courses, assignments and scores from your school's Canvas, using the login already in your browser. Everything stays in your browser; only your settings go to your browser's own sync, and you can turn that off. No account, no server, no analytics. It never submits or changes anything in Canvas.

Works with any school's Canvas at an instructure.com address (like byui.instructure.com). Planner for Canvas is an independent, open-source (MIT) project, not made by or affiliated with Instructure.
```

**Notes for reviewers** (AMO, only if asked; fine for Chrome too):

```
Plain JavaScript, no bundler, no minification, no remote code; the zip is the source (also at https://github.com/mgabbitas/canvasplanner, MIT). Network requests go only to the Canvas address the user enters (always *.instructure.com), GET only, with credentials: 'include' so the browser's existing Canvas login is used. Canvas text is inserted with textContent only. Without a Canvas account, a fresh install shows an example semester with made-up classes and a short tour; after the tour it asks for a school address. Settings → General → Show example semester brings the example back.
```

### Chrome Privacy tab (paste only if Chrome asks again or permissions change)

**Single purpose:**

```
Plan the user's Canvas homework: read their assignments from their school's Canvas and lay them out as a weekly schedule with earlier target days, in a new-tab page and a toolbar popup.
```

**storage:**

```
Saves the user's settings, synced assignments and progress in the browser. Settings (not assignments or progress) also go to the browser's own sync storage so the user's other computers get them; the user can turn that off. Nothing is stored anywhere else.
```

**Host permission `https://*.instructure.com/*`:**

```
Canvas is hosted at a different instructure.com address for each school (e.g. byui.instructure.com). The extension reads the user's courses and assignments from the one address they enter, using GET requests only, with their existing login.
```

**Content script on `*.instructure.com`:**

```
Only sends a "user is on Canvas" message so the extension can open the planner or refresh data. It reads nothing from the page.
```

**New tab override:**

```
The planner is the extension's main page and is shown on the new tab, as the listing says.
```

- Remote code: **No, I am not using remote code**.
- Data usage: **Website content** ticked, plus the three certifications.
- Privacy policy URL:

```
https://github.com/mgabbitas/canvasplanner/blob/main/PRIVACY.md
```

### Fixed listing settings (already set; for reference)

- AMO: slug `planner-for-canvas`, category Other, license MIT, support
  `https://github.com/mgabbitas/canvasplanner/issues`, homepage
  `https://github.com/mgabbitas/canvasplanner`, listed, "On this site".
- Chrome: category Education, English, store icon `store-icon-128.png`, small promo
  tile `promo-tile-440x280.png`, homepage and support URLs as above, free, all regions.
