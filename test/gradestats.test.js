process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gradeStats, neededFor, defaultTarget } from '../src/planner/gradestats.js';
import { normalizeAssignment, normalizeCourse, normalizeGroups } from '../src/sync/normalize.js';

// Real data (gitignored): assignments and grades captured on the same day.
const DUMP = new URL('./fixtures/canvas-dump-2026-12-05.json', import.meta.url);
const GRADES = new URL('./fixtures/canvas-grades-2026-12-05.json', import.meta.url);
const real = existsSync(DUMP) && existsSync(GRADES);

let n = 1;
const it = (over) => ({
  id: String(n++), courseId: '1', title: `A${n}`, points: 10, score: null, groupId: 'g', countsToGrade: true,
  excused: false, hidden: false, task: null, gradedAt: null, submittedAt: null, dueAt: '2026-10-01T05:59:00Z', ...over,
});
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);

test('unweighted: current grade, history by graded day, what you need', () => {
  const items = [
    it({ score: 9, gradedAt: '2026-09-20T18:00:00Z' }),
    it({ score: 7, gradedAt: '2026-09-20T19:00:00Z' }),
    it({ score: 10, points: 20, gradedAt: '2026-10-02T18:00:00Z' }),
    it({}), it({ points: 30 }), // 40 points left
    it({ score: 0, excused: true }), // excused: not counted
    it({ score: 5, countsToGrade: false }), // left out of the grade
  ];
  const [c] = gradeStats(items, { 1: { score: 65, weighted: false, groups: { g: 0 } } });
  near(c.current, 65); // 26 / 40
  assert.equal(c.matches, true);
  assert.deepEqual(c.history.map((h) => h.date), ['2026-09-20', '2026-10-02']);
  near(c.history[0].percent, 80);
  assert.equal(c.history[0].titles.length, 2);
  // Final = (26 + 40x) / 80. For 80%: 64 = 26 + 40x -> x = 95%.
  near(neededFor(c.projection, 80), 95);
  near(neededFor(c.projection, 30), -5); // there already
  assert.ok(neededFor(c.projection, 90) > 100); // out of reach
  assert.equal(c.projection.left, 2);
});

test('weighted: groups by weight, empty groups left out, projection across groups', () => {
  const items = [
    it({ groupId: 'labs', score: 18, points: 20 }), // labs 90%
    it({ groupId: 'labs', points: 20 }),
    it({ groupId: 'exams', score: 35, points: 50 }), // exams 70%
    it({ groupId: 'exams', points: 50 }),
    it({ groupId: 'quiz', points: 10 }), // nothing graded yet
  ];
  const course = { score: 78, weighted: true, groups: { labs: 40, exams: 60, quiz: 0 } };
  const [c] = gradeStats(items, { 1: course });
  near(c.current, 78); // (40*0.9 + 60*0.7) / 100
  // Final = labs (18 + 20x)/40 * 40 + exams (35 + 50x)/100 * 60, over 100 (quiz has 0 weight).
  // = 18 + 20x + 21 + 30x = 39 + 50x. For 80%: x = 82%.
  near(neededFor(c.projection, 80), 82);
});

test('a class that does not match Canvas (e.g. drop rules) is flagged', () => {
  const items = [it({ score: 5 }), it({ score: 10 })];
  const [c] = gradeStats(items, { 1: { score: 100, weighted: false, groups: { g: 0 } } });
  assert.equal(c.matches, false);
});

test('classes without a score, without graded work or excluded are skipped', () => {
  const items = [it({ score: 9 }), it({ courseId: '2' }), it({ courseId: '3', score: 5 })];
  const courses = { 1: { score: 90, weighted: false, groups: { g: 0 } }, 2: { score: 100, groups: { g: 0 } }, 3: { score: 50, groups: { g: 0 } }, 4: { score: null, groups: {} } };
  assert.deepEqual(gradeStats(items, courses, { courses: { 3: { include: false } } }).map((c) => c.courseId), ['1']);
});

test('nothing left to grade: no need', () => {
  const [c] = gradeStats([it({ score: 9 })], { 1: { score: 90, weighted: false, groups: { g: 0 } } });
  assert.equal(neededFor(c.projection, 80), null);
});

test('defaultTarget: keep what you have', () => {
  assert.equal(defaultTarget(93.4), 90);
  assert.equal(defaultTarget(97), 95);
  assert.equal(defaultTarget(81), 80);
  assert.equal(defaultTarget(42), 60);
});

test('zero-point extra credit adds to the grade (real CSE 110: 101.93%)', () => {
  const items = [it({ score: 10 }), it({ score: 2, points: 0 }), it({ points: 0 })];
  const [c] = gradeStats(items, { 1: { score: 120, weighted: false, groups: { g: 0 } } });
  near(c.current, 120);
  assert.equal(c.projection.left, 0); // the unscored 0-point item isn't work left
});

test('real classes: our grade matches Canvas in every class', { skip: real ? false : 'December fixtures not present' }, () => {
  const dump = JSON.parse(readFileSync(DUMP, 'utf8'));
  const grades = JSON.parse(readFileSync(GRADES, 'utf8'));
  const items = {};
  const courses = {};
  for (const { course, assignments } of dump) {
    const c = normalizeCourse(course);
    if (!c) continue;
    courses[c.id] = { ...c, groups: normalizeGroups(grades.find((g) => g.course.id === course.id)?.assignment_groups) };
    for (const a of assignments) { const i = normalizeAssignment(a, course.id); items[i.id] = i; }
  }
  const stats = gradeStats(items, courses, {});
  assert.ok(stats.length >= 5, `${stats.length} classes`);
  for (const s of stats) assert.equal(s.matches, true, `${courses[s.courseId].name}: ours ${s.current} vs Canvas ${s.canvas}`);
});
