// Toolbar popup: today's remaining homework with checkboxes, and a link to the planner.
// Checked items stay listed (and can be unchecked) until the popup closes.
import '../browser.js';
import { loadState, save } from '../storage/store.js';
import { todaySummary } from '../planner/today.js';
import { checkOffPatch } from '../planner/plan.js';
import { isLateNight } from '../planner/ahead.js';
import { syncSeries } from '../planner/tasks.js';
import { toLocalDate } from '../planner/dates.js';
import { applyTheme, courseColor } from '../ui/theme.js';
import { el, dayLabel, minutesLabel } from '../ui/dom.js';

let state = null;
let shown = []; // entries listed when the popup opened
const checked = new Set();

const courseName = (id) => state.settings.courses[id]?.displayName || state.courses[id]?.name || `Class ${id}`;
const time = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** "due today 9:00 AM", "due Fri 11:59 PM", or "overdue (Tue)". */
function dueText(e, today) {
  const day = toLocalDate(e.item.dueAt);
  const weekday = dayLabel(day, { weekday: 'short' });
  if (e.overdue) return `overdue (${weekday})`;
  return `due ${day === today ? 'today' : weekday} ${time(e.item.dueAt)}`;
}
const summary = () => todaySummary({ items: state.items, settings: state.settings, weekState: state.weekState, now: Date.now(), courses: state.courses });

const before = new Map(); // entry id -> the item as it was before you checked it here (unsplit items)

/** Same change the planner page makes when you check an item (or a part) off; unchecking puts it back. */
async function setDone(entry, done) {
  state = await loadState(); // the planner may have changed things since we opened
  const id = entry.item.id;
  const item = state.items[id];
  if (!item) return;
  if (done) before.set(entry.id, item);
  const now = Date.now();
  const next = done ? { ...item, ...checkOffPatch(item, toLocalDate(now), toLocalDate(now), now) }
    : item.splitParts ? {
      ...item, manualDone: false, doneOn: null, partsDone: item.partsDone?.slice(0, -1).length ? item.partsDone.slice(0, -1) : null,
      splitDays: before.has(entry.id) ? before.get(entry.id).splitDays : item.splitDays,
    }
      : { ...item, ...pickUser(before.get(entry.id)) };
  const items = { ...state.items, [id]: next };
  state.items = items;
  await save({ items });
  if (done) checked.add(entry.id);
  else checked.delete(entry.id);
  render();
}
const pickUser = (old) => ({
  manualDone: old.manualDone, doneOn: old.doneOn, partsDone: old.partsDone, splitDays: old.splitDays,
  openedAt: old.openedAt, measuredMinutes: old.measuredMinutes,
});

/**
 * Open an assignment and remember when (to measure the time it takes). Saved before the
 * tab opens: the popup closes as soon as it loses focus, which could cut a save short.
 */
async function openItem(ev, id, url) {
  ev.preventDefault();
  state = await loadState();
  const item = state.items[id];
  if (item && !item.manualDone) {
    state.items = { ...state.items, [id]: { ...item, openedAt: new Date().toISOString() } };
    await save({ items: state.items });
  }
  await browser.tabs.create({ url });
  window.close();
}

function openPlanner() {
  browser.tabs.create({ url: browser.runtime.getURL('src/ui/planner.html?open=1') });
  window.close();
}

// A few overdue items are listed under today's; a long Catch up list is one line that
// opens the planner, so late work never buries today's (decided 2026-12-06).
const MAX_CATCH_UP_LISTED = 3;

function row(e, date) {
  const isChecked = checked.has(e.id);
  return el('li', { className: `popup-item${isChecked ? ' done' : ''}`, style: `--course:${courseColor(e.item.courseId, state.settings, state.courses)}` },
    el('input', {
      type: 'checkbox', checked: isChecked, 'aria-label': `Done: ${e.item.title}`, 'data-key': `done-${e.id}`,
      onchange: (ev) => setDone(e, ev.target.checked),
    }),
    el('div', { className: 'popup-text' },
      e.item.url
        ? el('a', { href: e.item.url, target: '_blank', rel: 'noopener noreferrer', className: 'popup-title', onclick: (ev) => openItem(ev, e.item.id, e.item.url) }, e.item.title)
        : el('span', { className: 'popup-title' }, e.item.title),
      e.part ? el('span', { className: 'popup-sub' }, `Part ${e.part.n} of ${e.part.of}`) : null,
      el('span', { className: 'popup-sub' },
        courseName(e.item.courseId),
        e.item.dueAt ? ` · ${dueText(e, date)}` : '',
        ` · ${minutesLabel(e.minutes)}`)),
  );
}

function render() {
  const { doneCount, date } = summary();
  const todays = shown.filter((e) => !e.overdue);
  const late = shown.filter((e) => e.overdue);
  const left = todays.filter((e) => !checked.has(e.id) && !e.optional).length;
  const lateLeft = late.filter((e) => !checked.has(e.id)).length;
  const synced = Boolean(state.meta.lastSyncAt);
  const listLate = late.length <= MAX_CATCH_UP_LISTED;

  const list = shown.length
    ? [
      todays.length ? el('ul', { className: 'popup-items' }, todays.map((e) => row(e, date))) : el('p', { className: 'popup-empty' }, 'Nothing left for today.'),
      late.length && listLate
        ? [el('h2', { className: 'popup-sub-head' }, 'Catch up'), el('ul', { className: 'popup-items' }, late.map((e) => row(e, date)))]
        : null,
      late.length && !listLate
        ? el('button', { className: 'link popup-catchup', onclick: openPlanner, 'data-key': 'popup-catchup' }, `${lateLeft} overdue to catch up →`)
        : null,
    ].flat()
    : [el('p', { className: 'popup-empty' }, synced
      ? 'Nothing left for today.'
      : 'Open the planner and sync to see today\'s work.')];

  // replaceChildren() would print a null as the text "null", so drop the empty slots.
  document.getElementById('popup').replaceChildren(...[
    el('header', { className: 'popup-head' },
      el('h1', {}, 'Today'),
      el('span', { className: 'muted' }, dayLabel(date, { weekday: 'short', month: 'short', day: 'numeric' }))),
    state.settings.funMessages && isLateNight(new Date().getHours())
      ? el('p', { className: 'popup-late', 'data-key': 'popup-late' }, "It's past midnight. Today's due work is as late as it'll get. Go to bed.")
      : null,
    el('p', { className: 'popup-count', 'data-key': 'popup-count' },
      [shown.length ? `${left} left today` : null, lateLeft ? `${lateLeft} to catch up` : null, doneCount ? `${doneCount} done today` : null]
        .filter(Boolean).join(' · ')),
    ...list,
    el('button', { className: 'primary popup-open', onclick: openPlanner, 'data-key': 'open-planner' }, 'Open planner'),
  ].filter(Boolean));
}

state = await loadState();
// Today's copies of repeating tasks, in case the planner hasn't been opened yet today.
const withRepeats = syncSeries(state.items, state.taskSeries, toLocalDate(Date.now()), state.settings);
if (withRepeats !== state.items) {
  state.items = withRepeats;
  await save({ items: withRepeats });
}
applyTheme(state.settings);
shown = summary().remaining;
render();
