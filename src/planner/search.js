// Search (the header's magnifier): items whose title (and, if asked, description)
// has every word you typed. Pure: no DOM, no clock.
import { isDone, toEntry } from './plan.js';
import { toLocalDate } from './dates.js';

export const SEARCH_LIMIT = 50;

/** Lowercase without accents, so "resume" finds "Résumé". */
const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * { entries, total }: unfinished items (soonest due first, no due date last) or finished
 * ones (most recently due first), at most SEARCH_LIMIT. Dismissed items are found too, so
 * they can be restored. Hidden items and classes you turned off are left out.
 */
export function searchItems({ items, settings, query, finished = false, descriptions = false, now, shares = {} }) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { entries: [], total: 0 };
  const today = toLocalDate(now);
  // No due date: last either way (latest for unfinished, earliest for finished).
  const due = (i) => (i.dueAt ? Date.parse(i.dueAt) : finished ? -Infinity : Infinity);
  const found = (Array.isArray(items) ? items : Object.values(items ?? {}))
    .filter((i) => !i.hidden && settings.courses?.[i.courseId]?.include !== false && isDone(i) === finished)
    .filter((i) => {
      const text = fold(i.title) + (descriptions ? `\n${fold(i.descriptionText)}\n${fold(i.task?.notes)}` : '');
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => (finished ? due(b) - due(a) || 0 : due(a) - due(b) || 0)
      || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return {
    entries: found.slice(0, SEARCH_LIMIT).map((i) => ({ ...toEntry(i, settings, today, shares), canUncheck: !i.canvasDone })),
    total: found.length,
  };
}
