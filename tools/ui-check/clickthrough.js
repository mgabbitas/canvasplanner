// Clicks through the app and POSTs a report to the check server (tools/ui-check/run.mjs).
const report = { steps: [], errors: [] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(sel, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const n = document.querySelector(sel); if (n) return n; await wait(30); }
  return null;
}
const $$ = (sel) => [...document.querySelectorAll(sel)];
function check(name, ok, detail = '') { report.steps.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); }
const fire = (node, type) => node.dispatchEvent(new Event(type, { bubbles: true }));
async function go(hash) { location.hash = hash; await wait(250); }

async function runEmpty() {
  // A new install: the tour runs on the example semester, then the welcome card.
  {
    await waitFor('[data-key="tour"]');
    check('intro: tour on the example semester', window.__store.demo === true && window.__store.demoIntro === true && $$('.legend li').length === 5
      && !!document.querySelector('[data-key="tour"]'));
    check('intro: banner says what comes next', /connect your own Canvas/.test(document.querySelector('[data-key="demo-note"]')?.textContent ?? ''));
    document.querySelector('[data-key="tour-skip"]').click();
    await waitFor('.welcome');
    await wait(100);
    check('intro: then the welcome card, example gone', !!document.querySelector('.welcome') && !window.__store.demo && !Object.keys(window.__store.items ?? {}).length
      && window.__store.onboarding?.toured === true);
  }
  await waitFor('.welcome');
  {
    check('example: not on the welcome card (Settings only)', !document.querySelector('[data-key="try-demo"]'));
    await go('#settings/general');
    document.querySelector('[data-key="settings-demo"]').click();
    await waitFor('[data-key="demo-note"]');
    check('example: classes and note show', !!document.querySelector('[data-key="demo-note"]') && $$('.legend li').length === 5, `${$$('.legend li').length} classes`);
    check('example: no way out but Settings', !document.querySelector('[data-key="demo-note"] button') && !document.querySelector('.side-sync button'));
    check('example: the tour starts', !!(await waitFor('[data-key="tour"]')));
    document.querySelector('[data-key="tour-skip"]')?.click(); await wait(150);
    check('example: sidebar says so', /Example semester/.test(document.querySelector('.side-sync')?.textContent ?? ''));
    check('example: no school saved', window.__store.demo === true && !window.__store.canvas?.host);
    await go('#stats');
    check('example: how early you finish', /days? (early|late)/.test(document.querySelector('.early-cards')?.textContent ?? ''), document.querySelector('.early-cards')?.textContent);
    await go('#settings/general');
    document.querySelector('[data-key="settings-demo-leave"]').click();
    await wait(300);
    await go('#');
    await waitFor('.welcome');
    check('example: leaving it clears it', !window.__store.demo && !Object.keys(window.__store.items ?? {}).length);
  }
  check('welcome shown', !!document.querySelector('.welcome'));
  check('welcome asks for the school first', !!document.querySelector('[data-key="school-input"]') && !document.querySelector('[data-key="welcome-sync"]'));
  const input = document.querySelector('[data-key="school-input"]');
  input.value = 'canvas.evil.com'; fire(input, 'input');
  await wait(300); // a redraw from the startup save must not lose what was typed
  check('typed school survives a redraw', document.querySelector('[data-key="school-input"]').value === 'canvas.evil.com');
  document.querySelector('[data-key="school-save"]').click(); await wait(100);
  check('bad school address refused', /instructure\.com/.test(document.querySelector('[data-key="school-error"]').textContent) && !window.__store.canvas?.host,
    `${document.querySelector('[data-key="school-error"]').textContent} | ${JSON.stringify(window.__store.canvas)}`);
  document.querySelector('[data-key="school-input"]').value = 'https://BYUI.instructure.com/courses';
  document.querySelector('[data-key="school-save"]').click();
  await wait(500); // saving the school starts the first sync, which fails offline
  check('school saved from a pasted link', window.__store.canvas?.host === 'byui.instructure.com', JSON.stringify(window.__store.canvas));
  check('welcome shows offline error', /Couldn't reach Canvas/.test(document.querySelector('.welcome')?.textContent ?? ''));
  check('welcome sync button', !!document.querySelector('[data-key="welcome-sync"]'));
  // The example is only offered before a school is chosen.
  check('no example once a school is saved', !document.querySelector('[data-key="try-demo"]'));
  report.errors = window.__errors;
}

// A fresh install right after its first sync: the tour runs once, What's new doesn't show.
async function runTour() {
  const layer = await waitFor('[data-key="tour"]');
  check('tour starts', !!layer);
  check('no What\'s new for a new install', !document.querySelector('[data-key="whats-new"]'));
  const total = Number(document.querySelector('[data-key="tour-count"]')?.textContent.match(/of (\d+)/)?.[1] ?? 0);
  check('tour has steps', total >= 6, `${total} steps`);
  for (let i = 1; i < total; i++) { document.querySelector('[data-key="tour-next"]').click(); await wait(60); }
  check('tour last step', document.querySelector('[data-key="tour-next"]')?.textContent === 'Done', document.querySelector('[data-key="tour-count"]')?.textContent);
  const spot = document.querySelector('.tour-spot').getBoundingClientRect();
  check('tour points at something', spot.width > 0 && spot.height > 0);
  document.querySelector('[data-key="tour-next"]').click(); await wait(200);
  check('tour done and remembered', !document.querySelector('[data-key="tour"]') && window.__store.onboarding?.toured === true);
  report.errors = window.__errors;
}

async function run() {
  // Screenshot pages load this file too: only click around on check runs.
  if (!new URLSearchParams(location.search).has('test')) return;
  if (new URLSearchParams(location.search).has('empty')) return runEmpty();
  if (new URLSearchParams(location.search).has('newuser')) return runTour();
  await waitFor('.day-tab');
  await wait(300);
  check('day tabs render', $$('.day-tab').length >= 2, `${$$('.day-tab').length} tabs`);
  check('week tab first', $$('.day-tab')[0]?.textContent.startsWith('Week'));
  check('page shows no "null", "undefined" or "[object …]"', !/\b(null|undefined)\b|\[object /.test(document.body.innerText),
    document.body.innerText.match(/.{0,40}(\b(null|undefined)\b|\[object ).{0,20}/)?.[0]);
  // Catch up (before anything below changes the data): today has one line, not the list;
  // the Catch up page has it, biggest grade share first; Do today puts one on today.
  const line = document.querySelector('[data-key="catchup-line"]');
  check('catch up: one line on today, no list', !!line && /\d+ overdue/.test(line.textContent) && !document.querySelector('[data-key="catch-up"]'), line?.textContent);
  check('catch up: in the sidebar with a count', /^\d+$/.test(document.querySelector('[data-key="nav-catchup"] .nav-count')?.textContent ?? ''));
  line?.click(); await wait(300);
  const catchUp = $$('[data-key="catchup-open"] .item').map((row) => !!row.querySelector('.chip.grade'));
  const firstPlain = catchUp.indexOf(false);
  check('catch up: biggest items first', catchUp.length > 0 && catchUp.includes(true) && (firstPlain < 0 || !catchUp.slice(firstPlain).includes(true)), catchUp.map(Number).join(''));
  check('catch up: page title', document.querySelector('#header h1')?.textContent === 'Catch up', document.querySelector('#header h1')?.textContent);
  const doBtn = document.querySelector('[data-key^="do-today-"]');
  const doId = doBtn?.dataset.key.slice('do-today-'.length);
  doBtn?.click(); await wait(300);
  check('catch up: Do today saves', /^\d{4}-\d{2}-\d{2}$/.test(window.__store.items[doId]?.plannedOn ?? ''), window.__store.items[doId]?.plannedOn);
  check('catch up: shows On today', /On today/.test(document.querySelector(`[data-key="do-today-${doId}"]`)?.textContent ?? ''));
  location.hash = ''; await wait(300);
  check('catch up: picked item on today', !!document.querySelector(`[data-key="catch-up"] [data-key="done-${doId}"]`));
  document.querySelector(`[data-key="catch-up"] [data-key="menu-${doId}"]`)?.click(); await wait(100);
  document.querySelector(`[data-key="catchup-back-${doId}"]`)?.click(); await wait(300);
  check('catch up: Back to Catch up', window.__store.items[doId]?.plannedOn === null && !document.querySelector('[data-key="catch-up"]'));
  // An existing user on a new version: What's new, no tour.
  check('What\'s new for an update', !!document.querySelector('[data-key="whats-new"]') && !document.querySelector('[data-key="tour"]'));
  document.querySelector('[data-key="whats-new-ok"]')?.click(); await wait(200);
  check('What\'s new dismissed and remembered', !document.querySelector('[data-key="whats-new"]') && window.__store.onboarding?.seenVersion === '1.3.0');
  // Date-dependent questions: answer whichever shows today.
  if (document.querySelector('[data-key="holiday-offer"]')) {
    document.querySelector('[data-key="holiday-no"]').click(); await wait(200);
    check('holiday question answered', window.__store.settings.holidayLooks === false);
  }
  const seasonOffer = document.querySelector('[data-key="season-offer"]');
  if (seasonOffer) {
    check('season offer wording', /Switch to the (Fall|Christmas) theme/.test(seasonOffer.textContent), seasonOffer.textContent);
    document.querySelector('[data-key="season-later"]').click(); await wait(200);
    check('season offer: not now', window.__store.settings.seasonAnswered.length === 1 && !document.querySelector('[data-key="season-offer"]'));
  }
  check('header shows today count', /Today: \d+ items?/.test(document.querySelector('#header')?.textContent ?? ''), document.querySelector('.subtitle')?.textContent);
  check('header streak counters', $$('#header .streak').length === 2, $$('#header .streak').map((x) => x.textContent).join(' | '));
  check('streak card opens Stats', document.querySelector('#header a.streaks')?.getAttribute('href') === '#stats');
  const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  check('today recorded for streak', Array.isArray(window.__store.dayLog?.[todayKey]?.left), JSON.stringify(window.__store.dayLog?.[todayKey]));
  // Search: magnifier opens a box; typing replaces the page with results; Finished and
  // descriptions; Escape closes it.
  document.querySelector('[data-key="search-open"]')?.click(); await wait(100);
  const searchBox = document.querySelector('[data-key="search-input"]');
  check('search: box opens focused', !!searchBox && document.activeElement === searchBox);
  searchBox.value = 'reading'; fire(searchBox, 'input'); await wait(200);
  const found = $$('[data-key="search-results"] .item');
  check('search: results by title', found.length > 0 && found.every((r) => /reading/i.test(r.querySelector('.title')?.textContent ?? '')), `${found.length}`);
  check('search: title says Search, typing kept focus', document.querySelector('#header h1')?.textContent === 'Search' && document.activeElement?.dataset.key === 'search-input');
  document.querySelector('[data-key="search-finished"]')?.click(); await wait(200);
  check('search: Finished shows done rows', $$('[data-key="search-results"] .item').every((r) => r.classList.contains('done')) && !!document.querySelector('[data-key="search-finished"][aria-pressed="true"]'));
  document.querySelector('[data-key="search-unfinished"]')?.click(); await wait(100);
  const sb = document.querySelector('[data-key="search-input"]');
  sb.value = 'zzqx nothing'; fire(sb, 'input'); await wait(200);
  check('search: no match says so', /Nothing unfinished matches/.test(document.querySelector('[data-key="search-empty"]')?.textContent ?? ''));
  document.querySelector('[data-key="search-input"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(200);
  check('search: Escape closes it', !document.querySelector('[data-key="search-input"]') && !!document.querySelector('.day-tab') && document.activeElement?.dataset.key === 'search-open');
  // Search works from any page (Stats here); clicking the page you're on closes it.
  location.hash = 'stats'; await wait(300);
  document.querySelector('[data-key="search-open"]')?.click(); await wait(100);
  const fromStats = document.querySelector('[data-key="search-input"]');
  fromStats.value = 'reading'; fire(fromStats, 'input'); await wait(200);
  check('search: results from Stats', $$('[data-key="search-results"] .item').length > 0);
  // The first letter redraws the page (the title says Search); later ones only the results.
  const typing = document.querySelector('[data-key="search-input"]');
  typing.value = 'reading w'; fire(typing, 'input'); await wait(200);
  check('search: typing keeps the same box', document.querySelector('[data-key="search-input"]') === typing && document.activeElement === typing);
  document.querySelector('[data-key="nav-stats"]')?.click(); await wait(200);
  check('search: nav to the same page closes it', !document.querySelector('[data-key="search-input"]') && document.querySelector('#header h1')?.textContent !== 'Search');
  location.hash = ''; await wait(300);
  // "!shelby!" in search: her theme, a welcome, and Undo.
  const lookBefore = window.__store.settings.look;
  document.querySelector('[data-key="search-open"]')?.click(); await wait(100);
  const code = document.querySelector('[data-key="search-input"]');
  code.value = '!Shelby!'; fire(code, 'input'); await wait(300);
  check('shelby: code unlocks and switches', window.__store.settings.shelbyUnlocked === true && window.__store.settings.look === 'shelby' && document.documentElement.dataset.look === 'shelby');
  check('shelby: welcome', /Welcome, Shelby!!/.test(document.querySelector('.toast')?.textContent ?? ''));
  check('shelby: always light, pink sidebar', document.documentElement.dataset.mode === 'light' && getComputedStyle(document.querySelector('.sidebar')).backgroundColor === 'rgb(244, 144, 179)');
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(300);
  check('shelby: Undo goes back, stays unlocked', window.__store.settings.look === lookBefore && window.__store.settings.shelbyUnlocked === true);
  check('sidebar nav', $$('.nav-link').length === 6 && !!document.querySelector('[data-key="open-canvas"]'));
  check('class legend', $$('.legend li').length > 0, `${$$('.legend li').length} classes`);
  check('rail forecast', !!document.querySelector('#rail .forecast'));
  // Semester view: switch, the term as a grid (weeks as rows), scrolled to this week, back to 14 days.
  {
    document.querySelector('[data-key="fc-semester"]').click(); await wait(300);
    check('semester: switch saved', window.__store.settings.forecastView === 'semester');
    check('semester: week number', /Week \d+ of \d+/.test(document.querySelector('.sem-head')?.textContent ?? ''), document.querySelector('.sem-head')?.textContent);
    check('semester: no week list under the grid', !document.querySelector('#rail .sem-week') && !document.querySelector('[data-key="sem-other"]'));
    const scroller = document.querySelector('#rail .sgrid-scroll');
    const todayCell = document.querySelector('#rail .sgrid .sg-c.today');
    const inView = (c) => { const r = c.getBoundingClientRect(); const v = scroller.getBoundingClientRect(); return r.top >= v.top && r.bottom <= v.bottom; };
    check('grid: today in view', todayCell && inView(todayCell), `scrollTop ${scroller?.scrollTop}`);
    check('grid: 7 columns', getComputedStyle(document.querySelector('#rail .sgrid')).gridTemplateColumns.split(' ').length === 8);
    // The heat map: whole weeks, today outlined once, exams in class colors, Workload shades.
    const cells = $$('#rail .sgrid .sg-c');
    check('grid: whole weeks', cells.length > 0 && cells.length % 7 === 0, `${cells.length} cells`);
    check('grid: today outlined once', $$('#rail .sgrid .sg-c.today').length === 1);
    check('grid: exam days filled', $$('#rail .sgrid .sg-c.exam').length > 0, `${$$('#rail .sgrid .sg-c.exam').length} exam days`);
    check('grid: class legend', $$('#rail .sg-key').length > 0);
    const examCell = document.querySelector('#rail .sgrid .sg-c.exam');
    examCell.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await wait(50);
    const tip = document.querySelector('#rail .sgrid-tip');
    check('grid: hover shows what is due', tip && !tip.hidden && tip.children.length >= 2, tip?.textContent);
    document.querySelector('[data-key="sgrid-load"]').click(); await wait(200);
    check('grid: workload shades', $$('#rail .sgrid .sg-c[class*="lv"]:not(.lv0)').length > 0 && !document.querySelector('#rail .sgrid .sg-c.exam'));
    check('grid: workload pressed', document.querySelector('[data-key="sgrid-load"]').getAttribute('aria-pressed') === 'true');
    document.querySelector('[data-key="sgrid-exams"]').click(); await wait(200);
    // Clicking a day opens it: next week's last clickable day lands on #next with its tab.
    const goCells = $$('#rail .sgrid .sg-c.go');
    const far = goCells.at(-1);
    const farDate = far?.dataset.date;
    far?.click(); await wait(300);
    const farTab = document.querySelector(`[data-key="daytab-${farDate}"]`) ?? document.querySelector('[data-key="daytab-week"]'); // a day off: the Week tab
    check('grid: a day opens its week and tab', location.hash === '#next' && farTab?.getAttribute('aria-selected') === 'true', `${location.hash} ${farDate}`);
    await go('#');
    document.querySelector('[data-key="fc-days"]').click(); await wait(250);
    check('semester: back to 14 days', !!document.querySelector('#rail ol.fc') && window.__store.settings.forecastView === 'days');
  }
  check('class groups', $$('.class-group').length > 0, `${$$('.class-group').length} groups`);

  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);
  check('week tab shows all days', $$('.day').length === $$('.day-tab').length - 1, `${$$('.day').length} days`);
  const firstDay = $$('.day-tab')[1]; firstDay.click(); await wait(150);
  check('day tab shows one day', $$('.day').length === 1);
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(150);
  check('arrow key moves tab', document.querySelector('.day-tab.active') !== null && document.querySelector('.day-tab.active') !== $$('.day-tab')[1]);
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);

  // Check off, undo. Ten items already submitted in Canvas were checked off here weeks
  // ago, so the one-time review invite shows (nothing in the plan changes).
  {
    const items = structuredClone(window.__store.items);
    for (const i of Object.values(items).filter((x) => x.canvasDone).slice(0, 10)) items[i.id] = { ...i, manualDone: true, doneOn: '2026-10-01' };
    await browser.storage.local.set({ items }); await wait(300);
  }
  const box = document.querySelector('.day .item input[type=checkbox]:not(:disabled)');
  const id = box?.getAttribute('data-key')?.replace('done-', '');
  box.checked = true; fire(box, 'change'); await wait(200);
  check('check-off toast', !!document.querySelector('.toast'), document.querySelector('.toast-msg')?.textContent);
  check('item marked done', window.__store.items[id]?.manualDone === true);
  const review = document.querySelector('[data-key="review-link"]');
  check('review invite under the check-off', !!review && /^https:\/\/(addons\.mozilla\.org|chromewebstore\.google\.com)\//.test(review.href)
    && review.target === '_blank' && !!document.querySelector('[data-key="toast-Undo"]'), review?.href);
  check('review invite remembered once shown', window.__store.settings.reviewAsked === true);
  document.querySelector('[data-key="review-no"]')?.click(); await wait(100);
  check('No thanks hides the invite, keeps the toast', !document.querySelector('[data-key="review-invite"]') && !!document.querySelector('.toast'));
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(200);
  check('undo restores', window.__store.items[id]?.manualDone === false && !document.querySelector('.toast'));

  // Open it from its title, 32 minutes pass, check off, log time: starts at the measured 30.
  const titleLink = document.querySelector(`[data-key="done-${id}"]`).closest('.item').querySelector('a.title');
  const stay = (e) => e.preventDefault(); // don't actually leave for Canvas
  document.addEventListener('click', stay, { once: true });
  titleLink?.click(); await wait(200);
  check('opening an assignment is remembered', !!window.__store.items[id]?.openedAt, String(window.__store.items[id]?.openedAt));
  const PinnedDate = window.Date;
  window.Date = class extends PinnedDate {
    constructor(...a) { super(...(a.length ? a : [PinnedDate.now() + 32 * 60000])); }
    static now() { return PinnedDate.now() + 32 * 60000; }
  };
  const box2 = document.querySelector(`[data-key="done-${id}"]`);
  box2.checked = true; fire(box2, 'change'); await wait(200);
  window.Date = PinnedDate;
  check('review invite never comes back', !document.querySelector('[data-key="review-invite"]'));
  check('check-off measures the time and clears the open', window.__store.items[id]?.measuredMinutes === 30 && window.__store.items[id]?.openedAt === null,
    `${window.__store.items[id]?.measuredMinutes} ${window.__store.items[id]?.openedAt}`);
  document.querySelector('[data-key="toast-Log time"]')?.click(); await wait(100);
  const minutes = document.querySelector('.log-minutes');
  check('log form opens', !!minutes);
  check('log form starts with the measured time', minutes?.value === '30' && !!document.querySelector('[data-key="log-note"]'), minutes?.value);
  minutes.value = '30';
  const slider = document.querySelector('.log-diff'); slider.value = '4'; fire(slider, 'input');
  document.querySelector('.log-form').requestSubmit(); await wait(250);
  check('log saved', window.__store.items[id]?.log?.minutes === 30 && window.__store.items[id]?.log?.difficulty === 4, JSON.stringify(window.__store.items[id]?.log));
  check('check-off records the day', /^\d{4}-\d{2}-\d{2}$/.test(window.__store.items[id]?.doneOn ?? ''));
  // Logging from the open "Done this week" panel keeps it open and the page where it was.
  const donePanel = () => $$('details.panel').find((d) => /^Done this week/.test(d.querySelector('summary').textContent));
  donePanel().open = true; await wait(50);
  const logBtn = donePanel().querySelector('[data-key^="log-"]');
  const logId = logBtn.getAttribute('data-key').replace('log-', '');
  logBtn.scrollIntoView({ block: 'center' }); await wait(50);
  const rowTop = () => document.querySelector(`[data-key="log-${logId}"]`).getBoundingClientRect().top;
  const topBefore = rowTop();
  logBtn.click(); await wait(100);
  document.querySelector('.log-minutes').value = '45';
  document.querySelector('.log-form').requestSubmit(); await wait(250);
  check('log from Done panel saved', window.__store.items[logId]?.log?.minutes === 45, JSON.stringify(window.__store.items[logId]?.log));
  check('Done panel stays open after logging', donePanel()?.open === true);
  // A few px of drift is fine: the row's button changes size, and at the page bottom the browser has to scroll up by that much.
  check('logged row stays in place on screen', Math.abs(rowTop() - topBefore) < 25, `${topBefore} -> ${rowTop()}`);
  check('header shows done today', /✓ \d+ done/.test(document.querySelector('[data-key="done-today"]')?.textContent ?? ''), document.querySelector('[data-key="done-today"]')?.textContent);

  // Minutes dropdown, in-class.
  const sel = document.querySelector('.day select.chip.size');
  const sid = sel.getAttribute('data-key').replace('minutes-', '');
  sel.value = '60'; fire(sel, 'change'); await wait(200);
  check('minutes override', window.__store.items[sid]?.minutesOverride === 60);
  const sel2 = document.querySelector(`[data-key="minutes-${sid}"]`);
  sel2.value = 'inclass'; fire(sel2, 'change'); await wait(200);
  check('in class', window.__store.items[sid]?.inClass === true && window.__store.items[sid]?.minutesOverride === null);

  // Item menu: open, outside click closes, move to another day, back, pin.
  const menuOf = (iid) => document.querySelector(`[data-key="menu-${iid}"]`)?.parentElement;
  const move = document.querySelector('.day .item-menu [data-key^="move-"]:not(:disabled)');
  const mid = move?.getAttribute('data-key').split('-')[1];
  const mdate = move?.getAttribute('data-key').split('-').slice(2).join('-');
  menuOf(mid)?.querySelector('summary').click(); await wait(50);
  check('menu opens', menuOf(mid)?.open === true);
  document.querySelector('#header').click(); await wait(50);
  check('outside click closes menu', menuOf(mid)?.open === false);
  menuOf(mid).querySelector('summary').click(); await wait(50);
  document.querySelector(`[data-key="move-${mid}-${mdate}"]`)?.click(); await wait(250);
  check('move to a day', window.__store.items[mid]?.plannedOn === mdate, `${mid} -> ${mdate}`);
  document.querySelector(`[data-key="daytab-${mdate}"]`)?.click(); await wait(150);
  check('moved item on that day', !!document.querySelector(`.day [data-key="done-${mid}"]`) && /moved/.test(document.querySelector(`[data-key="done-${mid}"]`)?.closest('.item')?.textContent ?? ''));
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);
  menuOf(mid).querySelector('summary').click(); await wait(50);
  document.querySelector(`[data-key="unmove-${mid}"]`)?.click(); await wait(250);
  check('let the planner decide', window.__store.items[mid]?.plannedOn === null);
  const pin = document.querySelector('.day .item-menu [data-key^="pin-"]');
  const pid = pin.getAttribute('data-key').replace('pin-', '');
  pin.click(); await wait(200);
  check('pin', window.__store.items[pid]?.pinned === true);

  // Day capacity edit.
  const cap = document.querySelector('button.cap');
  const capDate = cap.getAttribute('data-key').replace('cap-', '');
  cap.click(); await wait(100);
  const capInput = document.querySelector('.cap-input');
  capInput.value = '45'; capInput.blur(); await wait(250);
  const ws = Object.values(window.__store.weekState ?? {}).find((w) => w.capacity?.[capDate] != null);
  check('day capacity override', ws?.capacity?.[capDate] === 45);
  const add = document.querySelector('[data-key="add-day"]');
  if (!add.disabled) { add.click(); await wait(200); check('add a day', Object.values(window.__store.weekState).some((w) => w.extraDays >= 1)); }

  // Next week.
  await go('#next');
  check('next: get-ahead bar above the days, not in the side panel', !!document.querySelector('#days .pullbar') && !document.querySelector('#rail .pullbar'));
  check('next: day tabs', $$('.day-tab').length >= 2);
  const pullLocked = !document.querySelector('.pullbar [data-key="pull-day"]'); // the bar says why instead
  check('next: Pull on rows only when pulling is open', pullLocked ? $$('[data-key^="pull-"]:not([data-key^="pull-day"]):not([data-key^="pull-size"])').length === 0 : $$('[data-key^="pull-"]').length > 0);
  // Exams card (depends on today's date, so only when the fixture has one that week).
  document.querySelector('[data-key="daytab-week"]')?.click(); await wait(150);
  const examBtn = document.querySelector('.day [data-key^="exam-"]');
  const examCount = () => $$('#rail .exams li').length;
  if (examBtn && examCount()) {
    const eid = examBtn.getAttribute('data-key').replace('exam-', '');
    const n = examCount();
    examBtn.click(); await wait(200);
    check('not an exam', window.__store.items[eid]?.notExam === true && examCount() === n - 1, `${n} -> ${examCount()}`);
    document.querySelector(`[data-key="exam-${eid}"]`)?.click(); await wait(200);
    check("it's an exam again", window.__store.items[eid]?.notExam === false && examCount() === n);
  } else {
    check('exams card hidden when none', !document.querySelector('#rail .exams'));
  }

  // Class view: open from the sidebar, filter, set all shown, undo.
  const classLink = document.querySelector('.legend-link');
  const cid = classLink.getAttribute('data-key').replace('class-', '');
  classLink.click(); await wait(250);
  check('class view opens', location.hash === `#class/${cid}` && classLink.textContent.trim() === document.querySelector('#header h1')?.textContent.trim(), document.querySelector('#header h1')?.textContent);
  check('class link active', !!document.querySelector(`[data-key="class-${cid}"].active`));
  const rowsAll = $$('#days .item').length;
  check('class view lists items', rowsAll > 0, `${rowsAll} items`);
  const firstTitle = document.querySelector('#days .item .title')?.textContent ?? '';
  const filter = document.querySelector('[data-key="class-filter"]');
  filter.focus(); filter.value = firstTitle.slice(0, 6); fire(filter, 'input'); await wait(150);
  const rowsShown = $$('#days .item').length;
  check('class filter narrows', rowsShown >= 1 && rowsShown <= rowsAll && document.activeElement?.getAttribute('data-key') === 'class-filter', `${rowsShown} of ${rowsAll}`);
  const shownIds = $$('#days .item input[type=checkbox]').map((b) => b.getAttribute('data-key').replace('done-', ''));
  const prevMinutes = shownIds.map((i) => [window.__store.items[i].minutesOverride, window.__store.items[i].inClass]);
  const setTo = document.querySelector('[data-key="class-set-to"]');
  setTo.value = 'inclass'; fire(setTo, 'change'); await wait(100);
  document.querySelector('[data-key="class-apply"]').click(); await wait(250);
  check('set all shown', shownIds.every((i) => window.__store.items[i].inClass === true), document.querySelector('.toast-msg')?.textContent);
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(250);
  check('set all undo', shownIds.every((i, n) => window.__store.items[i].minutesOverride === prevMinutes[n][0] && window.__store.items[i].inClass === prevMinutes[n][1]));

  // Stats.
  await go('#stats');
  check('stats: cards', !!document.querySelector('.stat-cards'));
  check('stats: tables', $$('.stat-table').length === 2);
  // The grade chart: pointing at it names the nearest graded day under it, at once.
  document.querySelector('[data-key="grades-show"]')?.click(); await wait(250);
  const plot = document.querySelector('[data-key="gplot"]');
  if (plot) {
    const box = plot.getBoundingClientRect();
    const before = plot.parentElement.querySelector('.gread').textContent;
    plot.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: box.left + 2, clientY: box.top + 10 }));
    const during = plot.parentElement.querySelector('.gread').textContent;
    check('grade chart: pointing names the day at once', during !== before && !!plot.querySelector('.gpt.on') && !/mores/.test(during), during);
    plot.dispatchEvent(new PointerEvent('pointerleave'));
    check('grade chart: leaving shows the latest again', plot.parentElement.querySelector('.gread').textContent === before);
  } else check('grade chart present', false);
  document.querySelector('[data-key="grades-toggle"]')?.click(); await wait(250);
  check('grade chart: grades hidden again', window.__store.settings.showGrades === false);
  check('stats: overview first with streaks', $$('.panel.stats h2')[0]?.textContent === 'Overview' && !!document.querySelector('.streak-cards'));
  check('stats: Week and Day streaks with flames', ['stats-weeks', 'stats-days'].every((k) => !!document.querySelector(`[data-key="${k}"] .streak-big .icon`))
    && document.querySelector('[data-key="stats-weeks"] .streak-label')?.textContent === 'Week');
  check('stats: recent weeks and days as dots', $$('[data-key="stats-weeks"] .sdot').length > 0 && $$('[data-key="stats-days"] .sdot').length > 0
    && $$('.streak-cards .sdot').every((d) => /: (counted|missed|in progress|nothing planned)$/.test(d.getAttribute('aria-label'))),
    `${$$('[data-key="stats-weeks"] .sdot').length} weeks, ${$$('[data-key="stats-days"] .sdot').length} days`);
  check('stats: class rows colored', $$('.stat-table')[0]?.querySelector('tbody tr[style*="--course"] .dot') != null);
  check('stats: vs estimate in words', $$('.stat-table .vs').every((v) => /faster|slower|about right/.test(v.textContent)));
  check('stats: 7 weekday columns', $$('ol.wk-cols li').length === 7);
  const order = $$('.panel.stats h2').map((h) => h.textContent);
  check('stats: no suggestions section', !order.includes('Suggested estimate rules'), order.join(' | '));

  // Settings tabs.
  for (const hash of ['#next', '#stats', `#class/${Object.keys(window.__store.courses)[0]}`]) {
    await go(hash);
    check(`${hash.split('/')[0]}: no stray text`, !/\b(null|undefined)\b|\[object /.test(document.body.innerText),
      document.body.innerText.match(/.{0,40}(\b(null|undefined)\b|\[object ).{0,20}/)?.[0]);
  }
  for (const tab of ['week', 'rules', 'classes', 'appearance', 'general', 'data']) {
    await go(`#settings/${tab}`);
    check(`settings/${tab}: no stray text`, !/\b(null|undefined)\b|\[object /.test(document.body.innerText),
      document.body.innerText.match(/.{0,40}(\b(null|undefined)\b|\[object ).{0,20}/)?.[0]);
    check(`settings/${tab}`, $$('.panel.settings').length > 0 && document.querySelector('nav.subtabs .tab.active')?.getAttribute('href') === `#settings/${tab}`);
  }
  await go('#settings/estimates');
  check('old tab link lands on Rules', document.querySelector('nav.subtabs .tab.active')?.getAttribute('href') === '#settings/rules');

  // Week: day cards.
  await go('#settings/week');
  check('week: 7 day cards', $$('.daycard').length === 7);
  check('week: target card highlighted', $$('.daycard.target').length === 1 && !!document.querySelector('[data-key="day-3"].target'));
  const fri = document.querySelector('[data-key="target-5"]');
  fri.checked = true; fire(fri, 'change'); await wait(200);
  check('week: finish by Friday', window.__store.settings.targetDay === 5 && !!document.querySelector('[data-key="day-5"].target'));
  const thuSlider = document.querySelector('[data-key="cap-4"]');
  thuSlider.value = '150'; fire(thuSlider, 'input');
  check('week: slider label updates live', document.querySelector('[data-key="day-4"] .daycard-hours')?.textContent === '2h 30m',
    document.querySelector('[data-key="day-4"] .daycard-hours')?.textContent);
  fire(thuSlider, 'change'); await wait(200);
  check('week: slider saves', window.__store.settings.capacity[4] === 150);
  const sunOff = document.querySelector('[data-key="block-0"]');
  sunOff.checked = true; fire(sunOff, 'change'); await wait(200);
  check('week: day off greys the card', window.__store.settings.blockedWeekdays.includes(0)
    && !!document.querySelector('[data-key="day-0"].off') && document.querySelector('[data-key="cap-0"]').disabled);
  check('week: advanced closed', !document.querySelector('[data-key="adv-week"]').open);
  await go('#settings/appearance');
  // Text size: dragging sizes only the sample (the sizeSlider stays put); letting go applies it.
  const sizeSlider = document.querySelector('[data-key="text-size"]');
  const sizeSliderX = sizeSlider.getBoundingClientRect().left;
  sizeSlider.value = '125'; fire(sizeSlider, 'input'); await wait(100);
  check('text size: dragging leaves the page size alone', getComputedStyle(document.documentElement).fontSize === '16px'
    && sizeSlider.getBoundingClientRect().left === sizeSliderX && document.querySelector('[data-key="text-size-sample"]').style.fontSize === '18.75px',
  getComputedStyle(document.documentElement).fontSize);
  fire(sizeSlider, 'change'); await wait(200);
  check('text size: letting go applies and saves it', window.__store.settings.textScale === 125 && getComputedStyle(document.documentElement).fontSize === '20px');
  document.querySelector('[data-key="text-size-reset"]').click(); await wait(200);
  check('text size: Reset', window.__store.settings.textScale === 100 && getComputedStyle(document.documentElement).fontSize === '16px');
  document.querySelector('[data-key="theme-dark"]').click(); await wait(200);
  check('theme dark', document.documentElement.dataset.theme === 'dark');
  document.querySelector('[data-key="accent-teal"]').click(); await wait(200);
  check('accent teal', document.documentElement.dataset.accent === 'teal');
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const plainBg = css('--bg');
  document.querySelector('[data-key="look-ocean"]').click(); await wait(200);
  check('theme ocean', document.documentElement.dataset.look === 'ocean' && css('--bg') !== plainBg && !document.querySelector('[data-key="accent-teal"]'), css('--bg'));
  document.querySelector('[data-key="look-custom"]').click(); await wait(200);
  const pick = document.querySelector('[data-key="customAccent"]');
  pick.value = '#ffff66'; fire(pick, 'change'); await wait(200);
  // The page is in dark mode here, where pale yellow is readable as is; light mode adjusts it, hence the note.
  check('custom accent saved, contrast note', window.__store.settings.customAccent === '#ffff66' && !!document.querySelector('[data-key="contrast-note"]'));
  document.querySelector('[data-key="look-neon"]').click(); await wait(200);
  check('neon is always dark', document.documentElement.dataset.theme === 'dark' && document.documentElement.dataset.look === 'neon');
  const glow = document.querySelector('[data-key="neonGlow"]');
  glow.value = '#ff00aa'; fire(glow, 'change'); await wait(200);
  check('neon glow color saved and used', window.__store.settings.neonGlow === '#ff00aa'
    && getComputedStyle(document.documentElement).getPropertyValue('--glow').includes('255, 0, 170'), getComputedStyle(document.documentElement).getPropertyValue('--glow'));
  const neonBg = document.querySelector('[data-key="neonBg"]');
  neonBg.value = '#ff0000'; fire(neonBg, 'change'); await wait(200);
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
  check('neon background tinted but still dark', window.__store.settings.neonBg === '#ff0000' && r > g && r < 40 && g < 20 && b < 20, bg);
  document.querySelector('[data-key="look-custom"]').click(); await wait(200);
  const effects = document.querySelector('[data-key="effects"]');
  effects.value = '3'; fire(effects, 'input');
  check('effects label follows slider', effects.closest('.effects').textContent.includes('Lots'));
  fire(effects, 'change'); await wait(200);
  check('effects saved', window.__store.settings.effects === 3);
  const holidays = document.querySelector('[data-key="holidayLooks"]');
  holidays.checked = true; fire(holidays, 'change'); await wait(200);
  check('holiday looks on', window.__store.settings.holidayLooks === true);
  document.querySelector('[data-key="look-plain"]').click(); await wait(200);
  check('back to plain', document.documentElement.dataset.look === 'plain' || document.documentElement.dataset.look !== 'custom');
  await go('#settings/rules');
  const rulesBefore = JSON.stringify(window.__store.settings.estimateRules);
  document.querySelector('[data-key="r0-del"]').click(); await wait(200);
  check('delete rule', window.__store.settings.estimateRules.length === JSON.parse(rulesBefore).length - 1, document.querySelector('.toast-msg')?.textContent);
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(200);
  check('undo rule delete', JSON.stringify(window.__store.settings.estimateRules) === rulesBefore);
  document.querySelector('[data-key="add-rule"]').click(); await wait(150);
  check('add rule shows incomplete row', !!document.querySelector('.rule.incomplete'));
  check('type defaults on All classes', $$('.type-grid .field').length === 5);
  check('suggestions live on Rules', !!document.querySelector('.suggest-box, .suggest-empty'));
  // Log three quizzes in one class at 90m each, so a rule gets suggested, then apply it.
  {
    const items = structuredClone(window.__store.items);
    const quizzes = Object.values(items).filter((i) => i.type === 'quiz' && !i.log);
    const course = quizzes.find((q) => quizzes.filter((x) => x.courseId === q.courseId).length >= 3)?.courseId;
    for (const q of quizzes.filter((x) => x.courseId === course).slice(0, 3)) {
      items[q.id] = { ...q, manualDone: true, log: { minutes: 90, difficulty: 3, finishedOn: '2026-10-20' } };
    }
    await browser.storage.local.set({ items }); await wait(300);
    const pickAll = document.querySelector('[data-key="rules-class"]');
    pickAll.value = ''; fire(pickAll, 'change'); await wait(150);
    const apply = document.querySelector(`.suggest-box [data-key^="apply-${course}-"]`);
    check('suggestion shown on Rules', !!apply, course);
    apply?.click(); await wait(200);
    const label = apply?.textContent;
    const minutes = Number(label?.match(/(\d+)h/)?.[1] ?? 0) * 60 + Number(label?.match(/(\d+)m/)?.[1] ?? 0);
    check('apply adds the class rule', window.__store.settings.estimateRules.some((r) => r.courseId === course && r.minutes === minutes),
      `${label} → ${JSON.stringify(window.__store.settings.estimateRules.filter((r) => r.courseId === course))}`);
  }
  const typeQuiz = document.querySelector('[data-key="type-quiz"]');
  typeQuiz.value = '30'; fire(typeQuiz, 'change'); await wait(200);
  check('type default saves minutes', window.__store.settings.typeDefaults.quiz === 30);
  // Pick a class: its own card, colored, and new rules belong to it but wait for an edit.
  const classPick = document.querySelector('[data-key="rules-class"]');
  const classId = classPick.options[1].value;
  classPick.value = classId; fire(classPick, 'change'); await wait(150);
  check('class rules card', !!document.querySelector('.rule-card[style*="--course"]') && !document.querySelector('.type-grid'));
  const rulesCount = window.__store.settings.estimateRules.length;
  document.querySelector('[data-key="add-rule"]').click(); await wait(150);
  check('new class rule not saved yet', window.__store.settings.estimateRules.length === rulesCount);
  const newRow = $$('.rule-card .rule').at(-1);
  const kw = newRow.querySelector('input[type=text]');
  kw.value = 'lab'; fire(kw, 'change'); await wait(200);
  const saved = window.__store.settings.estimateRules.at(-1);
  check('class rule saved after edit', window.__store.settings.estimateRules.length === rulesCount + 1
    && saved.courseId === classId && saved.keyword === 'lab' && saved.minutes === 30, JSON.stringify(saved));
  const valuePick = $$('.rule-card .rule').at(-1).querySelector('select[data-key$="-value"]');
  valuePick.value = 'custom'; fire(valuePick, 'change'); await wait(200);
  check('custom time shows a minutes box', !!$$('.rule-card .rule').at(-1).querySelector('input[type=number]'));
  await go('#settings/classes');
  const sw = document.querySelector('ul.courses .swatch:not(.on)');
  sw.click(); await wait(200);
  check('class color pick', Object.values(window.__store.settings.courses).some((c) => c.color));

  // Turn the pull gate off, then pull an item and send it back.
  await go('#settings/data');
  check('two clear buttons: this computer, every computer', !!document.querySelector('[data-key="clear"]') && !!document.querySelector('[data-key="clear-everywhere"]'));
  {
    let blob = null;
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = (b) => { blob = b; return realCreate.call(URL, b); };
    // Catch the file instead of letting headless Firefox save it to ~/Downloads.
    const realClick = HTMLAnchorElement.prototype.click;
    let savedAs = null;
    HTMLAnchorElement.prototype.click = function () { if (this.download) savedAs = this.download; else realClick.call(this); };
    document.querySelector('[data-key="export-ics"]').click(); await wait(100);
    URL.createObjectURL = realCreate;
    HTMLAnchorElement.prototype.click = realClick;
    check('calendar file name', /^planner-for-canvas-\d{4}-\d{2}-\d{2}\.ics$/.test(savedAs ?? ''), savedAs);
    const text = blob ? await blob.text() : '';
    check('calendar export', blob?.type === 'text/calendar' && text.startsWith('BEGIN:VCALENDAR') && (text.match(/BEGIN:VEVENT/g) ?? []).length > 3,
      `${(text.match(/BEGIN:VEVENT/g) ?? []).length} events`);
  }
  await go('#settings/general');
  check('fun messages toggle', !!document.querySelector('[data-key="funMessages"]'));
  const syncBox = document.querySelector('[data-key="syncSettings"]');
  check('settings sync on by default', syncBox?.checked === true);
  syncBox.checked = false; fire(syncBox, 'change'); await wait(200);
  check('settings sync switch saves', window.__store.settings.syncSettings === false);
  syncBox.checked = true; fire(document.querySelector('[data-key="syncSettings"]'), 'change'); await wait(200);
  const ntBox = document.querySelector('[data-key="newTabPlanner"]');
  check('new tab switch on by default', ntBox?.checked === true);
  ntBox.checked = false; fire(ntBox, 'change'); await wait(200);
  check('new tab switch saves, and this page stays (it was opened on purpose)', window.__store.settings.newTabPlanner === false && !!document.querySelector('#sidebar'));
  const ntBox2 = document.querySelector('[data-key="newTabPlanner"]'); ntBox2.checked = true; fire(ntBox2, 'change'); await wait(200);
  const report = document.querySelector('[data-key="report"]');
  check('report a problem link', report?.href.startsWith('https://github.com/mgabbitas/canvasplanner/issues/new?')
    && new URL(report.href).searchParams.get('body').includes('Planner for Canvas 1.3.0') && !report.href.includes('+') && report.target === '_blank', report?.href.slice(0, 80));
  document.querySelector('[data-key="replay-tour"]').click();
  check('replay tour from settings', !!(await waitFor('[data-key="tour"]')) && location.hash === ''); // the tour loads on demand
  document.querySelector('[data-key="tour-skip"]')?.click(); await wait(150);
  check('skip tour', !document.querySelector('[data-key="tour"]'));
  await go('#settings/general');
  // Example semester from Settings: your classes are set aside and come back.
  {
    const ownItems = Object.keys(window.__store.items).length;
    const host = window.__store.canvas.host;
    document.querySelector('[data-key="settings-demo"]').click();
    await waitFor('[data-key="demo-note"]');
    check('settings: example semester shows', window.__store.demo === true && $$('.legend li').length === 5 && location.hash === '');
    await waitFor('[data-key="tour"]');
    document.querySelector('[data-key="tour-skip"]')?.click(); await wait(150);
    await go('#settings/general');
    document.querySelector('[data-key="settings-demo-leave"]').click(); await wait(400);
    check('settings: your classes come back', !window.__store.demo && Object.keys(window.__store.items).length === ownItems && window.__store.canvas.host === host,
      `${Object.keys(window.__store.items).length}/${ownItems} items`);
    await go('#settings/general');
  }
  const gate = document.querySelector('[data-key="gatePullOnCompletion"]');
  gate.checked = false; fire(gate, 'change'); await wait(200);
  check('gate off', window.__store.settings.gatePullOnCompletion === false);
  await go('#next');
  const pullBtn = document.querySelector('.day [data-key^="pull-"]:not([disabled])');
  const pulledId = pullBtn?.getAttribute('data-key').replace('pull-', '');
  pullBtn?.click(); await wait(200);
  check('pull single item', window.__store.items[pulledId]?.pulledIn === true, pulledId);
  await go('');
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);
  const back = document.querySelector(`[data-key="back-${pulledId}"]`);
  check('pulled item in this week', !!back);
  back?.click(); await wait(200);
  check('send back', window.__store.items[pulledId]?.pulledIn === false);

  // Dismiss any item: undo from the toast, then dismiss again and restore from the right column.
  const dismiss = document.querySelector('.day [data-key^="dismiss-"]');
  check('dismiss on any item', !!dismiss);
  if (dismiss) {
    const did = dismiss.getAttribute('data-key').replace('dismiss-', '');
    dismiss.click(); await wait(200);
    check('dismiss', window.__store.items[did]?.dismissed === true);
    document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(200);
    check('dismiss undo', window.__store.items[did]?.dismissed === false);
    document.querySelector(`[data-key="dismiss-${did}"]`)?.click(); await wait(200);
    const restore = document.querySelector(`#rail [data-key="restore-${did}"]`);
    check('dismissed panel in rail', !!restore);
    restore?.click(); await wait(200);
    check('restore', window.__store.items[did]?.dismissed === false);
  }

  // Finish all of today's homework: nothing refills today, and the get-ahead button moves one item in.
  const todayTab = document.querySelector('.day-tab:not(.week)');
  todayTab.click(); await wait(150);
  for (let i = 0; i < 150; i++) {
    const b = $$('.day .item:not(.done) input[type=checkbox]:not(:disabled)')
      .find((x) => ![...x.closest('.item').querySelectorAll('.chip')].some((c) => c.textContent === 'in class'));
    if (!b) break;
    b.checked = true; fire(b, 'change'); await wait(80);
  }
  const ahead = document.querySelector('[data-key="ahead"]');
  check('today stays done (no refill)', /0 items|All done/.test(document.querySelector('.day-tab:not(.week)')?.textContent ?? ''), document.querySelector('.day-tab:not(.week)')?.textContent);
  check('get-ahead button', !!ahead, ahead?.textContent);
  check('get-ahead button is one line', ahead && ahead.getBoundingClientRect().height < 40, ahead?.getBoundingClientRect().height);
  if (ahead) {
    const before = Object.values(window.__store.items).filter((it) => it.plannedOn).length;
    ahead.click(); await wait(250);
    check('get-ahead moves one item to today', Object.values(window.__store.items).filter((it) => it.plannedOn).length === before + 1
      && document.querySelectorAll('.day .item input[type=checkbox]:not(:disabled)').length >= 1);
  }
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);

  // Menu button opens and Escape closes the sidebar.
  document.querySelector('[data-key="menu"]').click(); await wait(100);
  check('menu opens', document.getElementById('app').classList.contains('nav-open'));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
  check('escape closes menu', !document.getElementById('app').classList.contains('nav-open'));

  // Sync while offline: plain-language error, nothing changed.
  const before = Object.keys(window.__store.items).length;
  document.querySelector('[data-key="sync"]').click(); await wait(400);
  check('offline sync message', /Couldn't reach Canvas/.test(document.querySelector('.sync-status')?.textContent ?? ''), document.querySelector('.sync-status')?.textContent);
  check('offline sync keeps data', Object.keys(window.__store.items).length === before);

  await go('');
  check('back to this week', $$('.day-tab').length >= 2);
  await checkTasks();
  await checkSchoolChange();
  report.errors = window.__errors;
}

// Switching schools (last: it clears the old school's data): asks first, keeps general settings.
async function checkSchoolChange() {
  await go('#settings/general');
  const input = document.querySelector('[data-key="school-input"]');
  check('school shown in General', input?.value === 'byui.instructure.com', input?.value);
  const realConfirm = window.confirm;
  window.confirm = () => false;
  input.value = 'uofu';
  document.querySelector('[data-key="school-save"]').click(); await wait(200);
  check('school change can be cancelled', window.__store.canvas.host === 'byui.instructure.com');
  window.confirm = () => true;
  document.querySelector('[data-key="school-input"]').value = 'uofu';
  document.querySelector('[data-key="school-save"]').click(); await wait(500);
  window.confirm = realConfirm;
  const s = window.__store;
  check('school changed: old school cleared, other settings kept', s.canvas.host === 'uofu.instructure.com'
    && Object.keys(s.items).length === 0 && Object.keys(s.courses).length === 0 && Object.keys(s.taskSeries ?? {}).length === 0
    && Object.keys(s.settings.courses).length === 0 && s.settings.estimateRules.every((r) => !r.courseId) && s.settings.effects === 3,
    `${Object.keys(s.items).length} items`);
}

// Your own tasks: add a floating one, edit it, add a repeating one, delete with undo.
async function checkTasks() {
  const tasks = () => Object.values(window.__store.items).filter((i) => i.task);
  const form = () => document.querySelector('dialog.task-dialog');
  const set = (key, value) => { const n = form().querySelector(`[data-key="${key}"]`); n.value = value; fire(n, 'change'); };
  document.querySelector('[data-key="add-task"]').click(); await wait(100);
  check('task form opens', !!form()?.open);
  form().querySelector('[data-key="task-save"]').click(); await wait(100);
  check('task needs a name', !!form()?.open && /name/.test(form().querySelector('[role="alert"]').textContent));
  set('task-title', 'Study for the midterm');
  set('task-minutes', '60');
  form().querySelector('textarea').value = 'Chapters 4-6';
  form().querySelector('[data-key="task-save"]').click(); await wait(250);
  const added = tasks().find((t) => t.title === 'Study for the midterm');
  check('task added', !!added && added.minutesOverride === 60 && added.task.floating && added.task.notes === 'Chapters 4-6' && !form());
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);
  const row = document.querySelector(`[data-key="task-${added?.id}"]`)?.closest('.item');
  check('task planned this week with tags and notes', !!row && /task/.test(row.textContent) && /this week/.test(row.textContent) && /Chapters 4-6/.test(row.textContent));
  row?.querySelector('.task-title').click(); await wait(100);
  check('task edit form', form()?.querySelector('h2')?.textContent === 'Edit task' && form().querySelector('[data-key="task-title"]').value === 'Study for the midterm');
  set('task-title', 'Study for midterm 2');
  form().querySelector('[data-key="task-save"]').click(); await wait(250);
  check('task edited', window.__store.items[added.id]?.title === 'Study for midterm 2');

  // Repeating, Mon/Wed/Fri: copies appear, each its own item.
  document.querySelector('[data-key="add-task"]').click(); await wait(100);
  set('task-title', 'Physics review');
  const repeat = form().querySelector('[data-key="task-repeat"]');
  repeat.checked = true; fire(repeat, 'change'); await wait(50);
  check('repeat shows days, hides due date', !form().querySelector('.repeat-rows').hidden && form().querySelector('[data-key="task-due"]').closest('.form-row').hidden);
  form().querySelector('[data-key="task-save"]').click(); await wait(100);
  check('repeat needs a day', /day/.test(form().querySelector('[role="alert"]').textContent));
  for (const d of [1, 3, 5]) form().querySelector(`[data-key="task-day-${d}"]`).checked = true;
  form().querySelector('[data-key="task-save"]').click(); await wait(300);
  const seriesId = Object.keys(window.__store.taskSeries ?? {})[0];
  const copies = tasks().filter((t) => t.task.seriesId === seriesId);
  check('repeating task makes copies', !!seriesId && copies.length >= 2 && copies.every((c) => [1, 3, 5].includes(new Date(c.dueAt).getDay())), `${copies.length} copies`);

  // Delete the one-off from its form, then undo.
  document.querySelector(`[data-key="task-${added.id}"]`)?.click(); await wait(100);
  form().querySelector('[data-key="task-delete"]').click(); await wait(250);
  check('task deleted', !window.__store.items[added.id]);
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(250);
  check('task delete undo', !!window.__store.items[added.id]);

  // Split the task (1h) into 3 parts: three rows on different days, checked off one at a time.
  document.querySelector('[data-key="daytab-week"]').click(); await wait(150);
  document.querySelector(`[data-key="menu-${added.id}"]`)?.click(); await wait(50);
  document.querySelector(`[data-key="split-${added.id}"]`)?.click(); await wait(100);
  const picker = () => document.querySelector('dialog.split-dialog');
  check('split picker opens', !!picker());
  const dayBoxes = $$('dialog.split-dialog input[type=checkbox]');
  check('picker shows free time', $$('dialog.split-dialog .dt-load').some((n) => /free|full|day off/.test(n.textContent)));
  for (const b of dayBoxes) if (b.checked) { b.checked = false; fire(b, 'change'); }
  picker().querySelector('[data-key="split-save"]').click(); await wait(50);
  check('picker needs 2 days', !!picker() && /2 days/.test(picker().querySelector('[role="alert"]').textContent));
  const open = dayBoxes.filter((b) => !b.disabled).slice(0, 3);
  for (const b of open) { b.checked = true; fire(b, 'change'); }
  check('picker summary', /3 parts · 20m each/.test(picker().querySelector('[data-key="split-summary"]').textContent), picker().querySelector('[data-key="split-summary"]').textContent);
  picker().querySelector('[data-key="split-save"]').click(); await wait(250);
  const chosenDays = open.map((b) => b.value);
  check('split saved', window.__store.items[added.id]?.splitParts === 3 && JSON.stringify(window.__store.items[added.id]?.splitDays) === JSON.stringify(chosenDays),
    JSON.stringify(window.__store.items[added.id]?.splitDays));
  const partRows = $$(`[data-key^="done-${added.id}#"]`);
  const partDays = partRows.map((b) => b.closest('.day')?.getAttribute('data-date') ?? b.closest('section')?.textContent.slice(0, 12));
  check('three part rows', partRows.length === 3 && /part 1 of 3/.test(partRows[0].closest('.item').textContent), `${partRows.length} rows`);
  partRows[0].checked = true; fire(partRows[0], 'change'); await wait(250);
  check('part checked off', window.__store.items[added.id]?.partsDone?.length === 1 && !window.__store.items[added.id]?.manualDone);
  check('two parts left', $$(`[data-key^="done-${added.id}#"]`).length === 2, partDays.join(' | '));
  document.querySelector('[data-key="toast-Undo"]')?.click(); await wait(250);
  check('part undo', !window.__store.items[added.id]?.partsDone && window.__store.items[added.id]?.splitDays?.length === 3);

  // A part moves like any item: its menu -> another day.
  const partMenu = document.querySelector(`[data-key="menu-${added.id}#3"]`);
  partMenu?.click(); await wait(50);
  const partMove = partMenu?.closest('details').querySelector('[data-key^="move-"]:not(:disabled)');
  const toDay = partMove?.getAttribute('data-key').slice(-10);
  partMove?.click(); await wait(250);
  check('part moved', !!toDay && window.__store.items[added.id]?.splitDays?.includes(toDay), `${toDay} ${JSON.stringify(window.__store.items[added.id]?.splitDays)}`);

  // More time today: +30m raises today's hours for today only.
  await go('');
  const todayCap = () => Object.values(window.__store.weekState ?? {}).flatMap((w) => Object.entries(w.capacity ?? {}))
    .find(([d]) => d === new Date().toLocaleDateString('en-CA'))?.[1];
  const capBefore = todayCap();
  const shownBefore = document.querySelector('.day .cap')?.textContent;
  document.querySelector('[data-key="more-time-30"]')?.click(); await wait(250);
  check('more time today: +30m', todayCap() != null && (capBefore == null || todayCap() === capBefore + 30) && document.querySelector('.day .cap')?.textContent !== shownBefore,
    `${capBefore} -> ${todayCap()}, ${shownBefore} -> ${document.querySelector('.day .cap')?.textContent}`);
  check('no "reset" link next to +30m on today', !document.querySelector('.day [data-key^="cap-reset-"]'));
  // Undo by clicking the hours and typing them back.
  document.querySelector('.day .cap')?.click(); await wait(100);
  const capIn = document.querySelector('.day .cap-input');
  capIn.value = String(todayCap() - 30); capIn.blur(); await wait(250);
  check('more time today: back by editing the hours', document.querySelector('.day .cap')?.textContent === shownBefore,
    `${document.querySelector('.day .cap')?.textContent} vs ${shownBefore}`);

  // Grades: chip on items worth 5%+, class grades hidden until you ask.
  await go('');
  document.querySelector('[data-key="daytab-week"]')?.click(); await wait(150);
  const gradeChips = $$('.chip.grade');
  check('grade chips on big items', gradeChips.length > 0 && gradeChips.every((c) => /^\d+(\.\d)?% of grade$/.test(c.textContent)), gradeChips.slice(0, 3).map((c) => c.textContent).join(', '));
  check('grades hidden by default', !document.querySelector('[data-key^="grade-"]'));
  document.querySelector('[data-key="grades-toggle"]')?.click(); await wait(250);
  check('show grades', window.__store.settings.showGrades === true && $$('[data-key^="grade-"]').length >= 5 && $$('[data-key^="grade-"]').every((g) => /^\d+(\.\d)?%$/.test(g.textContent)));
  document.querySelector('[data-key="grades-toggle"]')?.click(); await wait(250);
  check('hide grades again', !document.querySelector('[data-key^="grade-"]'));

  // Exam card: pick the day you'll take it, then add study time the day before.
  await go('');
  const dayBtns = $$('.exams [data-key^="exam-day-"]');
  // Its row has a "pick a day" chip (shown on narrow screens) that jumps to the card.
  const pickChip = document.querySelector('[data-key^="pick-day-"]');
  pickChip?.click(); await wait(100);
  check('pick a day chip jumps to the exam card', !!pickChip && /^exam-day-/.test(document.activeElement?.getAttribute('data-key') ?? ''),
    document.activeElement?.getAttribute('data-key'));
  check('exam asks which day', dayBtns.length >= 2, `${dayBtns.length} day buttons`);
  check('study question shows before a day is picked', !!document.querySelector('.exams [data-key^="study-add-"]'));
  check("planner's pick is marked on its day", $$('.exams .exam-day.suggested').length === 1 && !$$('.exams .exam-day.picked').length);
  const [, examId, ...rest] = dayBtns[1].getAttribute('data-key').replace('exam-day-', 'x-').split('-');
  const examDay = rest.join('-');
  dayBtns[1].click(); await wait(250);
  check('exam day saved', window.__store.items[examId]?.plannedOn === examDay, `${examId} ${window.__store.items[examId]?.plannedOn} vs ${examDay}`);
  check('exam day shows picked', document.querySelector(`[data-key="exam-day-${examId}-${examDay}"]`)?.getAttribute('aria-pressed') === 'true');
  document.querySelector(`[data-key="study-add-${examId}"]`)?.click(); await wait(100);
  document.querySelector(`[data-key="study-min-${examId}-60"]`)?.click(); await wait(300);
  const study = window.__store.items[`tx${examId}`];
  const studyDay = study?.dueAt ? new Date(study.dueAt).toLocaleDateString('en-CA') : null;
  const before = new Date(`${examDay}T12:00`); before.setDate(before.getDate() - 1);
  const today = new Date().toLocaleDateString('en-CA');
  const expected = [before.toLocaleDateString('en-CA'), today].sort()[1];
  check('study task added the day before', study?.minutesOverride === 60 && study?.pinned && studyDay === expected && window.__store.items[examId]?.studyChoice === 'yes',
    `${studyDay} vs ${expected}`);
  check('study shows on its day', !!document.querySelector(`[data-key="done-tx${examId}"]`));
  check('exam card shows the study plan', /Study: 1h/.test(document.querySelector('.exams').textContent));
  document.querySelector(`[data-key="study-remove-${examId}"]`)?.click(); await wait(250);
  check('study removed', !window.__store.items[`tx${examId}`] && !!document.querySelector(`[data-key="study-add-${examId}"]`));
  // Adding study without picking a day keeps the planner's pick as the exam day.
  dayBtns.length && document.querySelector(`[data-key="exam-day-${examId}-${examDay}"]`)?.click(); await wait(250); // unpick
  const suggested = document.querySelector('.exams .exam-day.suggested')?.getAttribute('data-key').slice(-10);
  document.querySelector(`[data-key="study-add-${examId}"]`)?.click(); await wait(100);
  document.querySelector(`[data-key="study-min-${examId}-30"]`)?.click(); await wait(300);
  check('study without a pick fixes the planner\'s day', !!suggested && window.__store.items[examId]?.plannedOn === suggested && !!window.__store.items[`tx${examId}`],
    `${suggested} ${window.__store.items[examId]?.plannedOn}`);
  document.querySelector(`[data-key="study-remove-${examId}"]`)?.click(); await wait(250);
  document.querySelector(`[data-key="study-no-${examId}"]`)?.click(); await wait(250);
  check('no thanks is remembered', window.__store.items[examId]?.studyChoice === 'no' && !document.querySelector(`[data-key="study-add-${examId}"]`));
}

run().catch((e) => report.errors.push(`harness: ${e.stack}`)).finally(() => {
  report.errors = [...new Set([...report.errors, ...window.__errors])];
  window.__realFetch('/report', { method: 'POST', body: JSON.stringify(report) });
});
