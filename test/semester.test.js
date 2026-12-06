process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semester, semesterEnd, termDates, isProject, semesterGrid, GRID_MAX_WEEKS } from '../src/planner/semester.js';
import { DEFAULT_SETTINGS as S, USER_FIELD_DEFAULTS } from '../src/storage/defaults.js';

const iso = (local) => {
  const [d, t = '23:59'] = local.split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const [h, min] = t.split(':').map(Number);
  return new Date(y, m - 1, day, h, min).toISOString();
};
let nextId = 1;
const mk = (over = {}) => {
  const { due, ...rest } = over;
  const id = String(nextId++);
  return {
    id, courseId: '1', title: `Item ${id}`, type: 'upload', nonSubmittable: false,
    dueAt: due === null ? null : iso(due ?? '2026-12-09'), unlockAt: null,
    lockAt: null, points: 10, canvasStatus: 'unsubmitted', canvasDone: false, submittedAt: null,
    descriptionText: '', url: null, prevDueAt: null, hidden: false,
    ...USER_FIELD_DEFAULTS, minutesOverride: 30, ...rest,
  };
};
// Fall 2026 at BYU-I, as the real data has it (UTC, like Canvas sends).
const FALL = { termStart: '2026-09-12T06:00:00Z', termEnd: '2026-12-20T07:00:00Z' };
const SAT = '2026-12-05 10:00';
const run = (items, over = {}) => semester({
  items, settings: { ...S, ...over.settings }, courses: over.courses ?? { 1: { name: 'Physics', ...FALL } },
  weekState: over.weekState ?? {}, now: iso(over.now ?? SAT),
});

test('semesterEnd: the term end, stretched by a due date a little past it', () => {
  assert.equal(semesterEnd('2026-12-20', '2026-12-17', '2026-12-05'), '2026-12-20'); // real BYU-I: days apart
  assert.equal(semesterEnd('2026-12-17', '2026-12-20', '2026-12-05'), '2026-12-20');
  assert.equal(semesterEnd('2026-12-20', '2026-12-30', '2026-12-05'), '2026-12-30'); // 10 days: still the later
  assert.equal(semesterEnd('2027-02-01', '2026-12-17', '2026-12-05'), '2027-02-01'); // early in a term: the term end
  assert.equal(semesterEnd('2027-04-10', '2027-01-25', '2027-01-06'), '2027-04-10'); // only 3 weeks published yet
  assert.equal(semesterEnd('2026-12-17', '2027-03-01', '2026-12-05'), '2026-12-17'); // a stray far-off due date: no
  assert.equal(semesterEnd(null, '2026-12-17', '2026-12-05'), '2026-12-17');
  assert.equal(semesterEnd('2026-12-20', null, '2026-12-05'), '2026-12-20');
  assert.equal(semesterEnd(null, null, '2026-12-05'), '2027-01-01'); // four weeks
});

test('termDates: planned classes only, shells without a term skipped', () => {
  const courses = {
    1: { name: 'Physics', ...FALL },
    2: { name: 'Majors', termStart: null, termEnd: null },
    3: { name: 'Block', termStart: '2026-09-12T06:00:00Z', termEnd: '2026-11-01T06:00:00Z' },
    4: { name: 'Off', termStart: '2026-01-01T07:00:00Z', termEnd: '2027-06-01T06:00:00Z' },
  };
  const settings = { ...S, courses: { 4: { include: false } } };
  assert.deepEqual(termDates(courses, settings), { start: '2026-09-12', end: '2026-12-20' });
  assert.deepEqual(termDates({}, settings), { start: null, end: null });
});

