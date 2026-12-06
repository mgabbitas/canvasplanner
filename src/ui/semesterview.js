// Semester view in the forecast panel (decided 2026-12-05): the whole term as a grid,
// one row per week, one column per weekday. Exams: a day filled in its class's color.
// Workload: shaded by how much is due. Today is outlined, past days stay blank. Hover
// shows what's due. Read-only.
import { el, dayLabel, minutesLabel } from './dom.js';
import { courseColor } from './theme.js';
import { semester, semesterGrid } from '../planner/semester.js';
import { planNextWeek } from '../planner/plan.js';
import { addDays } from '../planner/dates.js';
import { app, courseName, plural } from './app.js';

// The class's code ("HIST 201" from "HIST 201: United States History"), or its name.
const classCode = (id) => {
  const name = courseName(id);
  const i = name.indexOf(':');
  return i > 0 && i <= 14 ? name.slice(0, i) : name;
};
const LEVELS = [60, 120, 240]; // minutes: under 1 h, 1-2 h, 2-4 h, 4 h+
const level = (m) => (m <= 0 ? 0 : 1 + LEVELS.filter((t) => m >= t).length);
const short = (d) => dayLabel(d, { weekday: 'short', month: 'short', day: 'numeric' });
// Rows above this week left in view when the grid first scrolls to today.
const ROWS_BEFORE = 1;

/**
 * Open a day from the grid: its week (this or next), with that day's tab showing, or the
 * Week tab when the day has none (a day off).
 */
function openDay(date) {
  const start = app.thisWeekPlan?.week.start;
  if (!start || date > addDays(start, 13)) return;
  const next = date > addDays(start, 6);
  let days = app.thisWeekPlan.days;
  if (next) {
    const { items, settings, weekState } = app.state;
    days = planNextWeek({ items, settings, weekState, now: Date.now(), shares: app.shares }).days;
  }
  const tab = days.some((d) => d.date === date) ? date : 'week';
  const hash = next ? '#next' : '';
  window.scrollTo({ top: 0 });
  if ((location.hash || '') === hash) { app.selectedDay = tab; app.render(); return; }
  app.pendingDay = tab; // the hash change resets the day tab; this one wins
  location.hash = hash;
}

function tipFor(day, mode) {
  const head = short(day.date);
  if (mode === 'exams') {
    return day.exams.length
      ? [head, ...day.exams.map((e) => `${courseName(e.item.courseId)}: ${e.item.title}`)]
      : [head];
  }
  const work = day.due.filter((e) => !e.inClass && !e.optional);
  if (!work.length) return [head, 'Nothing due'];
  const names = work.slice(0, 3).map((e) => `${classCode(e.item.courseId)} · ${e.item.title}`);
  if (work.length > 3) names.push(`+${work.length - 3} more`);
  return [`${head} · ${minutesLabel(day.minutes)} due`, ...names];
}

