// Item rows and what you can do to an item: check off (with undo), log time,
// change minutes, the ⋮ menu (move to a day, pin, dismiss), pull, send back, restore.
import { canPullItem, doneDay, looksLikeExam, isExam, checkOffPatch, withoutDay } from '../planner/plan.js';
import { takeDays } from './exams.js';
import { estimate, measuredMinutes } from '../planner/estimate.js';
import { shareLabel, BIG_SHARE } from '../planner/grades.js';
import { daysEarly } from '../planner/ahead.js';
import { toLocalDate, addDays, dateRange, minDate } from '../planner/dates.js';
import { validateLog } from '../storage/schema.js';
import { el, select, dayLabel, dueLabel, minutesLabel } from './dom.js';
import { showToast, logForm, celebrate } from './toast.js';
import { courseColor } from './theme.js';
import { app, courseName, SOURCE_LABEL, updateItem, plural } from './app.js';
import { openTaskForm } from './taskform.js';
import { openSplitPicker } from './splitpicker.js';
import { maybeInviteReview } from './review.js';

// --- done, undo, and time logging -------------------------------------------------

/** The day an item was finished: logged day, else the day it was checked off or submitted, else today. */
export function finishDay(item) {
  return item.log?.finishedOn ?? doneDay(item) ?? toLocalDate(Date.now());
}

/** You opened an assignment from the planner: remember when, to measure the time it takes. */
export function noteOpened(id) {
  if (app.state.items[id] && !app.state.items[id].manualDone) updateItem(id, { openedAt: new Date().toISOString() });
}

export function openLog(item, toast = null) {
  const t = toast ?? showToast({ message: '' });
  const estimateMinutes = estimate(item, app.state.settings).minutes;
  // Not logged yet: the time measured from opening it, else the estimate. Submitted in
  // Canvas instead of checked off here? Measure to when Canvas got it.
  const measured = item.log ? null : item.measuredMinutes
    ?? (item.canvasDone && item.submittedAt ? measuredMinutes(item.openedAt, Date.parse(item.submittedAt)) : null);
  t.setContent(logForm({
    title: item.title,
    minutes: item.log?.minutes ?? measured ?? (estimateMinutes || null),
    note: measured ? 'Measured from when you opened it. Change it if that\'s off.' : null,
    difficulty: item.log?.difficulty ?? null,
    onSave: ({ minutes, difficulty }) => {
      const log = validateLog({ minutes, difficulty, finishedOn: finishDay(item) });
      t.close();
      updateItem(item.id, { log });
      if (log) showToast({ message: `Logged ${log.minutes ? minutesLabel(log.minutes) : 'difficulty'} for "${item.title}".`, duration: 4000 });
    },
    onCancel: () => t.close(),
  }));
}

/** Check an item (or the next part of a split item) off, with a toast offering Undo and Log time. */
export function markDone(item, partDay, { whole = false } = {}) {
  const before = {
    manualDone: item.manualDone, log: item.log, doneOn: item.doneOn, partsDone: item.partsDone, splitDays: item.splitDays,
    openedAt: item.openedAt, measuredMinutes: item.measuredMinutes,
  };
  const now = Date.now();
  const today = toLocalDate(now);
  const patch = checkOffPatch(item, today, partDay ?? today, now, { whole });
  updateItem(item.id, patch);
  const finished = Boolean(patch.manualDone);
  const t = showToast({
    message: finished ? `Done: ${item.title}` : `Done: part ${patch.partsDone.length} of ${item.splitParts} of ${item.title}`,
    actions: [
      { label: 'Undo', onclick: () => { t.close(); updateItem(item.id, before); } },
      ...(item.inClass || !finished ? [] : [{ label: 'Log time', onclick: () => openLog(app.state.items[item.id], t) }]),
    ],
  });
  const early = finished && !item.inClass ? daysEarly(item, patch.doneOn) : 0;
  if (early && app.state.settings.funMessages) celebrate(`${plural(early, 'day')} early!`);
  if (finished) maybeInviteReview();
}

/** Uncheck a finished item; a split item gets its last part back. */
const uncheck = (item) => updateItem(item.id, {
  manualDone: false, doneOn: null,
  ...(item.splitParts ? { partsDone: item.partsDone?.slice(0, -1).length ? item.partsDone.slice(0, -1) : null } : {}),
});

