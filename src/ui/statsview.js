// Stats view (#stats): how long things actually take, from logged times.
import { computeStats, suggestRules, earlyStats, MIN_EARLY_ITEMS, EARLY_WINDOW_DAYS } from '../planner/stats.js';
import { el, WEEKDAYS, TYPE_LABELS, minutesLabel, dayLabel } from './dom.js';
import { courseColor } from './theme.js';
import { streaks, plural } from './app.js';
import { icon } from './icons.js';
import { renderGrades } from './gradesview.js';

const NEEDS_TIME_DAYS = 30;
const RECENT_WEEKS = 8;
const RECENT_DAYS = 14;
const STREAK_WORDS = { hit: 'counted', miss: 'missed', pending: 'in progress', open: 'in progress', none: 'nothing planned' };

/**
 * One streak, in the header's look: label, flame and count, best, and a dot for each
 * recent week or recorded day (oldest first) showing whether it counted.
 */
function streakCard({ key, label, s, unit, what, recent, dotLabel }) {
  return el('div', { className: `stat-card streak-card${s.current ? '' : ' zero'}`, 'data-key': key },
    el('span', { className: 'streak-label' }, label),
    el('span', { className: 'streak-big' }, icon('flame'), el('strong', {}, String(s.current))),
    el('span', {}, `${s.current === 1 ? unit : `${unit}s`} ${what}`),
    s.best > s.current ? el('small', {}, `Best: ${plural(s.best, unit)}`) : null, // nothing to add at 0 or a new best
    recent.length ? el('ol', { className: 'streak-dots', 'aria-label': `Recent ${unit}s` }, recent.map((h) => {
      const text = `${dotLabel(h.date)}: ${STREAK_WORDS[h.status]}`;
      return el('li', { className: `sdot ${h.status}`, title: text, 'aria-label': text });
    })) : null);
}

function section(title, ...children) {
  return el('section', { className: 'panel stats' }, el('h2', {}, title), ...children);
}

const pct = (x) => `${Math.round(x * 100)}%`;
const diff = (d) => (d == null ? '—' : `${d} / 5`);

/** "23m faster" / "4m slower" / "about right": your average against the estimate. */
function versusEstimate(r) {
  const gap = r.avgMinutes - r.avgEstimate;
  if (Math.abs(gap) < 5) return el('span', { className: 'vs' }, 'about right');
  return el('span', { className: `vs ${gap < 0 ? 'good' : 'bad'}` }, `${minutesLabel(Math.abs(gap))} ${gap < 0 ? 'faster' : 'slower'}`);
}

/**
 * One row per class or type: name, a bar for its share of all logged time (in the
 * class color when there is one), then the numbers.
 */
function statTable(rows, { nameOf, colorOf, header }) {
  if (!rows.length) return el('p', { className: 'hint' }, 'Nothing logged yet.');
  const total = rows.reduce((sum, r) => sum + r.totalMinutes, 0) || 1;
  const most = Math.max(...rows.map((r) => r.totalMinutes), 1);
  return el('table', { className: 'stat-table' },
    el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, header),
      el('th', { scope: 'col', className: 'share-col' }, 'Share of your time'),
      el('th', { scope: 'col', className: 'num' }, 'Logged'),
      el('th', { scope: 'col', className: 'num' }, 'Average'),
      el('th', { scope: 'col' }, 'vs estimate'),
      el('th', { scope: 'col', className: 'num diff-col' }, 'Difficulty'),
    )),
    el('tbody', {}, rows.map((r) => {
      const color = colorOf?.(r.key);
      const share = `${minutesLabel(r.totalMinutes)} · ${pct(r.totalMinutes / total)}`;
      return el('tr', { style: color ? `--course:${color}` : null },
        el('th', { scope: 'row' },
          el('span', { className: 'name-cell' }, color ? el('span', { className: 'dot', 'aria-hidden': 'true' }) : null, nameOf(r.key))),
        el('td', { className: 'share-col', title: `${nameOf(r.key)}: ${share} of your logged time` },
          el('span', { className: 'share' },
            el('span', { className: 'share-bar', 'aria-hidden': 'true' }, el('span', { style: `width:${(r.totalMinutes / most) * 100}%` })),
            el('span', { className: 'share-val' }, share))),
        el('td', { className: 'num' }, String(r.count)),
        el('td', { className: 'num' }, minutesLabel(r.avgMinutes)),
        el('td', { title: `Estimate ${minutesLabel(r.avgEstimate)}` }, versusEstimate(r)),
        el('td', { className: 'num diff-col' }, diff(r.avgDifficulty)),
      );
    })),
  );
}

