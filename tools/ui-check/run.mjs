// Browser check: serves a copy of the extension with a fake `browser` API loaded with
// your real Canvas fixture, runs it in headless Firefox, clicks through the main
// actions, and prints a pass/fail report. Needs test/fixtures/canvas-dump.json and
// Firefox. Usage: npm run check:ui   (add -- --screenshot to also save screenshots)
process.env.TZ = process.env.TZ || 'America/Denver';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const FIXTURE = join(REPO, 'test/fixtures/canvas-dump.json');
if (!existsSync(FIXTURE)) {
  console.log('Skipped: test/fixtures/canvas-dump.json not present.');
  process.exit(0);
}

const { normalizeAssignment, normalizeCourse, normalizeGroups } = await import(join(REPO, 'src/sync/normalize.js'));
const { mergeCourse } = await import(join(REPO, 'src/storage/merge.js'));
const { migrate } = await import(join(REPO, 'src/storage/schema.js'));

// The fixture is a Canvas snapshot from this day. Its dates are moved forward by whole
// weeks so it always looks recent (same weekdays); otherwise, as weeks pass, nearly
// everything turns overdue and piles onto today.
const FIXTURE_TAKEN = '2026-09-29';
const DAY_MS = 24 * 60 * 60 * 1000;
const shiftDays = Math.max(0, Math.floor((Date.now() - new Date(`${FIXTURE_TAKEN}T12:00:00`).getTime()) / (7 * DAY_MS)) * 7);

/** Move an ISO timestamp by shiftDays on the local calendar (keeps wall-clock time across DST). */
function shiftIso(iso) {
  if (!iso) return iso;
  const d = new Date(iso);
  d.setDate(d.getDate() + shiftDays);
  return d.toISOString();
}
const shiftDate = (ymd) => shiftIso(`${ymd}T12:00:00`).slice(0, 10);
// The page's clock: the Monday after the snapshot (moved by the same weeks), 10 AM, the
// day the checks were written for (an exam is open, some work is overdue). A fixed
// Monday leaves the whole week ahead whatever day the check runs; on the real date,
// late in the week, splits and exam days had no room to test.
const CHECK_DAY = '2026-10-05';
const CHECK_NOW = new Date(`${shiftDate(CHECK_DAY)}T10:00:00`).getTime();

// Stored state as a sync would leave it, plus a few logged times for Stats.
function buildState() {
  const fx = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  // Grades (scores, group weights) when that fixture is there too.
  const GRADES = join(REPO, 'test/fixtures/canvas-grades.json');
  const grades = existsSync(GRADES) ? JSON.parse(readFileSync(GRADES, 'utf8')) : [];
  let items = {};
  const courses = {};
  for (const c of fx) {
    const course = normalizeCourse(c.course);
    if (!course) continue;
    const g = grades.find((x) => String(x.course.id) === course.id);
    courses[course.id] = g ? {
      name: course.name, weighted: g.course.apply_assignment_group_weights === true,
      score: g.course.enrollments[0]?.computed_current_score ?? null, groups: normalizeGroups(g.assignment_groups),
    } : { name: course.name };
    // Fall 2026 term dates (as the real capture has them), for the Semester view.
    Object.assign(courses[course.id], { termStart: shiftIso('2026-09-12T06:00:00Z'), termEnd: shiftIso('2026-12-20T07:00:00Z') });
    items = mergeCourse(items, c.course.id, c.assignments.map((a) => normalizeAssignment(a, c.course.id)));
  }
  for (const item of Object.values(items)) {
    for (const k of ['dueAt', 'unlockAt', 'lockAt', 'submittedAt', 'prevDueAt']) item[k] = shiftIso(item[k]);
  }
  Object.keys(items).filter((id) => items[id].canvasDone).slice(0, 8).forEach((id, i) => {
    items[id].log = { minutes: 15 + i * 5, difficulty: (i % 5) + 1, finishedOn: shiftDate(`2026-09-2${i % 9}`) };
  });
  return { ...migrate({ items, courses }), meta: { lastSyncAt: new Date(CHECK_NOW - 60000).toISOString(), lastError: null }, checkNow: CHECK_NOW };
}