test('termDates: only classes whose term holds today (last and next term stay in storage)', () => {
  const WINTER = { termStart: '2027-01-05T07:00:00Z', termEnd: '2027-04-10T06:00:00Z' };
  const courses = { 1: { name: 'Fall class', ...FALL }, 2: { name: 'Winter class', ...WINTER } };
  assert.deepEqual(termDates(courses, S, '2026-12-05'), { start: '2026-09-12', end: '2026-12-20' });
  assert.deepEqual(termDates(courses, S, '2027-01-12'), { start: '2027-01-05', end: '2027-04-10' });
  assert.deepEqual(termDates(courses, S, '2026-12-28'), { start: null, end: null }); // the break
  const s = run([mk({ due: '2027-01-20' })], { courses, now: '2027-01-12 10:00' });
  assert.equal(s.weekNo, 2);
  assert.equal(s.weekCount, 14);
});

test('weeks from this one to the end of term, numbered from the term start', () => {
  const s = run([mk({ due: '2026-12-16' })]);
  assert.equal(s.end, '2026-12-20');
  // Weeks start Monday by default.
  assert.deepEqual(s.weeks.map((w) => w.start), ['2026-11-30', '2026-12-07', '2026-12-14']);
  assert.equal(s.weeks[0].current, true);
  assert.equal(s.weeks[2].end, '2026-12-20');
  // Term starts Sat Sep 12: week 1 is the week of Mon Sep 7. Nov 30 is week 13 of 15.
  assert.equal(s.weekNo, 13);
  assert.equal(s.weekCount, 15);
  // Sunday-start weeks.
  const sun = run([mk({ due: '2026-12-16' })], { settings: { weekStartDay: 0 } });
  assert.deepEqual(sun.weeks.map((w) => w.start), ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']);
});

test('each week: work due against the time left, exams and projects picked out', () => {
  const exam = mk({ title: 'Final Exam', due: '2026-12-16', type: 'quiz', minutesOverride: 90 });
  const project = mk({ title: 'Final project', due: '2026-12-15', minutesOverride: 60 });
  const big = mk({ title: 'Lab write-up', due: '2026-12-14', minutesOverride: 180 }); // 3 h = project
  const report = mk({ title: 'Daily Reading Report', due: '2026-12-14', minutesOverride: 120 }); // routine
  const small = mk({ due: '2026-12-15', minutesOverride: 30 });
  const done = mk({ due: '2026-12-15', canvasDone: true });
  const past = mk({ due: '2026-12-01' }); // overdue: the Catch up list, not here
  const s = run([exam, project, big, report, small, done, past]);
  const w = s.weeks.find((x) => x.start === '2026-12-14');
  assert.deepEqual(w.due.map((e) => e.id), [report.id, big.id, project.id, small.id, exam.id]);
  assert.equal(w.minutes, 90 + 60 + 180 + 120 + 30);
  assert.equal(w.capacity, 7 * 120);
  assert.equal(w.over, false);
  assert.deepEqual(w.exams.map((e) => e.id), [exam.id]);
  assert.deepEqual(w.projects.map((e) => e.id), [big.id, project.id]);
  assert.ok(!s.weeks.some((x) => x.due.some((e) => e.id === past.id)));
});

test('this week counts only the days still ahead', () => {
  const s = run([mk({ due: '2026-12-01' }), mk({ due: '2026-12-06', minutesOverride: 300 })]);
  const w = s.weeks[0]; // Mon Nov 30 - Sun Dec 6, today Sat Dec 5
  assert.equal(w.capacity, 2 * 120);
  assert.equal(w.minutes, 300);
  assert.equal(w.over, true);
});

test('days off, hours you set for a date, and excluded classes', () => {
  const settings = { blockedWeekdays: [0, 6], courses: { 2: { include: false } } };
  const weekState = { '2026-12-14': { capacity: { '2026-12-14': 30 } } };
  const s = run([mk({ due: '2026-12-15' }), mk({ due: '2026-12-15', courseId: '2' })], { settings, weekState });
  const w = s.weeks.find((x) => x.start === '2026-12-14');
  assert.equal(w.capacity, 30 + 4 * 120); // Monday's 30 m, Tue-Fri, no weekend
  assert.equal(w.due.length, 1);
});

test('in-class exams show but take no time; extra credit is no project', () => {
  const paper = mk({ title: 'Midterm exam', due: '2026-12-10', nonSubmittable: true, minutesOverride: null });
  const bonus = mk({ title: 'Extra credit project', due: '2026-12-10', minutesOverride: 200 });
  const s = run([paper, bonus]);
  const w = s.weeks.find((x) => x.start === '2026-12-07');
  assert.deepEqual(w.exams.map((e) => e.id), [paper.id]);
  assert.deepEqual(w.projects, []);
  assert.equal(w.minutes, 0); // the exam is in class, extra credit is optional
});

test('no term dates: runs to the last due date; done work still counts for the end', () => {
  const s = run([mk({ due: '2026-12-09' }), mk({ due: '2027-01-12', canvasDone: true })], { courses: { 1: { name: 'Physics' } } });
  assert.equal(s.end, '2027-01-12');
  assert.equal(s.weekNo, null);
  assert.equal(s.weekCount, null);
  assert.equal(s.weeks.at(-1).start, '2027-01-11');
});

test('isProject: by title or size, never an exam', () => {
  const e = (title, minutes) => ({ item: mk({ title }), minutes });
  assert.equal(isProject(e('Research paper', 45)), true);
  assert.equal(isProject(e('Group presentation', 30)), true);
  assert.equal(isProject(e('Reading quiz', 180)), true);
  assert.equal(isProject(e('Reading quiz', 120)), false); // the default rules' 2 h isn't big
  assert.equal(isProject(e('Week 04 Report: Prompts', 120)), false);
  assert.equal(isProject(e('Midterm exam', 180)), false);
  assert.equal(isProject(e('Papers please', 20)), true); // plural counts
  assert.equal(isProject(e('Wallpaper', 20)), false);
});

const grid = (items, over = {}) => semesterGrid({
  items, settings: { ...S, ...over.settings }, courses: over.courses ?? { 1: { name: 'Physics', ...FALL } },
  weekState: {}, now: iso(over.now ?? SAT),
});

test('semesterGrid: the whole term, week columns, past work and exams kept', () => {
  const g = grid([
    mk({ title: 'Midterm Exam', due: '2026-10-21', canvasDone: true, canvasStatus: 'graded' }),
    mk({ title: 'Final Exam', due: '2026-12-16' }),
    mk({ title: 'Lab 1', due: '2026-12-16', minutesOverride: 45 }),
    mk({ title: 'Lab 2', due: '2026-12-16', minutesOverride: 30, hidden: true }),
  ]);
  const days = g.weeks.flatMap((w) => w.days);
  assert.ok(g.weeks.every((w) => w.days.length === 7));
  assert.equal(days[0].date <= '2026-09-12', true);
  assert.ok(days.find((d) => d.date === '2026-09-11')?.out ?? true);
  assert.equal(days.find((d) => d.date === '2026-09-12').out, false);
  assert.equal(days.find((d) => d.date === '2026-12-21')?.out ?? true, true);
  const mid = days.find((d) => d.date === '2026-10-21');
  assert.equal(mid.past, true);
  assert.deepEqual(mid.exams.map((e) => e.item.title), ['Midterm Exam']);
  const fin = days.find((d) => d.date === '2026-12-16');
  assert.deepEqual(fin.exams.map((e) => e.item.title), ['Final Exam']);
  assert.equal(fin.minutes, 30 + 45); // the hidden lab doesn't count
  assert.equal(days.filter((d) => d.today).length, 1);
  assert.equal(days.find((d) => d.today).date, '2026-12-05');
});

test('semesterGrid: no term dates starts at this week; a huge span is capped', () => {
  const g = grid([mk({ due: '2026-12-20' })], { courses: { 1: { name: 'X' } } });
  assert.equal(g.weeks[0].days.some((d) => d.today), true);
  const long = grid([mk({ due: '2027-06-01' })], {
    courses: { 1: { name: 'X', termStart: '2026-01-05T07:00:00Z', termEnd: '2027-06-01T06:00:00Z' } },
  });
  assert.equal(long.weeks.length, GRID_MAX_WEEKS);
  assert.ok(long.weeks.flatMap((w) => w.days).some((d) => d.today));
});