/** "Split across days…" (opens the day picker). */
function splitMenu(entry, kind) {
  const { item } = entry;
  const total = estimate(item, app.state.settings).minutes;
  // Upcoming work worth splitting, not started on yet (finished parts keep their split).
  if (entry.inClass || entry.overdue || total < 10 || item.partsDone?.length) return [];
  return [
    el('button', {
      role: 'menuitem', 'data-key': `split-${item.id}`, onclick: () => openSplitPicker(entry, kind),
    }, item.splitParts ? 'Change split days…' : 'Split across days…'),
    el('hr'),
  ];
}

/** The days a split item's remaining parts are planned on now (this week's plan). */
function currentPartDays(itemId) {
  return (app.thisWeekPlan?.days ?? []).flatMap((d) => d.items
    .filter((e) => e.part && e.item.id === itemId && !e.overdue).map(() => d.date));
}

/**
 * Move one part of a split item to a day. Its other parts stay where they are now, so
 * nothing jumps around; null hands this part back to the planner.
 */
export function movePart(entry, day) {
  const { item } = entry;
  const days = entry.movedTo ? item.splitDays ?? [] : currentPartDays(item.id);
  const rest = withoutDay(days, entry.date) ?? [];
  const splitDays = (day ? [...rest, day] : rest).sort();
  return updateItem(item.id, { splitDays: splitDays.length ? splitDays : null });
}

// --- item rows ---------------------------------------------------------------------

// Minutes you can pick for an item: 5, 10, then every 15 min up to 4 h, then 5, 6, 8 h.
export const MINUTE_CHOICES = [5, 10, ...Array.from({ length: 16 }, (_, i) => (i + 1) * 15), 300, 360, 480];

function minutesControl(entry) {
  const { item } = entry;
  const auto = estimate({ ...item, minutesOverride: null, inClass: false }, app.state.settings);
  const autoLabel = auto.inClass ? 'In class (auto)' : `${minutesLabel(auto.minutes)} auto`;
  const choices = [...new Set([...MINUTE_CHOICES, item.minutesOverride].filter(Boolean))].sort((a, b) => a - b);
  const value = item.minutesOverride ? String(item.minutesOverride) : item.inClass ? 'inclass' : '';
  return select(
    [['', autoLabel], ['inclass', 'In class (0m)'], ...choices.map((m) => [String(m), minutesLabel(m)])],
    value,
    {
      className: `chip size${value ? ' set' : ''}`,
      title: `Estimate from ${SOURCE_LABEL[entry.source]}. Pick minutes, or "In class" for an activity done in class.`,
      'aria-label': `Minutes for "${item.title}"`,
      'data-key': `minutes-${item.id}`,
      onchange: (e) => {
        const v = e.target.value;
        if (v === 'inclass') return updateItem(item.id, { inClass: true, minutesOverride: null });
        return updateItem(item.id, { inClass: false, minutesOverride: v ? Number(v) : null });
      },
    },
  );
}

/** Hide an item from the plan, with Undo. Restore it from the Dismissed panel. */
export function dismiss(item) {
  updateItem(item.id, { dismissed: true });
  const t = showToast({
    message: `Dismissed: ${item.title}`,
    actions: [{ label: 'Undo', onclick: () => { t.close(); updateItem(item.id, { dismissed: false }); } }],
  });
}

const shortDay = (date) => dayLabel(date, { weekday: 'short', month: 'short', day: 'numeric' });

/** "Today", "Tomorrow", or a short date. */
export function relativeDay(date) {
  const today = toLocalDate(Date.now());
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return shortDay(date);
}

/** Days this item can be moved to: from when it opens to its last work day, within this week. */
function moveDays(entry) {
  const week = app.thisWeekPlan?.week;
  if (!week || !entry.lastDay || entry.overdue || entry.inClass) return [];
  return dateRange(entry.firstDay, minDate(entry.lastDay, week.end));
}

