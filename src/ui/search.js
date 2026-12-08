// Search: a magnifier in the header that opens into a box. While there's text in it,
// the results take the place of the page: unfinished or finished, titles (and
// descriptions if you ask). Each result is the usual row, so it opens, checks off,
// restores and changes like anywhere else.
import { searchItems, SEARCH_LIMIT } from '../planner/search.js';
import { isClosed, isDone } from '../planner/plan.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { app } from './app.js';
import { itemRow } from './items.js';

export const emptySearch = () => ({ open: false, q: '', finished: false, descriptions: false });

/** Hooks for typed codes ("!shelby!"); set by the module that owns them. */
export const searchCodes = {};

/** Text in the box: the results replace the page. */
export const searching = () => app.search.open && app.search.q.trim() !== '';

function close() {
  app.search = emptySearch();
  app.render();
  document.querySelector('[data-key="search-open"]')?.focus();
}

/** The header's magnifier, or the open box with a close button. */
export function renderSearchBox() {
  const s = app.search;
  if (!s.open) {
    return el('button', {
      className: 'icon-btn search-btn', 'aria-label': 'Search', title: 'Search assignments', 'data-key': 'search-open',
      onclick: () => {
        app.search = { ...s, open: true };
        app.render();
        document.querySelector('[data-key="search-input"]')?.focus();
      },
    }, icon('search'));
  }
  return el('div', { className: 'search-box', role: 'search' },
    icon('search'),
    el('input', {
      type: 'search', value: s.q, placeholder: 'Search assignments', 'aria-label': 'Search assignments',
      'data-key': 'search-input', spellcheck: false, autocomplete: 'off',
      oninput: (e) => {
        const code = searchCodes[e.target.value.trim().toLowerCase()];
        if (code) { app.search = emptySearch(); code(); return; }
        const wasEmpty = !app.search.q.trim();
        app.search = { ...app.search, q: e.target.value };
        const days = document.getElementById('days');
        // Still searching: only the results change. Starting or clearing a search
        // changes the whole page (title, banners, side panels).
        if (!wasEmpty && e.target.value.trim() && days) days.replaceChildren(...renderSearchResults().filter(Boolean));
        else app.render();
      },
      onkeydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } },
    }),
    el('button', { className: 'icon-btn', 'aria-label': 'Close search', title: 'Close search', 'data-key': 'search-close', onclick: close }, icon('close')),
  );
}

/** What a result row is: its usual kind, so it has the usual actions. */
function kindOf(entry, nowMs) {
  if (isDone(entry.item)) return 'done';
  if (entry.item.dismissed) return 'dismissed';
  return isClosed(entry.item, nowMs) ? 'closed' : 'class';
}

/** The results column: Unfinished / Finished, descriptions too, then the rows. */
export function renderSearchResults() {
  const s = app.search;
  const now = Date.now();
  const { entries, total } = searchItems({
    items: app.state.items, settings: app.state.settings, query: s.q, finished: s.finished,
    descriptions: s.descriptions, now, shares: app.shares ?? {},
  });
  const set = (patch) => () => { app.search = { ...app.search, ...patch }; app.render(); };
  const seg = (on, label, key) => el('button', { type: 'button', 'aria-pressed': String(on), 'data-key': key, onclick: set({ finished: label === 'Finished' }) }, label);
  return [
    el('div', { className: 'search-tools' },
      el('div', { className: 'seg', role: 'group', 'aria-label': 'Show' },
        seg(!s.finished, 'Unfinished', 'search-unfinished'), seg(s.finished, 'Finished', 'search-finished')),
      el('label', { className: 'check' },
        el('input', { type: 'checkbox', checked: s.descriptions, 'data-key': 'search-descriptions', onchange: set({ descriptions: !s.descriptions }) }),
        el('span', {}, 'Search descriptions too'))),
    entries.length
      ? el('section', { className: 'panel class-week', 'data-key': 'search-results' },
        el('div', { className: 'day-head' },
          el('h2', {}, total > SEARCH_LIMIT ? `First ${SEARCH_LIMIT} of ${total}` : `${total} found`),
          total > SEARCH_LIMIT ? el('span', { className: 'load muted' }, 'Add a word to narrow it.') : null),
        el('ul', { className: 'items' }, entries.map((e) => itemRow(e, kindOf(e, now)))))
      : el('section', { className: 'panel' }, el('p', { className: 'empty', 'data-key': 'search-empty' },
        `Nothing ${s.finished ? 'finished' : 'unfinished'} matches "${s.q.trim()}".`
        + (s.descriptions ? '' : ' Try searching descriptions too.'))),
  ];
}
