process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchItems, SEARCH_LIMIT } from '../src/planner/search.js';
import { DEFAULT_SETTINGS, USER_FIELD_DEFAULTS } from '../src/storage/defaults.js';

const S = { ...DEFAULT_SETTINGS, courses: { 9: { include: false } } };
let n = 0;
const item = (over = {}) => ({
  ...USER_FIELD_DEFAULTS, id: String(++n), courseId: '1', title: `Homework ${n}`, type: 'upload', descriptionText: '',
  dueAt: '2026-10-07T23:59:00-06:00', unlockAt: null, canvasDone: false, canvasMissing: false, submittedAt: null, hidden: false, ...over,
});
const now = '2026-10-06T12:00:00-06:00';
const ids = (r) => r.entries.map((e) => e.id);

test('search: every word, any order, ignoring case and accents', () => {
  const a = item({ title: 'Résumé draft for Career class' });
  const b = item({ title: 'Career fair reflection' });
  const r = searchItems({ items: [a, b], settings: S, query: 'career RESUME', now });
  assert.deepEqual(ids(r), [a.id]);
  assert.equal(searchItems({ items: [a, b], settings: S, query: '   ', now }).total, 0);
});

test('search: descriptions only when asked', () => {
  const a = item({ title: 'Week 3 quiz', descriptionText: 'Covers photosynthesis' });
  assert.equal(searchItems({ items: [a], settings: S, query: 'photosynthesis', now }).total, 0);
  assert.deepEqual(ids(searchItems({ items: [a], settings: S, query: 'photosynthesis', descriptions: true, now })), [a.id]);
});

test('search: unfinished soonest first (no due date last); finished most recent first', () => {
  const later = item({ title: 'Essay B', dueAt: '2026-10-20T23:59:00-06:00' });
  const sooner = item({ title: 'Essay A', dueAt: '2026-10-08T23:59:00-06:00' });
  const none = item({ title: 'Essay notes', dueAt: null });
  const doneOld = item({ title: 'Essay old', dueAt: '2026-09-01T23:59:00-06:00', canvasDone: true });
  const doneNew = item({ title: 'Essay new', dueAt: '2026-10-01T23:59:00-06:00', manualDone: true });
  const items = [later, none, sooner, doneOld, doneNew];
  assert.deepEqual(ids(searchItems({ items, settings: S, query: 'essay', now })), [sooner.id, later.id, none.id]);
  const done = searchItems({ items, settings: S, query: 'essay', finished: true, now });
  assert.deepEqual(ids(done), [doneNew.id, doneOld.id]);
  assert.equal(done.entries[1].canUncheck, false); // submitted in Canvas
});

test('search: finds dismissed items; leaves out hidden ones and turned-off classes', () => {
  const dismissed = item({ title: 'Lab report', dismissed: true });
  const hidden = item({ title: 'Lab report old', hidden: true });
  const off = item({ title: 'Lab report other', courseId: '9' });
  assert.deepEqual(ids(searchItems({ items: [dismissed, hidden, off], settings: S, query: 'lab', now })), [dismissed.id]);
});

test('search: at most SEARCH_LIMIT entries, with the full count', () => {
  const many = Array.from({ length: SEARCH_LIMIT + 5 }, () => item({ title: 'Reading' }));
  const r = searchItems({ items: many, settings: S, query: 'reading', now });
  assert.equal(r.entries.length, SEARCH_LIMIT);
  assert.equal(r.total, SEARCH_LIMIT + 5);
});

test('search: descriptions too covers your task notes', () => {
  const t = item({ title: 'Group meeting', task: { notes: 'Bring the poster draft' } });
  assert.equal(searchItems({ items: [t], settings: S, query: 'poster', now }).total, 0);
  assert.equal(searchItems({ items: [t], settings: S, query: 'poster', descriptions: true, now }).total, 1);
});