const work = mkdtempSync(join(tmpdir(), 'canvasplanner-ui-'));
const site = join(work, 'site');
cpSync(join(REPO, 'src'), join(site, 'src'), { recursive: true });
writeFileSync(join(site, 'data.json'), JSON.stringify(buildState()));
// The example semester (?demo), on a fixed Tuesday 10 AM.
const { sampleState } = await import(join(REPO, 'src/storage/sample.js'));
const DEMO_NOW = new Date('2026-12-08T10:00:00').getTime();
// Already toured, so screenshots show the page, not the tour.
writeFileSync(join(site, 'data-demo.json'), JSON.stringify({ ...migrate({ ...sampleState(DEMO_NOW), onboarding: { seenVersion: '9.0.0', toured: true } }), checkNow: DEMO_NOW }));
for (const f of ['stub.js', 'clickthrough.js']) cpSync(new URL(f, import.meta.url), join(site, 'src/ui', f));
const page = readFileSync(join(site, 'src/ui/planner.html'), 'utf8').replace(
  '<script type="module" src="planner.js"></script>',
  '<script src="stub.js"></script><script type="module" src="planner.js"></script><script type="module" src="clickthrough.js"></script>',
);
writeFileSync(join(site, 'src/ui/check.html'), page);
// For screenshots of the task form: open it as soon as the page has rendered.
writeFileSync(join(site, 'src/ui/shot-taskform.js'), `const t = setInterval(() => {
  const b = document.querySelector('[data-key="add-task"]');
  if (!b) return;
  clearInterval(t);
  b.click();
  const f = document.querySelector('dialog.task-dialog');
  f.querySelector('[data-key="task-title"]').value = 'Study for the midterm';
  f.querySelector('textarea').value = 'Chapters 4-6, practice problems';
}, 20);`);
const SLOW = '<img src="/slow.gif" alt="" hidden>';
writeFileSync(join(site, 'src/ui/taskform-shot.html'), page.replace('<script type="module" src="clickthrough.js"></script>', `<script type="module" src="shot-taskform.js"></script>${SLOW}`));
// For screenshots of the review invite: check off the first item once the page has rendered.
writeFileSync(join(site, 'src/ui/shot-review.js'), `const t = setInterval(async () => {
  if (!document.querySelector('.day .item')) return;
  clearInterval(t);
  const { items } = await browser.storage.local.get('items');
  for (const i of Object.values(items).filter((x) => x.canvasDone).slice(0, 10)) items[i.id] = { ...i, manualDone: true, doneOn: '2026-10-01' };
  await browser.storage.local.set({ items });
  await new Promise((r) => setTimeout(r, 200));
  const box = document.querySelector('.day .item input[type=checkbox]:not(:disabled)');
  box.checked = true;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}, 20);`);
