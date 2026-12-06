// An example semester with made-up classes (1.8): "See an example semester" on the welcome
// card, and the store screenshots. Built as Canvas would send it, then put through the
// real sync code, so it behaves like real data. Pure: dates come from `now`.
import { normalizeAssignment, normalizeCourse } from '../sync/normalize.js';
import { mergeCourse } from './merge.js';
import { addDays, planningWeek, toLocalDate } from '../planner/dates.js';
import { gradeStats } from '../planner/gradestats.js';
import { estimate } from '../planner/estimate.js';
import { DEFAULT_SETTINGS } from './defaults.js';

export const SAMPLE_HOST = 'example.instructure.com';
const TERM_WEEKS = 14;
const WEEKS_DONE = 5; // this is week 6

const COURSES = {
  9101: { name: 'BIO 101: Principles of Biology', weighted: true, groups: { 1: 30, 2: 20, 3: 50 } },
  9102: { name: 'MATH 221: Statistics', weighted: false, groups: { 4: 0 } },
  9103: { name: 'ENG 150: Writing and Reasoning', weighted: false, groups: { 5: 0 } },
  9104: { name: 'HIST 201: United States History', weighted: false, groups: { 6: 0 } },
  9105: { name: 'CS 124: Intro to Programming', weighted: false, groups: { 7: 0 } },
};

// Every week: [course, title (N = week), submission type, weekday due (0 = Mon), points, group].
const WEEKLY = [
  [9101, 'Reading quiz: Chapter N', 'online_quiz', 1, 10, 2],
  [9101, 'Lab N report', 'online_upload', 4, 25, 1],
  [9102, 'Problem set N', 'online_upload', 2, 20, 4],
  [9102, 'Quiz N', 'online_quiz', 4, 15, 4],
  [9103, 'Discussion: week N prompt', 'discussion_topic', 3, 10, 5],
  [9104, 'Primary source response N', 'online_upload', 3, 20, 6],
  [9105, 'Prepare: lesson N', 'online_quiz', 0, 5, 7],
  [9105, 'Programming assignment N', 'online_upload', 5, 40, 7],
];
// The big things: [course, title, type, week (1 = first), weekday, points, group].
const BIG = [
  [9101, 'Exam 1', 'online_quiz', 4, 3, 100, 3],
  [9103, 'Essay 1: personal narrative', 'online_upload', 3, 4, 50, 5],
  [9103, 'Essay 2: argument draft', 'online_upload', 6, 4, 50, 5],
  [9104, 'Midterm exam', 'online_quiz', 7, 3, 100, 6],
  [9102, 'Midterm exam', 'online_quiz', 8, 2, 100, 4],
  [9101, 'Exam 2', 'online_quiz', 10, 3, 100, 3],
  [9104, 'Group presentation', 'online_upload', 11, 1, 60, 6],
  [9103, 'Research paper', 'online_upload', 12, 4, 100, 5],
  [9105, 'Final project', 'online_upload', 13, 4, 150, 7],
  [9101, 'Final exam', 'online_quiz', 14, 2, 150, 3],
  [9102, 'Final exam', 'online_quiz', 14, 3, 150, 4],
  [9104, 'Final exam', 'online_quiz', 14, 1, 100, 6],
];