/** The ⋮ menu: move to a day, pin to the due day, dismiss. */
function itemMenu(entry, kind) {
  const { item } = entry;
  const choose = (patch) => updateItem(item.id, patch);
  const entries = [];
  if (item.task) {
    entries.push(el('button', { role: 'menuitem', 'data-key': `edit-${item.id}`, onclick: () => editTask(item) },
      item.task.seriesId ? 'Edit repeating task' : 'Edit task'));
    entries.push(el('hr'));
  }
  const days = kind === 'plan' ? moveDays(entry) : [];
  if (days.length) {
    entries.push(el('div', { className: 'menu-label' }, 'Move to'));
    for (const d of days) {
      const here = d === entry.date;
      entries.push(el('button', {
        role: 'menuitem', disabled: here, 'data-key': `move-${entry.id}-${d}`,
        onclick: () => (entry.part ? movePart(entry, d) : choose({ plannedOn: d, pinned: false })),
      }, relativeDay(d), here ? el('span', { className: 'muted' }, ' · planned') : null));
    }
    if (entry.movedTo) {
      entries.push(el('button', {
        role: 'menuitem', 'data-key': `unmove-${entry.id}`, onclick: () => (entry.part ? movePart(entry, null) : choose({ plannedOn: null })),
      }, 'Let the planner decide'));
    }
    entries.push(el('hr'));
  }
  if (kind === 'plan' && entry.doToday) {
    entries.push(el('button', {
      role: 'menuitem', 'data-key': `catchup-back-${item.id}`, onclick: () => choose({ plannedOn: null }),
    }, 'Back to Catch up'), el('hr'));
  }
  if (kind === 'plan' || kind === 'next') entries.push(...splitMenu(entry, kind));
  if (editable(kind) && entry.lastDay && !entry.overdue && !entry.inClass && !entry.part) {
    entries.push(el('button', {
      role: 'menuitem', 'data-key': `pin-${item.id}`,
      onclick: () => choose(item.pinned ? { pinned: false } : { pinned: true, plannedOn: null }),
    }, item.pinned ? 'Unpin' : 'Pin to due day'));
  }
  if (looksLikeExam(item)) {
    entries.push(el('button', {
      role: 'menuitem', 'data-key': `exam-${item.id}`,
      title: item.notExam ? 'List it under Exams again' : 'Stop listing it under Exams',
      onclick: () => choose({ notExam: !item.notExam }),
    }, item.notExam ? "It's an exam" : 'Not an exam'));
  }
  entries.push(el('button', {
    role: 'menuitem', 'data-key': `dismiss-${item.id}`, title: 'Hide it from the plan. Restore it from Dismissed.',
    onclick: () => dismiss(item),
  }, 'Dismiss'));
  return el('details', { className: 'item-menu' },
    el('summary', { 'aria-label': `More actions for "${item.title}"`, title: 'More actions', 'data-key': `menu-${entry.id}` }, '⋮'),
    el('div', { className: 'menu', role: 'menu' }, entries),
  );
}

const editTask = (item) => openTaskForm(item.task.seriesId ? { seriesId: item.task.seriesId } : { item });

// Rows whose minutes, pin and dismiss can be changed.
const editable = (kind) => kind === 'plan' || kind === 'next' || kind === 'class' || kind === 'catchup';

