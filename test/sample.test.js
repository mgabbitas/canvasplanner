process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleState } from '../src/storage/sample.js';
import { migrate } from '../src/storage/schema.js';
import { gradeStats, neededFor } from '../src/planner/gradestats.js';
import { semester } from '../src/planner/semester.js';
import { plan } from '../src/planner/plan.js';

const NOW = new Date(2026, 11, 5, 10).getTime(); // Sat Dec 5
const s = migrate(sampleState(NOW));

test('example semester: week 6 of 16 (14 plus the holidays), exams ahead, the plan has work', () => {
  assert.equal(s.demo, true);
  const sem = semester({ items: s.items, settings: s.settings, courses: s.courses, now: NOW });
  assert.equal(sem.weekNo, 6);
  assert.equal(sem.weekCount, 16); // 14 weeks of classes plus the Christmas and New Year weeks
  const holidays = Object.values(s.items).filter((i) => i.dueAt && new Date(i.dueAt) >= new Date(2026, 11, 21) && new Date(i.dueAt) < new Date(2027, 0, 4));
  assert.equal(holidays.length, 0); // nothing due over the holidays
  assert.equal(sem.weeks.flatMap((w) => w.exams).length, 6); // two are already past
  const p = plan({ items: s.items, settings: s.settings, now: NOW });
  assert.ok(p.days.length > 0);
  assert.equal(p.overdue.length, 0); // nothing overdue in the example
});

test('example semester: grades match their class scores, with a history and a target', () => {
  const stats = gradeStats(s.items, s.courses, s.settings);
  assert.equal(stats.length, 5);
  for (const c of stats) {
    assert.equal(c.matches, true, c.courseId);
    assert.ok(c.history.length >= 4, `${c.courseId}: ${c.history.length} points`);
    assert.ok(neededFor(c.projection, 80) > 0);
  }
});

test('example semester for store screenshots: a school, no demo mark', () => {
  const shots = migrate(sampleState(NOW, { forShots: true }));
  assert.equal(shots.demo, false);
  assert.equal(shots.canvas.host, 'example.instructure.com');
});