const daysLeft = (from, to) => Math.max(0, Math.round((Date.parse(`${to}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / 864e5) + 1);

/** A steady pseudo-random 0-1 from a number (same data every time). */
const rand = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The example semester as stored state (before migrate). `demo` marks it, so the first
 * real school or sync replaces it. `forShots` leaves the mark off (store screenshots).
 */
export function sampleState(now, { forShots = false } = {}) {
  const today = toLocalDate(now);
  const monday = planningWeek(today, { weekStartDay: 1, targetDay: 3 }).start;
  // The term's weeks, skipping the Christmas and New Year weeks (nothing due over the
  // holidays), except this week, which is always week 6.
  const holiday = (start) => [0, 1, 2, 3, 4, 5, 6].some((k) => /-(12-25|01-01)$/.test(addDays(start, k)));
  const weeks = [monday];
  for (let w = monday; weeks.length <= WEEKS_DONE;) { w = addDays(w, -7); if (!holiday(w)) weeks.unshift(w); }
  for (let w = monday; weeks.length < TERM_WEEKS;) { w = addDays(w, 7); if (!holiday(w)) weeks.push(w); }
  const weekStart = (w) => weeks[w - 1]; // term week (1 = first) -> its Monday
  const week1 = weeks[0];
  const termStart = week1;
  const termEnd = addDays(weeks.at(-1), 6);
  const at = (date, h, m) => {
    const [y, mo, d] = date.split('-').map(Number);
    return new Date(y, mo - 1, d, h, m).toISOString();
  };

  // Past the target day (Wednesday), all of this week is done, so the streak holds.
  const pastTarget = today > addDays(monday, 2);
  let nextId = 70000;
  const byCourse = {};
  const add = (courseId, title, type, date, points, group, bigScore = null) => {
    const id = nextId++;
    const due = at(date, 23, 59);
    // A student on track: past work went in by Tuesday of its week (or its due day, if
    // sooner), so the week streak counts; some of this week's is already done early.
    const weekStart = planningWeek(date, { weekStartDay: 1, targetDay: 3 }).start;
    const early = weekStart === monday && date >= today && pastTarget;
    const done = date < today || early;
    // Earlier in the term, Wednesday (still the target day): finishing earlier lately
    // shows as a trend on Stats.
    const by = addDays(weekStart, weekStart >= addDays(monday, -21) ? 1 : 2);
    const submittedOn = early && !pastTarget
      ? (addDays(today, -1) >= monday ? addDays(today, -1) : today)
      : (date < by ? date : by);
    const submitted = done ? at(submittedOn, early && submittedOn === today ? 8 : 18, 30) : null;
    const share = bigScore ?? (0.8 + rand(id + 7) * 0.2); // (bigScore null for weekly work)
    const graded = done && date < addDays(today, -2);
    (byCourse[courseId] ??= []).push({
      id, name: title, submission_types: [type], points_possible: points, assignment_group_id: group,
      // Exams open five days ahead, like an online exam window.
      due_at: due, unlock_at: /exam/i.test(title) ? at(addDays(date, -5), 8, 0) : null, lock_at: null, html_url: null, description: '',
      submission: done
        ? { workflow_state: graded ? 'graded' : 'submitted', submitted_at: submitted, score: graded ? Math.round(points * share * 2) / 2 : null, graded_at: graded ? at(addDays(date, 2), 10, 0) : null }
        : { workflow_state: 'unsubmitted' },
    });
  };
  for (let w = 1; w <= TERM_WEEKS; w++) {
    const start = weekStart(w);
    for (const [c, title, type, day, pts, group] of WEEKLY) add(c, title.replace('N', String(w)), type, addDays(start, day), pts, group);
  }
  for (const [c, title, type, w, day, pts, group] of BIG) add(c, title, type, addDays(weekStart(w), day), pts, group, c === 9101 ? 0.84 : 0.9);

  let items = {};
  const courses = {};
  for (const [id, c] of Object.entries(COURSES)) {
    const course = normalizeCourse({ id: Number(id), name: c.name, apply_assignment_group_weights: c.weighted, term: { start_at: at(termStart, 0, 0), end_at: at(termEnd, 23, 0) } });
    items = mergeCourse(items, id, (byCourse[id] ?? []).map((a) => normalizeAssignment(a, id)));
    courses[id] = { name: course.name, weighted: course.weighted, score: null, termStart: course.termStart, termEnd: course.termEnd, groups: c.groups };
  }
  // Before the target day: what's left this week fits the time left until then (default
  // hours, a little to spare); the rest was finished early, yesterday or this morning.
  const target = addDays(monday, 2);
  if (!pastTarget) {
    const budget = daysLeft(today, target) * 120 - 20;
    let used = 0;
    const thisWeek = Object.values(items)
      .filter((i) => !i.canvasDone && i.dueAt && toLocalDate(i.dueAt) <= addDays(monday, 6))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    for (const i of thisWeek) {
      const m = estimate(i, DEFAULT_SETTINGS).minutes;
      if (m <= 90 && used + m <= budget) { used += m; continue; } // nothing too big for one evening
      const on = addDays(today, -1) >= monday ? addDays(today, -1) : today;
      Object.assign(i, { canvasDone: true, canvasStatus: 'submitted', submittedAt: at(on, on === today ? 8 : 18, 30) });
    }
  }

  // Past the target day the week is done, so today would be empty: like a student who's
  // ahead, a few of next week's smaller items are already pulled into today.
  if (pastTarget) {
    let room = 150; // under the default 3 h pull limit
    const nextWeek = Object.values(items)
      .filter((i) => !i.canvasDone && i.dueAt && toLocalDate(i.dueAt) > addDays(monday, 6) && toLocalDate(i.dueAt) <= addDays(monday, 13) && !/exam/i.test(i.title))
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    for (const i of nextWeek) {
      const m = estimate(i, DEFAULT_SETTINGS).minutes;
      if (m > 60 || m > room) continue;
      i.pulledIn = true;
      room -= m;
      if (room < 20) break;
    }
  }

  // Class scores as Canvas would compute them (so grade stats match).
  for (const s of gradeStats(items, Object.fromEntries(Object.entries(courses).map(([id, c]) => [id, { ...c, score: 0 }])))) {
    courses[s.courseId].score = Math.round(s.current * 100) / 100;
  }

  // Logged times on finished work, so Stats has something to show.
  const minutesFor = { quiz: [15, 20, 25], upload: [40, 55, 70, 35], discussion: [30, 25] };
  let n = 0;
  for (const item of Object.values(items)) {
    if (!item.canvasDone || !item.submittedAt) continue;
    const opts = minutesFor[item.type] ?? [30];
    item.log = { minutes: opts[n % opts.length], difficulty: 1 + ((n * 3) % 5), finishedOn: toLocalDate(item.submittedAt) };
    n++;
  }
  // Recent days on plan, for the streaks.
  const dayLog = {};
  for (let i = 1; i <= 16; i++) dayLog[addDays(today, -i)] = { left: [] };

  return {
    items, courses, dayLog,
    canvas: { host: forShots ? SAMPLE_HOST : null },
    meta: { lastSyncAt: new Date(new Date(now).getTime() - 20 * 60_000).toISOString(), lastError: null },
    demo: !forShots,
  };
}