/** One item. kind: 'plan' (this week), 'next' (next week), 'class', 'catchup', 'done', 'dismissed', 'closed'. */
export function itemRow(entry, kind = 'plan', { upNext = false, showCourse = true } = {}) {
  const { item } = entry;
  const done = kind === 'done';
  const checkbox = el('input', {
    type: 'checkbox',
    checked: done,
    disabled: (done && !entry.canUncheck) || kind === 'dismissed' || kind === 'closed',
    'aria-label': `Mark "${item.title}" ${done ? 'not done' : 'done'}`,
    title: done && !entry.canUncheck ? 'Submitted in Canvas' : kind === 'closed' ? 'Closed in Canvas' : '',
    'data-key': `done-${entry.part ? entry.id : item.id}`,
    onchange: (e) => (e.target.checked ? markDone(item, entry.part ? entry.date : null, { whole: !entry.part }) : uncheck(item)),
  });
  const canEditTask = item.task && (!item.task.seriesId || app.state.taskSeries?.[item.task.seriesId]);
  const title = item.url
    ? el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer', className: 'title', onclick: () => noteOpened(item.id) }, item.title)
    : canEditTask
      ? el('button', { className: 'title task-title', title: 'Edit this task', 'data-key': `task-${item.id}`, onclick: () => editTask(item) }, item.title)
      : el('span', { className: 'title' }, item.title);

  // The Next week projection plans as if it were already next week, so its flags are
  // relative to that day; urgency chips always use the real date.
  const realToday = toLocalDate(Date.now());
  // Study time for an exam is your own review block, not a deadline: no urgency flags.
  const study = Boolean(item.task?.examId);
  const urgency = study ? {} : kind === 'next'
    ? { dueToday: entry.dueDay === realToday, dueTomorrow: entry.dueDay === addDays(realToday, 1) }
    : entry;
  const chips = [];
  if (upNext) chips.push(el('span', { className: 'chip next' }, 'up next'));
  // An exam whose day you haven't picked: on narrow screens the Exams card is far below,
  // so this jumps to it (hidden on wide screens, where the card is beside the list).
  if ((kind === 'plan' || kind === 'next') && isExam(item) && !entry.movedTo && takeDays(entry).length) {
    chips.push(el('button', {
      type: 'button', className: 'chip pick-day', 'data-key': `pick-day-${item.id}`,
      onclick: () => {
        const first = document.querySelector(`[data-key^="exam-day-${item.id}-"]`);
        first?.closest('li')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        first?.focus({ preventScroll: true });
      },
    }, 'pick a day'));
  }
  if (entry.gradeShare >= BIG_SHARE) {
    chips.push(el('span', { className: 'chip grade', title: 'Share of your class grade, from Canvas points and group weights' }, `${shareLabel(entry.gradeShare)} of grade`));
  }
  if (entry.part) chips.push(el('span', { className: 'chip task', title: 'Split across days. Use ⋮ to change.' }, `part ${entry.part.n} of ${entry.part.of}`));
  if (item.task && !study) {
    chips.push(el('span', { className: 'chip task', title: 'Your own task' }, item.task.seriesId ? 'repeats' : 'task'));
    if (entry.floating && kind !== 'done') chips.push(el('span', { className: 'chip', title: 'No due date: any time this week' }, 'this week'));
  }
  if (entry.inClass) chips.push(el('span', { className: 'chip' }, 'in class'));
  if (entry.optional) chips.push(el('span', { className: 'chip good', title: 'Extra credit: planned only into time left over, and never breaks a streak.' }, 'optional'));
  if (kind === 'closed') chips.push(el('span', { className: 'chip', title: "Canvas closed this before it was turned in. It can't be submitted anymore." }, 'closed'));
  else if (item.canvasMissing) chips.push(el('span', { className: 'chip bad', title: 'Canvas marks this missing' }, 'missing'));
  // Overdue items sit under "Catch up", which already says so: no timing chip of their own.
  const timing = entry.overdue ? null // Catch up says it
    : urgency.dueToday && kind !== 'done' ? el('span', { className: 'chip bad' }, 'due today')
      : urgency.dueTomorrow && kind !== 'done' ? el('span', { className: 'chip warn' }, 'due tomorrow')
        : entry.behind && kind === 'plan' ? el('span', { className: 'chip warn' }, 'behind plan') : null;
  if (timing) chips.push(timing);
  else if (kind === 'class' && !entry.overdue && entry.dueDay && entry.dueDay < realToday && !entry.optional && !entry.inClass) {
    chips.push(el('span', { className: 'chip bad' }, 'overdue'));
  }
  if (entry.tight && kind === 'plan') chips.push(el('span', { className: 'chip warn', title: "Doesn't fit in this day's hours, but it's due by then, so it stays here." }, 'over hours'));
  if (entry.notOpenYet) chips.push(el('span', { className: 'chip' }, `opens ${dayLabel(entry.unlockDate, { weekday: 'short', month: 'short', day: 'numeric' })}`));
  if (item.prevDueAt) chips.push(el('span', { className: 'chip warn', title: `Was due ${dueLabel(item.prevDueAt)}` }, 'due date changed'));
  if (entry.pulledIn && kind === 'plan') chips.push(el('span', { className: 'chip' }, 'pulled in'));
  if (entry.movedTo && kind === 'plan') chips.push(el('span', { className: 'chip', title: 'You moved this here. Use ⋮ to change it.' }, 'moved'));
  else if (item.pinned && !study && entry.lastDay && editable(kind)) chips.push(el('span', { className: 'chip', title: 'Pinned to its due day. Use ⋮ to unpin.' }, 'pinned'));

  const pull = app.thisWeekPlan?.pull;
  const actions = [];
  // Not during a new install's tour: it doesn't explain pulling yet.
  if (kind === 'plan' && entry.pulledIn && !app.state.demoIntro) {
    actions.push(el('button', { onclick: () => updateItem(item.id, { pulledIn: false }), title: 'Move back to its own week', 'data-key': `back-${item.id}` }, 'Send back'));
  }
  // While this week's own work isn't done, the Get ahead bar says why once; no greyed
  // Pull on every row.
  if (kind === 'next' && !entry.inClass && pull?.blockedReason !== 'week') {
    const ok = pull && canPullItem(pull, entry.minutes);
    actions.push(el('button', {
      disabled: !ok, 'data-key': `pull-${item.id}`,
      title: ok ? 'Plan this in this week' : pullBlockedText(pull, entry.minutes),
      onclick: () => updateItem(item.id, { pulledIn: true }),
    }, 'Pull →'));
  }
  if (kind === 'catchup') {
    const today = toLocalDate(Date.now());
    actions.push(entry.doToday
      ? el('button', { className: 'on-today', 'aria-pressed': 'true', 'data-key': `do-today-${item.id}`, title: 'On today\'s list. Click to take it off.', onclick: () => updateItem(item.id, { plannedOn: null }) }, '✓ On today')
      : el('button', { 'data-key': `do-today-${item.id}`, title: 'Add it to today\'s list', onclick: () => updateItem(item.id, { plannedOn: today }) }, 'Do today'));
  }
  if (kind === 'closed') {
    actions.push(el('button', { onclick: () => dismiss(item), 'data-key': `dismiss-${item.id}`, title: 'Hide it now. Restore it from Dismissed.' }, 'Dismiss'));
  }
  if (kind === 'dismissed') {
    actions.push(el('button', { onclick: () => updateItem(item.id, { dismissed: false }), 'data-key': `restore-${item.id}` }, 'Restore'));
  }
  if (kind === 'done' && !entry.inClass) {
    const l = item.log;
    actions.push(el('button', {
      className: l ? 'link logged' : '', 'data-key': `log-${item.id}`,
      title: l ? 'Edit the logged time' : 'How long did it take?',
      onclick: () => openLog(item),
    }, l ? `logged ${[l.minutes ? minutesLabel(l.minutes) : null, l.difficulty ? `${l.difficulty}/5` : null].filter(Boolean).join(' · ')}` : 'Log time'));
  }
  // A part shows its own share; the item's time is changed on the whole (⋮ → Don't split).
  actions.push(editable(kind) && !entry.part
    ? minutesControl(entry)
    : el('span', { className: 'chip', title: entry.part ? `Part of ${minutesLabel(entry.minutes * entry.part.of)}` : '' }, minutesLabel(entry.minutes)));
  if (editable(kind)) actions.push(itemMenu(entry, kind));

  return el('li', {
    className: `item${done ? ' done' : ''}${kind === 'closed' ? ' closed' : ''}${upNext ? ' up-next' : ''}${!done && urgency.dueToday && !entry.overdue ? ' urgent' : ''}`,
    style: `--course:${courseColor(item.courseId, app.state.settings, app.state.courses)}`,
  },
    checkbox,
    title,
    el('div', { className: 'right' }, actions),
    el('div', { className: 'sub' },
      showCourse ? el('span', { className: 'course' }, el('span', { className: 'dot', 'aria-hidden': 'true' }), courseName(item.courseId)) : null,
      item.dueAt && !item.task ? el('span', {}, `due ${dueLabel(item.dueAt)}`) : null,
      item.dueAt && item.task && !item.task.seriesId ? el('span', {}, `due ${dayLabel(toLocalDate(item.dueAt), { weekday: 'short', month: 'short', day: 'numeric' })}`) : null,
      ...chips,
    ),
    item.task?.notes ? el('div', { className: 'notes' }, item.task.notes) : null,
  );
}