/**
 * ctx: { state, saveState, courseName(id), finishDay(item), openLog(item) }
 */
// "1.5 days early, typically" (or late, or on the due day), and the trend against the
// four weeks before.
function earlyCards(e, card) {
  if (e.count < MIN_EARLY_ITEMS) return null;
  const days = (n) => `${Number.isInteger(n) ? n : n.toFixed(1)} ${Math.abs(n) === 1 ? 'day' : 'days'}`;
  const [value, label] = e.typical < 0
    ? [`${days(-e.typical)} late`, 'typical finish after the due date']
    : [`${days(e.typical)} early`, 'typical finish before the due date'];
  let trend = `last ${EARLY_WINDOW_DAYS / 7} weeks`;
  if (e.prev.count >= MIN_EARLY_ITEMS) {
    const was = e.prev.typical;
    trend = was === e.typical ? 'same as the 4 weeks before'
      : `${e.typical > was ? 'up' : 'down'} from ${was < 0 ? `${days(-was)} late` : days(was)}`;
  }
  return el('div', { className: 'stat-cards early-cards' },
    card(value, label, trend),
    card(pct(e.earlyShare), 'done a day or more early', `${plural(e.count, 'item')}, last ${EARLY_WINDOW_DAYS / 7} weeks`));
}

export function renderStats(ctx) {
  const { state } = ctx;
  const stats = computeStats({ items: state.items, settings: state.settings });
  const suggestions = suggestRules({ items: state.items, settings: state.settings });
  const o = stats.overall;

  const card = (value, label, sub = null) => el('div', { className: 'stat-card' },
    el('strong', {}, String(value)), el('span', {}, label), sub ? el('small', {}, sub) : null);
  const summary = o.count
    ? el('div', { className: 'stat-cards' },
      card(o.count, 'items logged'),
      card(minutesLabel(o.totalMinutes), 'total time'),
      card(minutesLabel(o.avgMinutes), 'average per item'),
      o.actualVsEstimate != null ? card(pct(o.actualVsEstimate), 'of estimated time') : null,
      card(diff(o.avgDifficulty), 'average difficulty'),
    )
    : el('p', { className: 'hint' }, 'No logged times yet. When you check an item off, choose "Log time" in the message at the bottom, or log finished items from the list below.');
  const colorOf = (id) => courseColor(id, state.settings, state.courses);
  const dot = (id) => (id ? el('span', { className: 'dot', style: `--course:${colorOf(id)}`, 'aria-hidden': 'true' }) : null);

  // Columns, one per weekday in week order; the tallest day fills the height.
  const maxShare = Math.max(0.0001, ...stats.byWeekday.map((d) => d.share));
  const order = Array.from({ length: 7 }, (_, i) => (state.settings.weekStartDay + i) % 7);
  const weekdays = el('ol', { className: 'wk-cols' }, order.map((d) => {
    const w = stats.byWeekday[d];
    const text = `${WEEKDAYS[d]}: ${w.count ? `${minutesLabel(w.totalMinutes)} over ${w.count} item${w.count === 1 ? '' : 's'} (${pct(w.share)} of your time)` : 'nothing logged'}`;
    return el('li', { title: text },
      el('span', { className: 'wk-val', 'aria-hidden': 'true' }, w.count ? pct(w.share) : '—'),
      el('span', { className: 'wk-col', 'aria-hidden': 'true' }, el('span', { style: `height:${(w.share / maxShare) * 100}%` })),
      el('span', { className: 'wk-name', 'aria-hidden': 'true' }, WEEKDAYS[d].slice(0, 3)),
      el('span', { className: 'visually-hidden' }, text),
    );
  }));

  const since = (() => {
    const d = new Date();
    d.setDate(d.getDate() - NEEDS_TIME_DAYS);
    return d.toISOString();
  })();
  const needTime = Object.values(state.items)
    .filter((i) => (i.manualDone || i.canvasDone) && !i.log && !i.hidden && !i.inClass && (i.submittedAt ?? i.dueAt ?? '') >= since)
    .sort((a, b) => (b.submittedAt ?? b.dueAt ?? '').localeCompare(a.submittedAt ?? a.dueAt ?? ''));

  const { days, weeks } = streaks();
  const short = { month: 'short', day: 'numeric' };
  const streakCards = el('div', { className: 'stat-cards streak-cards' },
    streakCard({ key: 'stats-weeks', label: 'Week', s: weeks, unit: 'week', what: 'on target',
      recent: weeks.history.slice(-RECENT_WEEKS), dotLabel: (d) => `Week of ${dayLabel(d, short)}` }),
    streakCard({ key: 'stats-days', label: 'Day', s: days, unit: 'day', what: 'on plan',
      recent: days.history.slice(-RECENT_DAYS), dotLabel: (d) => dayLabel(d, { weekday: 'short', ...short }) }),
  );
  const streakHelp = el('details', { className: 'stat-help' },
    el('summary', {}, 'How streaks work'),
    el('p', { className: 'hint' }, 'A week is on target when everything due in it was done by the target day. A day is on plan when you finished everything planned for it. Days with nothing planned, and days you didn\'t open the planner, don\'t break a streak. Dismissed items and extra credit never count against you.'),
    el('p', { className: 'hint streak-key' },
      el('span', { className: 'sdot hit' }), ' counted ', el('span', { className: 'sdot pending' }), ' in progress ',
      el('span', { className: 'sdot miss' }), ' missed ', el('span', { className: 'sdot none' }), ' nothing planned'));

  return [
    section('Overview', earlyCards(earlyStats({ items: state.items, settings: state.settings, now: Date.now() }), card), streakCards, streakHelp, summary),
    renderGrades(),
    section('By class', statTable(stats.byCourse, { nameOf: ctx.courseName, colorOf, header: 'Class' }),
      suggestions.length
        ? el('p', { className: 'hint' }, `${suggestions.length} suggested rule${suggestions.length === 1 ? '' : 's'} from your logged times: `,
          el('a', { href: '#settings/rules', 'data-key': 'to-suggestions' }, 'review in Settings → Rules'), '.')
        : null),
    section('By assignment type', statTable(stats.byType, { nameOf: (t) => TYPE_LABELS[t] ?? t, header: 'Type' })),
    section('By day you finished', el('p', { className: 'hint' }, 'Share of your logged time by weekday.'), weekdays),
    section(`Finished in the last ${NEEDS_TIME_DAYS} days without a time (${needTime.length})`,
      needTime.length
        ? el('ul', { className: 'items' }, needTime.map((i) => el('li', { className: 'item done' },
          el('span', {}, ''),
          el('span', { className: 'title' }, i.title),
          el('div', { className: 'right' }, el('button', { onclick: () => ctx.openLog(i), 'data-key': `log-${i.id}` }, 'Log time')),
          el('div', { className: 'sub' },
            el('span', { className: 'name-cell' }, dot(i.courseId), ctx.courseName(i.courseId)),
            el('span', {}, `finished ${dayLabel(ctx.finishDay(i), { weekday: 'short', month: 'short', day: 'numeric' })}`)),
        )))
        : el('p', { className: 'hint' }, 'All caught up.')),
  ];
}
