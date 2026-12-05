// Semester view in the forecast panel (decided 2026-12-05): each week to the end of term,
// its work due against its homework time, and the exams and projects in it. Read-only.
import { el, dayLabel, minutesLabel } from './dom.js';
import { courseColor } from './theme.js';
import { semester } from '../planner/semester.js';
import { isExam } from '../planner/plan.js';
import { app, courseName, plural } from './app.js';
import { noteOpened } from './items.js';

// Filter chips, each on or off on its own. Kept for this visit only.
const KINDS = [
  ['exams', 'Exams'],
  ['projects', 'Projects'],
  ['other', 'Other'],
];
const shown = () => (app.semesterKinds ??= { exams: true, projects: true, other: false });

function itemsFor(week, kinds) {
  const big = new Set([...week.exams, ...week.projects].map((e) => e.id));
  return week.due.filter((e) => (isExam(e.item) ? kinds.exams
    : week.projects.some((x) => x.id === e.id) ? kinds.projects
      : kinds.other && !big.has(e.id)));
}

function weekRow(w, kinds, max) {
  const label = w.current ? 'This week' : dayLabel(w.start, { month: 'short', day: 'numeric' });
  const pct = Math.min(100, Math.round((w.minutes / max) * 100));
  const text = `${w.current ? 'This week' : `Week of ${dayLabel(w.start, { month: 'long', day: 'numeric' })}`}: `
    + `${minutesLabel(w.minutes)} of work due, ${minutesLabel(w.capacity)} of homework time`
    + `${w.over ? ' (more than you have)' : ''}.`;
  const list = itemsFor(w, kinds);
  return el('li', { className: `sem-week${w.over ? ' over' : ''}${w.current ? ' current' : ''}` },
    el('div', { className: 'sem-row', title: text },
      el('span', { className: 'visually-hidden' }, text),
      el('span', { className: 'sem-label', 'aria-hidden': 'true' }, label),
      el('div', { className: 'sem-bar', 'aria-hidden': 'true' }, el('div', { style: `width:${pct}%` })),
      el('span', { className: 'sem-hours', 'aria-hidden': 'true' }, w.minutes ? minutesLabel(w.minutes) : '–'),
    ),
    list.length
      ? el('ul', { className: 'sem-items' }, list.map((e) => {
        const { item } = e;
        const exam = isExam(item);
        const day = dayLabel(e.dueDay, { weekday: 'short' });
        return el('li', { className: exam ? 'exam' : '', style: `--course:${courseColor(item.courseId, app.state.settings, app.state.courses)}`, title: `${courseName(item.courseId)}: due ${dayLabel(e.dueDay)}` },
          el('span', { className: 'dot', 'aria-hidden': 'true' }),
          item.url
            ? el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer', onclick: () => noteOpened(item.id) }, item.title)
            : el('span', {}, item.title),
          el('span', { className: 'sem-day' }, day));
      }))
      : null,
  );
}

/** The panel body for Semester. */
export function renderSemester() {
  const { items, settings, courses, weekState } = app.state;
  const s = semester({ items, settings, courses, weekState, now: Date.now() });
  const kinds = shown();
  // Bars share one scale: the busiest week, or a full week's time if that's more.
  const max = Math.max(1, ...s.weeks.map((w) => Math.max(w.minutes, w.capacity)));
  const exams = s.weeks.flatMap((w) => w.exams);
  const nextExam = exams[0];
  const weeksTo = nextExam ? s.weeks.findIndex((w) => w.exams.includes(nextExam)) : -1;
  const heaviest = s.weeks.filter((w) => w.minutes > 0).reduce((a, w) => (!a || w.minutes > a.minutes ? w : a), null);
  return [
    el('p', { className: 'sem-head' },
      s.weekNo && s.weekCount && s.weekNo <= s.weekCount ? `Week ${s.weekNo} of ${s.weekCount} · ` : '',
      `ends ${dayLabel(s.end, { weekday: 'short', month: 'short', day: 'numeric' })}`),
    nextExam
      ? el('p', { className: 'sem-next' },
        weeksTo === 0 ? 'Next exam this week: ' : `Next exam in ${plural(weeksTo, 'week')}: `,
        el('strong', {}, nextExam.item.title))
      : null,
    heaviest && s.weeks.length > 1
      ? el('p', { className: 'sem-next muted' }, `Busiest: ${heaviest.current ? 'this week' : `week of ${dayLabel(heaviest.start, { month: 'short', day: 'numeric' })}`}, ${minutesLabel(heaviest.minutes)} due.`)
      : null,
    el('div', { className: 'sem-filters', role: 'group', 'aria-label': 'Show' },
      KINDS.map(([key, label]) => el('button', {
        type: 'button', className: 'chip toggle', 'aria-pressed': String(kinds[key]), 'data-key': `sem-${key}`,
        onclick: () => { kinds[key] = !kinds[key]; app.render(); },
      }, label))),
    el('ol', { className: 'sem' }, s.weeks.map((w) => weekRow(w, kinds, max))),
    s.weeks.some((w) => w.over)
      ? el('p', { className: 'fc-note', 'aria-hidden': 'true' }, el('span', { className: 'swatch' }), 'More due than that week\'s hours.')
      : null,
  ];
}
