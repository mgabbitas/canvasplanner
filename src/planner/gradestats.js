// Grade stats (1.8, decided 2026-12-05): your grade per class the way Canvas computes it,
// how it changed over the semester, and what you need on what's left to reach a target.
// Pure: no browser, no clock.
//
// Canvas's current grade counts graded work only. Unweighted: points earned over points
// possible. Weighted: each group's percentage, combined by group weight over the groups
// that have graded work. Drop rules aren't known here, so every result is checked against
// Canvas's own score (MATCH_POINTS) and a class that doesn't match shows nothing derived.
import { toLocalDate } from './dates.js';

export const MATCH_POINTS = 1;
export const TARGETS = [95, 90, 85, 80, 75, 70, 65, 60];

const isGraded = (i) => Number.isFinite(i.score);
// Extra credit worth 0 points still adds what you scored (Canvas counts it).
const counts = (i) => !i.task && !i.hidden && !i.excused && i.countsToGrade !== false
  && (i.points > 0 || (isGraded(i) && i.score > 0));
const pts = (i) => (i.points > 0 ? i.points : 0);

/** Percent (0-100+) from graded items, or null with nothing graded. */
function percent(list, course) {
  const graded = list.filter(isGraded);
  if (!graded.length) return null;
  if (!course.weighted) {
    const possible = graded.reduce((s, i) => s + pts(i), 0);
    if (!possible) return null;
    return (graded.reduce((s, i) => s + i.score, 0) / possible) * 100;
  }
  const groups = new Map();
  for (const i of graded) {
    const g = groups.get(i.groupId) ?? { earned: 0, possible: 0 };
    g.earned += i.score;
    g.possible += pts(i);
    groups.set(i.groupId, g);
  }
  let sum = 0;
  let weights = 0;
  for (const [id, g] of groups) {
    const w = course.groups?.[id] ?? 0;
    if (w <= 0 || !g.possible) continue;
    sum += w * (g.earned / g.possible);
    weights += w;
  }
  return weights ? (sum / weights) * 100 : null;
}

/** When a grade came back: graded date, else submitted, else due (local date). */
const gradedDay = (i) => {
  const at = i.gradedAt ?? i.submittedAt ?? i.dueAt;
  return at ? toLocalDate(at) : null;
};

/**
 * Final grade if you average `x` (0-1) on everything not graded yet: A + B*x, in percent.
 * Returns { a, b, left } where left is the number of items not graded yet.
 */
function projection(list, course) {
  const left = list.filter((i) => !isGraded(i));
  if (!course.weighted) {
    const graded = list.filter(isGraded);
    const total = list.reduce((s, i) => s + pts(i), 0);
    const earned = graded.reduce((s, i) => s + i.score, 0);
    const rest = left.reduce((s, i) => s + pts(i), 0);
    if (!total) return null;
    return { a: (earned / total) * 100, b: (rest / total) * 100, left: left.length };
  }
  const groups = new Map();
  for (const i of list) {
    const g = groups.get(i.groupId) ?? { earned: 0, possible: 0, rest: 0 };
    g.possible += pts(i);
    if (isGraded(i)) g.earned += i.score;
    else g.rest += pts(i);
    groups.set(i.groupId, g);
  }
  let a = 0;
  let b = 0;
  let weights = 0;
  for (const [id, g] of groups) {
    const w = course.groups?.[id] ?? 0;
    if (w <= 0 || !g.possible) continue;
    a += w * (g.earned / g.possible);
    b += w * (g.rest / g.possible);
    weights += w;
  }
  return weights ? { a: (a / weights) * 100, b: (b / weights) * 100, left: left.length } : null;
}

/**
 * Average you need on what's left (percent) to finish at `target` or better. Below 0:
 * you're there whatever happens; above 100: out of reach. null with nothing left.
 */
export function neededFor(p, target) {
  if (!p || !p.left || p.b <= 0) return null;
  return ((target - p.a) / p.b) * 100;
}

/** The highest target at or below your grade (what you'd keep), or the lowest one. */
export const defaultTarget = (current) => TARGETS.find((t) => t <= current) ?? TARGETS.at(-1);

/**
 * Per class with grades: { courseId, canvas, current, matches, history, projection }.
 * canvas: Canvas's own score. current: ours. matches: they agree, so the history and
 * projection can be shown. history: [{ date, percent, titles }], one point per day a
 * grade came back.
 */
export function gradeStats(items, courses, settings) {
  const all = Array.isArray(items) ? items : Object.values(items ?? {});
  const out = [];
  for (const [courseId, course] of Object.entries(courses ?? {})) {
    if (settings?.courses?.[courseId]?.include === false) continue;
    // A class with no score yet (or an advising shell) has nothing to show.
    if (!Number.isFinite(course?.score) || !Object.keys(course.groups ?? {}).length) continue;
    const list = all.filter((i) => i.courseId === courseId && counts(i));
    if (!list.some(isGraded)) continue;
    const current = percent(list, course);
    const matches = current != null && Math.abs(current - course.score) <= MATCH_POINTS;

    const byDay = new Map();
    for (const i of list.filter(isGraded)) {
      const day = gradedDay(i);
      if (day) (byDay.get(day) ?? byDay.set(day, []).get(day)).push(i);
    }
    const history = [];
    const soFar = [];
    for (const day of [...byDay.keys()].sort()) {
      soFar.push(...byDay.get(day));
      const p = percent(soFar, course);
      if (p != null) history.push({ date: day, percent: p, titles: byDay.get(day).map((i) => i.title) });
    }
    out.push({ courseId, canvas: course.score, current, matches, history, projection: projection(list, course) });
  }
  return out;
}
