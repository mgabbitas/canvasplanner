// Semester view in the forecast panel (decided 2026-12-05): each week to the end of term,
// its work due against its homework time, and the exams and projects in it. Read-only.
import { el, dayLabel, minutesLabel } from './dom.js';
import { courseColor } from './theme.js';
import { semester, semesterGrid } from '../planner/semester.js';
import { isExam } from '../planner/plan.js';
import { app, courseName, plural } from './app.js';
import { noteOpened } from './items.js';

// Filter chips, each on or off on its own. Kept for this visit only.
const KINDS = [
  ['exams', 'Exams'],
  ['projects', 'Projects'],
  ['other', 'Other'],
];
// The class's code ("HIST 201" from "HIST 201: United States History"), or its name.
const classCode = (id) => {
  const name = courseName(id);
  const i = name.indexOf(':');
  return i > 0 && i <= 14 ? name.slice(0, i) : name;
};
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
          el('span', {},
            el('span', { className: 'sem-code' }, `${classCode(item.courseId)} · `),
            item.url
              ? el('a', { href: item.url, target: '_blank', rel: 'noopener noreferrer', onclick: () => noteOpened(item.id) }, item.title)
              : item.title),
          el('span', { className: 'sem-day' }, day));
      }))
      : null,
  );
}

// The heat map (decided 2026-12-05): the whole term at a glance, one column per week.
// Exams: a day filled in its class's color. Workload: shaded by how much is due. Hover
// shows what's due; the week list below is the text version.
const LEVELS = [60, 120, 240]; // minutes: under 1 h, 1-2 h, 2-4 h, 4 h+
const level = (m) => (m <= 0 ? 0 : 1 + LEVELS.filter((t) => m >= t).length);
const short = (d) => dayLabel(d, { weekday: 'short', month: 'short', day: 'numeric' });

function tipFor(day, mode) {
  const head = short(day.date);
  if (mode === 'exams') {
    return day.exams.length
      ? [head, ...day.exams.map((e) => `${courseName(e.item.courseId)}: ${e.item.title}`)]
      : [head];
  }
  const work = day.due.filter((e) => !e.inClass && !e.optional);
  if (!work.length) return [head, 'Nothing due'];
  const names = work.slice(0, 3).map((e) => e.item.title);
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
    tip.replaceChildren(...lines.map((t, i) => el('div', { className: i ? '' : 'tip-head' }, t)));
    tip.hidden = false;
    const w = wrap.getBoundingClientRect();
    const c = cell.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(c.left - w.left + c.width / 2, half), w.width - half);
    tip.style.left = `${x}px`;
    tip.style.top = `${c.top - w.top - 6}px`;
  };

  const weekdayRow = (k) => dayLabel(g.weeks[0].days[k].date, { weekday: 'short' });
  const cells = [el('span', { className: 'sg-m' })];
  for (let k = 0; k < 7; k++) cells.push(el('span', { className: 'sg-wd' }, k % 2 ? '' : weekdayRow(k)));
  let lastMonth = null;
  for (const w of g.weeks) {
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
      const cell = el('span', { className: cls, style });
      if (!d.out) cell.tip = tipFor(d, mode);
      cells.push(cell);
    }
  }

  const ahead = examDays.filter((d) => !d.past);
  const busiest = days.reduce((a, d) => (d.minutes > (a?.minutes ?? 0) ? d : a), null);
  const label = mode === 'exams'
    ? `${plural(examDays.length, 'exam day')} this semester, ${ahead.length} still ahead.`
    : busiest ? `Work due each day of the semester. Busiest: ${short(busiest.date)}, ${minutesLabel(busiest.minutes)}.` : 'Nothing due this semester.';
  const grid = el('div', {
    className: 'sgrid', role: 'img', 'aria-label': label, style: `--weeks:${g.weeks.length}`,
    onmouseover: (e) => show(e.target.closest('.sg-c')),
    onmouseleave: () => show(null),
  }, cells);

  const examClasses = [...new Set(examDays.flatMap((d) => d.exams.map((e) => e.item.courseId)))];
  const legend = mode === 'exams'
    ? (examClasses.length
      ? el('div', { className: 'sg-legend' }, examClasses.map((id) => el('span', { className: 'sg-key' },
        el('span', { className: 'dot', style: `--course:${color(id)}`, 'aria-hidden': 'true' }), courseName(id))))
      : el('p', { className: 'sg-legend muted' }, 'No exams found in your classes.'))
    : el('div', { className: 'sg-legend sg-scale', 'aria-hidden': 'true' }, 'Less',
      [0, 1, 2, 3, 4].map((n) => el('span', { className: `sg-c lv${n}` })), 'More');

  wrap.append(
    el('div', { className: 'seg', role: 'group', 'aria-label': 'Color days by' },
      [['exams', 'Exams'], ['load', 'Workload']].map(([key, text]) => el('button', {
        type: 'button', 'aria-pressed': String(mode === key), 'data-key': `sgrid-${key}`,
        onclick: () => { app.semesterGrid = key; app.render(); },
      }, text))),
    el('div', { className: 'sgrid-scroll' }, grid),
    legend,
    tip,
  );
  return wrap;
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
