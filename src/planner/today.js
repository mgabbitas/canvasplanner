// What's left today, for the toolbar popup and badge. Pure: same plan as the page.
import { plan } from './plan.js';
import { gradeShares } from './grades.js';

const dueTime = (e) => (e.item.dueAt ? Date.parse(e.item.dueAt) : Infinity);

/**
 * { date, remaining, doneCount, overdueLeft }: today's planned homework that isn't done
 * (in-class activities left out), overdue picked for today first, then by due time; how
 * many were finished today; and how much overdue work waits on the Catch up page.
 */
export function todaySummary({ items, settings, weekState = {}, now, courses = {} }) {
  const p = plan({ items, settings, weekState, now, shares: gradeShares(items, courses) });
  const day = p.days.find((d) => d.date === p.today);
  const remaining = (day?.items ?? [])
    .filter((e) => !e.inClass)
    // Catch up (overdue) first, biggest share of the grade first, as on the page.
    .sort((a, b) => Number(b.overdue) - Number(a.overdue)
      || (a.overdue ? (b.gradeShare ?? 0) - (a.gradeShare ?? 0) : 0)
      || dueTime(a) - dueTime(b) || a.id.localeCompare(b.id));
  const waiting = p.overdue.filter((e) => !e.doToday);
  return { date: p.today, remaining, doneCount: p.doneToday.count, overdueLeft: waiting.length + p.closed.length };
}

/** Badge text: today's remaining required count, or nothing when there's none. */
export const badgeText = (summary) => {
  const n = summary.remaining.filter((e) => !e.optional).length; // extra credit is optional
  return n ? String(Math.min(n, 99)) : '';
};