export function pullBlockedText(pull, minutes) {
  if (!pull) return '';
  if (pull.blockedReason === 'week') return 'Pulling unlocks when this week\'s work and Catch up are done. You can turn this off in Settings.';
  if (pull.blockedReason === 'cap') return `You already have ${minutesLabel(pull.pulledMinutes)} of unfinished pulled work (the limit is ${minutesLabel(pull.capMinutes)}). Finish some, or raise the limit in Settings.`;
  return `Only ${minutesLabel(pull.remainingMinutes)} of pull room left${minutes ? ` (this needs ${minutesLabel(minutes)})` : ''}. Finish some pulled work, or raise the limit in Settings.`;
}

export function panel(title, entries, kind, open = false, note = '') {
  if (!entries.length) return null;
  // A redraw (e.g. after logging a time) rebuilds the panel: keep it as you left it.
  return el('details', {
    className: 'panel', open: app.panelOpen[`${kind}|${title}`] ?? open,
    ontoggle: (e) => { app.panelOpen[`${kind}|${title}`] = e.target.open; },
  },
    el('summary', {}, `${title} (${entries.length})`, note ? el('span', { className: 'summary-note' }, note) : null),
    el('ul', { className: 'items' }, entries.map((e) => itemRow(e, kind))),
  );
}
