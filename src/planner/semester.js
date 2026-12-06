// Semester view (decided 2026-12-05): every week from this one to the end of term, with
// how much work is due in it against that week's homework time, and the big things
// (exams, projects) so you can see how far off they are. Read-only: no plan, no moves.
import { addDays, daysBetween, maxDate, minDate, planningWeek, toLocalDate, weekday } from './dates.js';
import { isActive, isClosed, isExam, isOptional, toEntry } from './plan.js';

// A due date at most this far past the term end stretches the semester to it; further
// out, it's a stray and the term end stays.
export const END_GAP_DAYS = 21;
// With no term dates and nothing due, still show a few weeks.
const FALLBACK_WEEKS = 4;
// Projects: by title, or anything bigger than the default rules' 2 h. Not "report": in
// real classes that's routine work ("Daily Reading, Attendance and Notes Report").
const PROJECT_WORDS = /\b(project|essay|paper|presentation|portfolio)s?\b/i;
export const BIG_MINUTES = 180;

const courseIncluded = (courseId, settings) => settings.courses?.[courseId]?.include !== false;

/**
 * This term's first and last day, from your planned classes: { start, end } (local
 * dates or null). Only classes whose term holds `today` count: last term's classes stay
 * in storage, and next term's may already be listed. Classes without term dates (e.g.
 * a "Non-Academic" shell) don't count.
 */
export function termDates(courses, settings, today) {
  let start = null;
  let end = null;
  for (const [id, c] of Object.entries(courses ?? {})) {
    if (!courseIncluded(id, settings)) continue;
    const s = c?.termStart ? toLocalDate(c.termStart) : null;
    const e = c?.termEnd ? toLocalDate(c.termEnd) : null;
    if (today && ((s && s > today) || (e && e < today))) continue;
    if (s) start = start ? minDate(start, s) : s;
    if (e) end = end ? maxDate(end, e) : e;
  }
  return { start, end };
}

/**
 * The last day to show: the term end, or the last due date if that's later by at most
 * END_GAP_DAYS. No term end: the last due date; neither: a few weeks from today.
 */
export function semesterEnd(termEnd, lastDue, today) {
  // The term end wins; a due date a little past it (a final graded late) stretches it.
  // Early in a term only a few weeks are published, so an earlier last due date says
  // nothing about the end; one far past the term end is a stray (decided 2026-12-05).
  if (termEnd) return lastDue && lastDue > termEnd && daysBetween(termEnd, lastDue) <= END_GAP_DAYS ? lastDue : termEnd;
  return lastDue ?? addDays(today, FALLBACK_WEEKS * 7 - 1);
}

export const isProject = (entry) => !isExam(entry.item)
  && (PROJECT_WORDS.test(entry.item.title) || entry.minutes >= BIG_MINUTES);

/**
 * @param {object} args
 * @param {object|object[]} args.items
 * @param {object} args.settings
 * @param {object} args.courses     stored courses (termStart/termEnd per class)
 * @param {object} args.weekState   per-week day overrides (hours you set for a date)
 * @param {Date|number|string} args.now
 * @returns {{ today, start, end, weekNo, weekCount, weeks: object[] }}
 */