function renderGrid() {
  const { items, settings, courses, weekState } = app.state;
  const g = semesterGrid({ items, settings, courses, weekState, now: Date.now() });
  const mode = (app.semesterGrid ??= 'exams');
  const color = (id) => courseColor(id, settings, courses);
  const days = g.weeks.flatMap((w) => w.days).filter((d) => !d.out);
  const examDays = days.filter((d) => d.exams.length);

  const tip = el('div', { className: 'sgrid-tip', hidden: true, 'aria-hidden': 'true' });
  const wrap = el('div', { className: 'sgrid-wrap' });
  const show = (cell) => {
    const lines = cell?.tip;
    if (!lines) { tip.hidden = true; return; }
    tip.replaceChildren(...lines.map((t, i) => el('div', { className: i === 0 ? 'tip-head' : t === 'Click to open this day' ? 'tip-go' : '' }, t)));
    tip.hidden = false;
    const w = wrap.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(c.left - w.left + c.width / 2, half), w.width - half);
    tip.style.left = `${x}px`;
    tip.style.top = `${c.top - w.top - 6}px`;
  };

  // Header: the weekday initials, in week order.
  const cells = [el('span', { className: 'sg-m sg-h' })];
  for (const d of g.weeks[0].days) cells.push(el('span', { className: 'sg-wd sg-h' }, dayLabel(d.date, { weekday: 'narrow' })));
  let lastMonth = null;
  let currentRow = 0;
  // Last day a click can open: the end of next week (the plan covers this week and next).
  const weekStart = app.thisWeekPlan?.week.start;
  const openUntil = weekStart ? addDays(weekStart, 13) : '';
  g.weeks.forEach((w, row) => {
    if (w.days.some((d) => d.today)) currentRow = row;
    const shown = w.days.find((d) => !d.out) ?? w.days[0];
    const month = shown.date.slice(0, 7);
    cells.push(el('span', { className: 'sg-m' }, month !== lastMonth ? dayLabel(shown.date, { month: 'short' }) : ''));
    lastMonth = month;
    for (const d of w.days) {
      let cls = 'sg-c';
      let style = null;
      if (d.out) cls += ' out';
      else {
        if (d.past) cls += ' past';
        if (d.today) cls += ' today';
        if (mode === 'exams' && d.exams.length) {
          const [a, b] = d.exams.map((e) => color(e.item.courseId));
          cls += ' exam';
          style = b && b !== a ? `background:linear-gradient(135deg, ${a} 50%, ${b} 50%)` : `background:${a}`;
        } else if (mode === 'load') cls += ` lv${level(d.minutes)}`;
      }
      // This week's and next week's days open their day tab (the plan only covers those).
      const go = !d.out && !d.past && d.date <= openUntil;
      const cell = el('span', { className: go ? `${cls} go` : cls, style, 'data-date': go ? d.date : null });
      if (!d.out) cell.tip = go ? [...tipFor(d, mode), 'Click to open this day'] : tipFor(d, mode);
      cells.push(cell);
    }
  });

  const ahead = examDays.filter((d) => !d.past);
  const busiest = days.filter((d) => !d.past).reduce((a, d) => (d.minutes > (a?.minutes ?? 0) ? d : a), null);
  const grid = el('div', {
    className: 'sgrid', 'aria-hidden': 'true',
    onmouseover: (e) => show(e.target.closest('.sg-c')),
    onmouseleave: () => show(null),
    onclick: (e) => { const c = e.target.closest('.sg-c.go'); if (c) openDay(c.dataset.date); },
  }, cells);
  // The text version for screen readers: what's ahead, in words.
  const words = mode === 'exams'
    ? (ahead.length
      ? el('ul', { className: 'visually-hidden' }, ahead.flatMap((d) => d.exams.map((e) => el('li', {}, `${classCode(e.item.courseId)} ${e.item.title}, ${short(d.date)}`))))
      : el('p', { className: 'visually-hidden' }, 'No exams ahead.'))
    : el('p', { className: 'visually-hidden' }, busiest ? `Busiest day ahead: ${short(busiest.date)}, ${minutesLabel(busiest.minutes)} due.` : 'Nothing due ahead.');

  const scroller = el('div', {
    className: 'sgrid-scroll', onscroll: (e) => { app.semesterScroll = e.target.scrollTop; show(null); },
  }, grid);
  // First time: this week near the top. After that, keep where you scrolled to.
  queueMicrotask(() => {
    if (!scroller.isConnected) return;
    if (app.semesterScroll != null) { scroller.scrollTop = app.semesterScroll; return; }
    const rows = grid.querySelectorAll('.sg-m');
    const target = rows[Math.max(1, currentRow + 1 - ROWS_BEFORE)];
    if (target) scroller.scrollTop = target.getBoundingClientRect().top - grid.getBoundingClientRect().top - rows[0].offsetHeight - 4;
  });

  const examClasses = [...new Set(examDays.flatMap((d) => d.exams.map((e) => e.item.courseId)))];
  const legend = mode === 'exams'
    ? (examClasses.length
      ? el('div', { className: 'sg-legend', 'aria-hidden': 'true' }, examClasses.map((id) => el('span', { className: 'sg-key' },
        el('span', { className: 'dot', style: `--course:${color(id)}` }), courseName(id))))
      : el('p', { className: 'sg-legend muted' }, 'No exams found in your classes.'))
    : el('div', { className: 'sg-legend sg-scale', 'aria-hidden': 'true' }, 'Less',
      [0, 1, 2, 3, 4].map((n) => el('span', { className: `sg-c lv${n}` })), 'More');

  wrap.append(
    el('div', { className: 'seg', role: 'group', 'aria-label': 'Color days by' },
      [['exams', 'Exams'], ['load', 'Workload']].map(([key, text]) => el('button', {
        type: 'button', 'aria-pressed': String(mode === key), 'data-key': `sgrid-${key}`,
        onclick: () => { app.semesterGrid = key; app.render(); },
      }, text))),
    scroller,
    words,
    legend,
    tip,
  );
  return wrap;
}

/** The panel body for Semester. */
export function renderSemester() {
  const { items, settings, courses, weekState } = app.state;
  const s = semester({ items, settings, courses, weekState, now: Date.now() });
  const exams = s.weeks.flatMap((w) => w.exams);
  const nextExam = exams[0];
  const weeksTo = nextExam ? s.weeks.findIndex((w) => w.exams.includes(nextExam)) : -1;
  return [
    el('p', { className: 'sem-head' },
      s.weekNo && s.weekCount && s.weekNo <= s.weekCount ? `Week ${s.weekNo} of ${s.weekCount} · ` : '',
      `ends ${dayLabel(s.end, { weekday: 'short', month: 'short', day: 'numeric' })}`),
    nextExam
      ? el('p', { className: 'sem-next' },
        weeksTo === 0 ? 'Next exam this week: ' : `Next exam in ${plural(weeksTo, 'week')}: `,
        el('strong', {}, `${classCode(nextExam.item.courseId)} ${nextExam.item.title}`))
      : null,
    renderGrid(),
  ];
}