writeFileSync(join(site, 'src/ui/review-shot.html'), page.replace('<script type="module" src="clickthrough.js"></script>', `<script type="module" src="shot-review.js"></script>${SLOW}`));
cpSync(new URL('popupcheck.js', import.meta.url), join(site, 'src/popup/popupcheck.js'));
writeFileSync(join(site, 'src/popup/popup-shot.html'), readFileSync(join(site, 'src/popup/popup.html'), 'utf8').replace(
  '<script type="module" src="popup.js"></script>',
  '<script src="../ui/stub.js"></script><script type="module" src="popup.js"></script>',
));
writeFileSync(join(site, 'src/popup/check.html'), readFileSync(join(site, 'src/popup/popup.html'), 'utf8').replace(
  '<script type="module" src="popup.js"></script>',
  '<script src="../ui/stub.js"></script><script type="module" src="popup.js"></script><script type="module" src="popupcheck.js"></script>',
));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
let onReport;
const server = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/report') {
    let body = '';
    for await (const chunk of req) body += chunk;
    res.end('ok');
    onReport?.(JSON.parse(body));
    return;
  }
  // Holds a screenshot page's load event (Firefox --screenshot fires on load) so its script can act first.
  if (req.url === '/slow.gif') { setTimeout(() => { res.statusCode = 404; res.end(); }, 1500); return; }
  const path = normalize(join(site, decodeURIComponent(req.url.split('?')[0].split('#')[0])));
  if (!path.startsWith(site)) { res.statusCode = 403; res.end(); return; }
  try {
    res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/src/ui/check.html`;
const popupBase = `http://127.0.0.1:${server.address().port}/src/popup/check.html`;

function firefox(args) {
  const profile = mkdtempSync(join(work, 'profile-'));
  return spawn('firefox', ['--headless', '--no-remote', '--profile', profile, ...args], { stdio: 'ignore' });
}

async function clickThrough(url) {
  const report = new Promise((resolve) => { onReport = resolve; });
  const ff = firefox([url]);
  const timeout = new Promise((r) => setTimeout(() => r({ steps: ['FAIL no report within 90 s'], errors: [] }), 90_000));
  const result = await Promise.race([report, timeout]);
  ff.kill();
  return result;
}

let failed = 0;
for (const [label, url] of [['Real data', `${base}?test`], ['First run (empty)', `${base}?test&empty`], ['Toolbar popup', popupBase], ['New user tour', `${base}?test&newuser`]]) {
  const { steps, errors } = await clickThrough(url);
  const fails = steps.filter((s) => s.startsWith('FAIL'));
  failed += fails.length + errors.length;
  console.log(`${label}: ${steps.length - fails.length}/${steps.length} passed${errors.length ? `, ${errors.length} errors` : ''}`);
  for (const s of process.env.VERBOSE ? steps : fails) console.log(`  ${s}`); // VERBOSE=1: every step
  for (const e of errors) console.log(`  ERROR ${e}`);
}

// --only=this,catchup: just those screenshots (and the extra ones only when named).
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? null;
if (process.argv.includes('--screenshot')) {
  for (const [name, hash, size, query] of [['this', '', '1400,1000'], ['next', 'next', '1400,1000'], ['stats', 'stats', '1400,1700'], ['settings', 'settings/rules', '1400,1000'], ['settings-week', 'settings/week', '1400,1000'], ['settings-data', 'settings/data', '1400,1000'], ['settings-classes', 'settings/classes', '1400,1000'], ['narrow', '', '700,1000'],
    ['loginerror', '', '1400,1000', '?loginerror'], ['noaccess', '', '1400,1000', '?noaccess'],
    ['appearance', 'settings/appearance', '1400,1000'], ['fall', '', '1400,1000', '?look=fall'],
    ['christmas-dark', '', '1400,1000', '?look=christmas&mode=dark'], ['custom-dark', 'settings/appearance', '1400,1000', '?look=custom&mode=dark'],
    ['halloween', '', '1400,1000', '?date=2026-10-31&holiday'], ['july4-dark', '', '1400,1000', '?preview=july4&mode=dark'],
    ['christmasday', '', '1400,1000', '?preview=christmasday&mode=light'], ['thanksgiving', '', '1400,1000', '?preview=thanksgiving&mode=light'],
    ['ocean', '', '1400,1000', '?look=ocean'], ['ocean-dark', '', '1400,1000', '?look=ocean&mode=dark'],
    ['sunset', '', '1400,1000', '?look=sunset'], ['forest', '', '1400,1000', '?look=forest'], ['lavender-dark', '', '1400,1000', '?look=lavender&mode=dark'], ['patriotic', '', '1400,1000', '?look=patriotic&somedone&roomy'], ['christmas-done', '', '1400,1000', '?look=christmas&somedone&roomy'],
    ['sunset-done', '', '1400,1000', '?look=sunset&somedone&roomy'], ['fall-alldone', '', '1400,1000', '?look=fall&mode=dark&alldone'],
    ['whatsnew', '', '1400,1000', ''], ['tour', '', '1400,1000', '?newuser'], ['neon', '', '1400,1000', '?look=neon&mode=light&somedone&roomy'],
    ['neon-appearance', 'settings/appearance', '1400,1000', '?look=neon'], ['welcome', '', '1400,800', '?empty&toured'],
    ['general', 'settings/general', '1400,1000', ''], ['general-dark', 'settings/general', '1400,1000', '?mode=dark'],
    ['stats-dark', 'stats', '1400,1700', '?mode=dark'], ['welcome-dark', '', '1400,800', '?empty&toured&mode=dark'],
    ['demo', '', '1400,1000', '?demo'], ['demo-next', 'next', '1400,1000', '?demo&nogate'], ['demo-next-narrow', 'next', '700,1000', '?demo&nogate'], ['demo-semester', '', '1400,1000', '?demo&semester&mode=dark'], ['demo-stats', 'stats', '1400,1800', '?demo&grades'], ['demo-stats-dark', 'stats', '1400,1800', '?demo&grades&mode=dark'], ['demo-stats-narrow', 'stats', '700,1800', '?demo&grades'], ['intro', '', '1400,1000', '?empty'], ['semester', '', '1400,1000', '?semester'], ['semester-load', '', '1400,1000', '?semester&load'], ['demo-semester-load', '', '1400,1000', '?demo&semester&load'], ['semester-narrow', '', '700,1400', '?demo&semester'], ['semester-dark', '', '1400,1000', '?semester&mode=dark&look=ocean'], ['newtab-off', '', '1400,800', '?newtaboff'], ['newtab-off-dark', '', '1400,800', '?newtaboff&mode=dark'],
    ['search', '', '1400,1000', '?search=reading'], ['search-dark-narrow', '', '700,1000', '?search=day&mode=dark'], ['search-open', '', '1400,600', '?search=%20'],
    ['appearance-fonts', 'settings/appearance', '1400,1400', '?font=lexend&text=115'],
    ...[85, 90, 95, 100, 105, 110, 115, 120, 125, 130].flatMap((t) => [[`text-${t}`, '', '1400,1000', `?text=${t}`], [`text-${t}-narrow`, '', '700,1000', `?text=${t}`]]),
    ['text-130-settings', 'settings/appearance', '1400,1400', '?text=130'], ['text-130-catchup', 'catchup', '1400,1000', '?text=130&mode=dark'],
    ['text-130-search', '', '700,1000', '?text=130&search=day'], ['text-130-stats', 'stats', '1400,1700', '?text=130'],
    ...[85, 100, 115, 130].flatMap((t) => [[`text-${t}-menu`, '', '1400,1000', `?text=${t}&click=menu-`], [`text-${t}-taskform`, '', '1400,1000', `?text=${t}&click=add-task`], [`text-${t}-popup-page`, '', '700,1000', `?text=${t}&click=menu-&mode=dark`]]),
    ['text-85-settings', 'settings/appearance', '1400,1400', '?text=85'],
    ...['atkinson', 'lexend', 'nunito', 'oswald', 'lora', 'serif'].map((f) => [`font-${f}`, '', '1400,1000', `?font=${f}&text=120`]),
    ['shelby', '', '1400,1000', '?look=shelby'], ['shelby-readable', '', '1400,1000', '?look=shelby&readable'], ['shelby-narrow', '', '700,1000', '?look=shelby&mode=dark'],
    ['shelby-appearance', 'settings/appearance', '1400,1400', '?look=shelby&shelby'], ['shelby-catchup', 'catchup', '1400,1000', '?look=shelby'],
    ['custom-sidebar', 'settings/appearance', '1400,1400', '?look=custom&sidebar=%23243b6b'], ['forest-dark', '', '1400,1000', '?look=forest&mode=dark'],
    ['catchup', 'catchup', '1400,1000'], ['catchup-dark', 'catchup', '1400,1000', '?mode=dark'], ['catchup-narrow', 'catchup', '700,1000'],
    ['catchup-mix', 'catchup', '1400,2400', '?catchupmix'], ['this-dotoday', '', '1400,1000', '?catchupmix'],
    ['appearance-narrow-130', 'settings/appearance', '700,1600', '?text=130']]) {
    if (only && !only.includes(name)) continue;
    // The text-size and font matrix (40-odd shots) only with --matrix or when named.
    if (!only && /^(text|font)-/.test(name) && !process.argv.includes('--matrix')) continue;
    const file = join(REPO, 'web-ext-artifacts', `ui-${name}.png`);
    await new Promise((r) => firefox(['--screenshot', file, '--window-size', size, `${base}${query ?? ''}#${hash}`]).on('exit', r));
    console.log(`Screenshot: ${file}`);
  }
  const formShot = join(REPO, 'web-ext-artifacts', 'ui-taskform.png');
  if (!only || only.includes('taskform')) {
    await new Promise((r) => firefox(['--screenshot', formShot, '--window-size', '1400,1000',
      `http://127.0.0.1:${server.address().port}/src/ui/taskform-shot.html`]).on('exit', r));
    console.log(`Screenshot: ${formShot}`);
  }
  for (const [name, query] of [['review', ''], ['review-dark', '?mode=dark']]) {
    if (only && !only.includes(name)) continue;
    const file = join(REPO, 'web-ext-artifacts', `ui-${name}.png`);
    await new Promise((r) => firefox(['--screenshot', file, '--window-size', '1400,1000',
      `http://127.0.0.1:${server.address().port}/src/ui/review-shot.html${query}`]).on('exit', r));
    console.log(`Screenshot: ${file}`);
  }
  for (const [name, query] of [['popup', ''], ['popup-text-85', '?text=85'], ['popup-text-130', '?text=130'], ['popup-shelby', '?look=shelby']]) {
    if (only ? !only.includes(name) : name !== 'popup') continue;
    const popupShot = join(REPO, 'web-ext-artifacts', `ui-${name}.png`);
    await new Promise((r) => firefox(['--screenshot', popupShot, '--window-size', '368,560',
      `http://127.0.0.1:${server.address().port}/src/popup/popup-shot.html${query}`]).on('exit', r));
    console.log(`Screenshot: ${popupShot}`);
  }
}

server.close();
rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