export function semester({ items, settings, courses = {}, weekState = {}, now }) {
  const today = toLocalDate(now);
  const nowMs = new Date(now).getTime();
  const all = Array.isArray(items) ? items : Object.values(items ?? {});
  const entries = all
    .filter((i) => i.dueAt && isActive(i, settings) && !isClosed(i, nowMs))
    .map((i) => toEntry(i, settings, today));
  // The last due date counts everything in your planned classes, done or not: finishing
  // early doesn't end the semester.
  const lastDue = all
    .filter((i) => i.dueAt && !i.hidden && courseIncluded(i.courseId, settings))
    .map((i) => toLocalDate(i.dueAt))
    .reduce((a, b) => (a && a >= b ? a : b), null);
  const term = termDates(courses, settings, today);
  const end = maxDate(semesterEnd(term.end, lastDue, today), today);

  const blocked = new Set(settings.blockedWeekdays ?? []);
  const dayCapacity = (d) => weekState?.[planningWeek(d, settings).start]?.capacity?.[d]
    ?? (blocked.has(weekday(d)) ? 0 : settings.capacity?.[weekday(d)] ?? 0);

  const first = planningWeek(today, settings).start;
  const termWeek1 = term.start ? planningWeek(term.start, settings).start : null;
  const weekNumber = (start) => (termWeek1 && start >= termWeek1 ? daysBetween(termWeek1, start) / 7 + 1 : null);

  const weeks = [];
  for (let start = first; start <= end; start = addDays(start, 7)) {
    const last = addDays(start, 6);
    // Only days still ahead count in this week's time and work.
    const from = maxDate(start, today);
    const due = entries
      .filter((e) => e.dueDay >= from && e.dueDay <= last)
      .sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.item.title.localeCompare(b.item.title));
    const work = due.filter((e) => !e.inClass && !e.optional);
    const minutes = work.reduce((s, e) => s + e.minutes, 0);
    let capacity = 0;
    for (let d = from; d <= last; d = addDays(d, 1)) capacity += dayCapacity(d);
    weeks.push({
      start,
      end: last,
      current: start === first,
      number: weekNumber(start),
      minutes,
      capacity,
      over: minutes > capacity,
      exams: due.filter((e) => isExam(e.item)),
      projects: due.filter((e) => isProject(e) && !isOptional(e.item)),
      due,
    });
  }
  const weekCount = term.end && termWeek1 ? weekNumber(planningWeek(term.end, settings).start) : null;
  return { today, start: term.start, end, weekNo: weeks[0]?.number ?? null, weekCount, weeks };
}

// The grid (decided 2026-12-05): never more than half a year of columns.
export const GRID_MAX_WEEKS = 26;

/**
 * The whole term as a calendar grid, one column per planning week, for the Semester
 * view's heat map: per day, the exams due and the minutes of work due (done or not, so
 * past weeks show what they held). Days before the term or after its end are `out`.
 * @returns {{ today, weeks: { start, days: { date, past, today, out, minutes, exams, due }[] }[] }}
 */
export function semesterGrid({ items, settings, courses = {}, weekState = {}, now }) {
  const s = semester({ items, settings, courses, weekState, now });
  const { today, end } = s;
  const all = Array.isArray(items) ? items : Object.values(items ?? {});
  const byDay = new Map();
  for (const i of all) {
    if (!i.dueAt || i.dismissed || i.hidden || !courseIncluded(i.courseId, settings)) continue;
    if (!settings.includeNonSubmittable && i.nonSubmittable && !isExam(i)) continue;
    const e = toEntry(i, settings, today);
    if (!byDay.has(e.dueDay)) byDay.set(e.dueDay, []);
    byDay.get(e.dueDay).push(e);
  }
  const first = s.start && s.start <= today ? s.start : today;
  let start = planningWeek(first, settings).start;
  let lastWeek = planningWeek(end, settings).start;
  // Too long a term: start a few weeks before this one and stop at the cap.
  if (daysBetween(start, lastWeek) / 7 + 1 > GRID_MAX_WEEKS) {
    start = maxDate(start, addDays(planningWeek(today, settings).start, -28));
    lastWeek = minDate(lastWeek, addDays(start, (GRID_MAX_WEEKS - 1) * 7));
  }
  const weeks = [];
  for (let w = start; w <= lastWeek; w = addDays(w, 7)) {
    const days = [];
    for (let k = 0; k < 7; k++) {
      const date = addDays(w, k);
      const due = (byDay.get(date) ?? [])
        .sort((a, b) => a.item.title.localeCompare(b.item.title));
      days.push({
        date,
        past: date < today,
        today: date === today,
        out: date < first || date > end,
        minutes: due.filter((e) => !e.inClass && !e.optional).reduce((n, e) => n + e.minutes, 0),
        exams: due.filter((e) => isExam(e.item)),
        due,
      });
    }
    weeks.push({ start: w, days });
  }
  return { today, weeks };
}
