// Catch up (#catchup): everything past its due date, in one place. Work Canvas still
// takes first (most points, then quickest), then what Canvas has closed. "Do today" puts
// an item on today's list; Dismissed (the same panel as This week) brings things back.
import { el, minutesLabel } from './dom.js';
import { plural, sumMinutes } from './app.js';
import { itemRow } from './items.js';

/** The Catch up page's main column, from this week's plan. */
export function renderCatchUp(p) {
  const open = p.overdue;
  const closed = p.closed;
  if (!open.length && !closed.length) {
    return [el('section', { className: 'panel' }, el('p', { className: 'empty', 'data-key': 'catchup-empty' }, 'Nothing overdue. Nice work.'))];
  }
  const picked = open.filter((e) => e.doToday);
  return [
    open.length ? el('section', { className: 'panel class-week', 'data-key': 'catchup-open' },
      el('div', { className: 'day-head' },
        el('h2', {}, 'Still open'),
        el('span', { className: 'load muted' }, `${plural(open.length - picked.length, 'item')} · ${minutesLabel(sumMinutes(open.filter((e) => !e.doToday)))}`
          + (picked.length ? ` · ${picked.length} on today` : ''))),
      el('ul', { className: 'items' }, open.map((e) => itemRow(e, 'catchup'))),
    ) : null,
    closed.length ? el('section', { className: 'panel class-week', 'data-key': 'catchup-closed' },
      el('div', { className: 'day-head' },
        el('h2', {}, 'Closed in Canvas'),
        el('span', { className: 'load muted' }, plural(closed.length, 'item'))),
      el('p', { className: 'hint' }, "Canvas won't take these anymore. Ask your teacher about late work, or dismiss them."),
      el('ul', { className: 'items' }, closed.map((e) => itemRow(e, 'closed'))),
    ) : null,
  ];
}
