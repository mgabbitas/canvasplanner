// Shared page state and the actions that change it. Every view module imports `app`
// and these helpers; planner.js sets app.render.
import { planningWeek, toLocalDate } from '../planner/dates.js';
import { loadState, save, endDemo, startDemo } from '../storage/store.js';
import { pruneWeekState, pruneDayLog } from '../storage/schema.js';
import { plannedToday, dayStreak, weekStreak } from '../planner/streaks.js';
import { runSync, schoolOrigins } from '../sync/run.js';
import { changeSchool } from '../storage/merge.js';
import { dueLabel } from './dom.js';

/** Help text names the browser's own menus. Anything Chromium-based gets Chrome's. */
export const IS_FIREFOX = navigator.userAgent.includes('Firefox');
export const BROWSER = IS_FIREFOX ? 'Firefox' : 'Chrome';

export const app = {
  state: null, // validated stored state (settings, items, meta, weekState, courses)
  syncing: false,
  syncProgress: null, // { done, total } classes while syncing
  drawProgress: () => document.createElement('span'), // set by shell.js
  syncMessage: null,
  editingDay: null, // date whose capacity is being edited
  pullAmount: 60, // minutes picked in the "pull about …" control
  thisWeekPlan: null, // latest plan for this week (pull gate, pull candidates)
  shownPlan: null, // the plan on screen (this week or next)
  selectedDay: null, // day tab shown ('week', a date, or null = first day)
  pendingDay: null, // a day opened from the Semester grid, shown after the page switches
  navOpen: false, // sidebar open on narrow screens
  classFilter: { keyword: '', type: '', setTo: '' }, // class view filters
  search: { open: false, q: '', finished: false, descriptions: false }, // header search (search.js)
  panelOpen: {}, // panels you opened or closed this visit, by title (kept across redraws)
  studyOpen: null, // exam id whose "how long to study?" choices are showing
  render: () => {}, // set by planner.js
};

export function view() {
  const h = location.hash;
  if (h === '#settings' || h.startsWith('#settings/')) return 'settings';
  if (classId()) return 'class';
  return ({ '#next': 'next', '#stats': 'stats', '#catchup': 'catchup' })[h] ?? 'this';
}
export const settingsTab = () => location.hash.split('/')[1] ?? '';
/** Course id of the class view (#class/<id>), if it's a class we know. */
export function classId() {
  const m = /^#class\/(\d{1,20})$/.exec(location.hash);
  return m && app.state?.courses[m[1]] ? m[1] : null;
}

// --- formatting ----------------------------------------------------------------

export function timeAgo(iso) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} h ago` : dueLabel(iso);
}

export const courseName = (courseId) =>
  app.state.settings.courses[courseId]?.displayName || app.state.courses[courseId]?.name || `Course ${courseId}`;

export const SOURCE_LABEL = {
  manual: 'minutes you picked', rule: 'one of your estimate rules', stated: 'instructor-stated time',
  type: 'assignment type default', default: 'default estimate',
};

export const sumMinutes = (entries) => entries.reduce((s, e) => s + e.minutes, 0);
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// --- state changes ---------------------------------------------------------------

export async function saveState(partial) {
  Object.assign(app.state, partial);
  await save(partial);
  app.render();
}

export function updateItems(ids, patch) {
  const items = { ...app.state.items };
  for (const id of ids) items[id] = { ...items[id], ...patch };
  return saveState({ items });
}
export const updateItem = (id, patch) => updateItems([id], patch);

/** Change one week's app.state (extraDays, per-date capacity) and prune old weeks. */
export function updateWeek(weekStart, change) {
  const current = app.state.weekState[weekStart] ?? { extraDays: 0, capacity: {} };
  const next = { ...app.state.weekState, [weekStart]: change({ ...current, capacity: { ...current.capacity } }) };
  return saveState({ weekState: pruneWeekState(next, toLocalDate(Date.now())) });
}

export const changeExtraDays = (weekStart, delta) =>
  updateWeek(weekStart, (w) => ({ ...w, extraDays: Math.max(0, w.extraDays + delta) }));

export function setDayCapacity(date, minutes) {
  app.editingDay = null;
  return updateWeek(planningWeek(date, app.state.settings).start, (w) => {
    if (minutes == null) delete w.capacity[date];
    else w.capacity[date] = Math.min(1440, Math.max(0, minutes));
    return w;
  });
}

/**
 * Remember what's still planned for today (for the days-on-plan streak). Saves only
 * when it changed, without a re-render, so drawing the page can call it.
 */
export function recordDay(p) {
  const left = plannedToday(p);
  const known = app.state.dayLog[p.today]?.left;
  if (known && known.join() === left.join()) return;
  app.state.dayLog = pruneDayLog({ ...app.state.dayLog, [p.today]: { left } }, p.today);
  save({ dayLog: app.state.dayLog }).catch(() => {});
}

export const streaks = (now = Date.now()) => {
  const { items, settings, weekState, dayLog } = app.state;
  return { days: dayStreak({ items, settings, dayLog, now }), weeks: weekStreak({ items, settings, weekState, now }) };
};

export async function sync() {
  if (app.syncing) {
    app.syncAgain = true; // e.g. the school changed mid-sync: run once more when this one ends
    return;
  }
  app.syncing = true;
  app.syncMessage = null;
  app.syncProgress = null;
  app.render();
  // Redraw only the progress line, not the page (a full redraw would reset what you're
  // typing in Settings and close open menus).
  const onProgress = (done, total) => {
    app.syncProgress = { done, total };
    for (const node of document.querySelectorAll('[data-key="sync-progress"]')) node.replaceWith(app.drawProgress());
  };
  const result = await runSync({ onProgress }).catch((e) => ({ ok: false, error: `Sync failed: ${e.message}` }));
  app.syncing = false;
  app.syncProgress = null;
  app.syncMessage = result.ok ? null : result.error;
  app.state = await loadState();
  app.render();
  if (app.syncAgain || result.stale) {
    app.syncAgain = false;
    await sync();
  }
}

/** Save your school's Canvas host, then sync. Changing schools clears what belonged to the old one (see changeSchool). */
export async function setSchool(host) {
  if (await endDemo()) app.state = await loadState(); // the example semester goes first
  const changed = app.state.canvas.host && app.state.canvas.host !== host;
  await saveState(changed ? changeSchool(app.state, host) : { canvas: { host } });
  await sync();
}

/** "See an example semester": made-up classes until you connect your own Canvas. */
export async function tryDemo() {
  await startDemo();
  app.state = await loadState();
  app.replayTour = true; // the tour, on the example's classes
  location.hash = '';
  app.render();
}

/** Leave the example semester: your own classes come back (or the welcome card). */
export async function leaveDemo() {
  await endDemo();
  app.state = await loadState();
  app.render();
}

/** Ask the browser for access to Canvas (must run straight from a click), then sync. */
export async function allowCanvasAccess() {
  if (await browser.permissions.request(schoolOrigins(app.state.canvas.host)).catch(() => false)) await sync();
}

export const homework = (entries) => entries.filter((e) => !e.inClass);
/** Before the first sync: only the welcome card means anything yet. */
export const firstRun = () => !app.state.meta.lastSyncAt && !Object.keys(app.state.items).length;

/** Homework you have to do: not in-class, not optional extra credit. */
export const required = (entries) => entries.filter((e) => !e.inClass && !e.optional);
export const itemCount = (entries) => {
  const n = homework(entries).length;
  return `${n} item${n === 1 ? '' : 's'}`;
};
