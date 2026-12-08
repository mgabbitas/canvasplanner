// Grades on the Stats page (1.8): per class, your grade over the semester and what you
// need on what's left. Behind "Show grades" like the sidebar scores (anyone can glance at
// a new tab). A class whose grade we can't reproduce shows Canvas's score only.
import { el, dayLabel } from './dom.js';
import { courseColor } from './theme.js';
import { gradeStats, neededFor, defaultTarget, TARGETS } from '../planner/gradestats.js';
import { daysBetween } from '../planner/dates.js';
import { app, courseName, saveState, plural } from './app.js';

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};
const fmt = (p) => `${Math.round(p * 10) / 10}%`;
const short = { month: 'short', day: 'numeric' };

/**
 * The chart's range for one class (decided 2026-12-06): its own low point, and 100% at
 * the top, or 110% when it goes a little over, or its own high when extra credit takes it
 * far past (a 165% class doesn't flatten the others).
 */
function scale(values) {
  const max = Math.max(...values);
  return {
    lo: Math.max(0, Math.floor((Math.min(...values) - 2) / 5) * 5),
    hi: max <= 100 ? 100 : max <= 110 ? 110 : Math.ceil(max / 10) * 10,
  };
}

/** Line chart of the grade after each day a grade came back. */
function chart(s, color) {
  const h = s.history;
  const { lo, hi } = scale(h.map((x) => x.percent));
  const first = h[0].date;
  const span = Math.max(1, daysBetween(first, h.at(-1).date));
  const x = (d) => (daysBetween(first, d) / span) * 100;
  const y = (p) => 100 - ((p - lo) / (hi - lo)) * 100;
  const line = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'gline' });
  line.append(svg('polyline', {
    points: h.map((p) => `${x(p.date)},${y(p.percent)}`).join(' '),
    fill: 'none', stroke: color, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round',
  }));
  // Points as HTML on top (round at any width). Pointing anywhere over the chart picks
  // the nearest graded day and says it in the line under the chart, at once (a native
  // tooltip waits a second and needs a hit on an 8 px dot).
  const points = h.map((p, i) => el('span', {
    className: `gpt${i === h.length - 1 ? ' last' : ''}`,
    style: `left:${x(p.date)}%;top:${y(p.percent)}%`,
  }));
  const say = (p) => {
    const more = p.titles.length > 1 ? `, and ${p.titles.length - 1} more` : '';
    return `${dayLabel(p.date, short)}: ${fmt(p.percent)} after ${p.titles[0]}${more}`;
  };
  const readout = el('p', { className: 'gread muted', 'aria-hidden': 'true' }, say(h.at(-1)));
  const show = (i) => {
    points.forEach((pt, j) => pt.classList.toggle('on', j === i));
    readout.textContent = say(h[i]);
  };
  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * 100;
    let best = 0;
    h.forEach((p, i) => { if (Math.abs(x(p.date) - at) < Math.abs(x(h[best].date) - at)) best = i; });
    show(best);
  };
  const lowest = h.reduce((a, p) => (p.percent < a.percent ? p : a));
  const text = `Grade over time: ${fmt(h[0].percent)} on ${dayLabel(first, short)}, now ${fmt(h.at(-1).percent)}; lowest ${fmt(lowest.percent)} on ${dayLabel(lowest.date, short)}.`;
  return el('div', { className: 'gchart' },
    el('span', { className: 'visually-hidden' }, text),
    el('div', { className: 'gy', 'aria-hidden': 'true' }, el('span', {}, `${hi}%`), el('span', {}, `${lo}%`)),
    el('div', {
      className: 'gplot', style: `--course:${color}`, 'data-key': 'gplot',
      onpointermove: onMove, onpointerleave: () => show(h.length - 1),
    }, line, ...points),
    el('div', { className: 'gx', 'aria-hidden': 'true' }, el('span', {}, dayLabel(first, short)), el('span', {}, dayLabel(h.at(-1).date, short))),
    readout,
  );
}

/** "To finish at [90%] or better, you need 84% on average on the 12 assignments left." */
function needRow(s) {
  const targets = (app.gradeTargets ??= {});
  const target = targets[s.courseId] ?? defaultTarget(s.canvas);
  const need = neededFor(s.projection, target);
  const left = s.projection?.left ?? 0;
  const picker = el('select', {
    'data-key': `grade-target-${s.courseId}`, 'aria-label': `Target for ${courseName(s.courseId)}`,
    onchange: (e) => { targets[s.courseId] = Number(e.target.value); app.render(); },
  }, TARGETS.map((t) => el('option', { value: String(t), selected: t === target }, `${t}%`)));
  let result;
  if (need == null) result = 'nothing is left to grade in Canvas.';
  else if (need <= 0) result = `you'll stay there even with zeros on what's left (${plural(left, 'assignment')}).`;
  else if (need > 100) result = `it's out of reach on what's left (${plural(left, 'assignment')}), unless there's extra credit.`;
  else result = el('span', {}, 'you need ', el('strong', {}, `${Math.ceil(need)}%`), ` on average on the ${plural(left, 'assignment')} left.`);
  return el('div', { className: 'gneed' },
    el('label', {}, 'To finish at ', picker, ' or better, '), ' ', result);
}

function classCard(s) {
  const color = courseColor(s.courseId, app.state.settings, app.state.courses);
  return el('div', { className: 'gcard', style: `--course:${color}`, 'data-key': `grade-${s.courseId}` },
    el('div', { className: 'ghead' },
      el('span', { className: 'name-cell', title: courseName(s.courseId) }, el('span', { className: 'dot', 'aria-hidden': 'true' }), el('span', { className: 'gname' }, courseName(s.courseId))),
      el('strong', { className: 'gscore' }, fmt(s.canvas))),
    s.matches
      ? [s.history.length >= 2 ? chart(s, color) : null, needRow(s)]
      : el('p', { className: 'hint' }, "This class uses grading rules the planner can't see (like dropping the lowest score), so there's no chart or target for it."),
  );
}

/** The Grades section for Stats, or null when no class has grades yet. */
export function renderGrades() {
  const { items, courses, settings } = app.state;
  const stats = gradeStats(items, courses, settings);
  if (!stats.length) return null;
  const head = el('h2', {}, 'Grades');
  if (!settings.showGrades) {
    return el('section', { className: 'panel stats grades', 'data-key': 'grades' }, head,
      el('p', { className: 'hint' }, 'Hidden, since anyone can glance at your new tab. ',
        el('button', {
          type: 'button', className: 'link', 'data-key': 'grades-show',
          onclick: () => saveState({ settings: { ...settings, showGrades: true } }),
        }, 'Show grades')));
  }
  return el('section', { className: 'panel stats grades', 'data-key': 'grades' }, head,
    el('p', { className: 'hint' }, 'Your grade after each graded day, and what you need on the rest.'),
    el('div', { className: 'gcards' }, stats.map(classCard)));
}
