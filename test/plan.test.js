process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, planNextWeek, classEntries, checkOffPatch } from '../src/planner/plan.js';
import { DEFAULT_SETTINGS as S, USER_FIELD_DEFAULTS } from '../src/storage/defaults.js';
import { normalizeAssignment } from '../src/sync/normalize.js';
import { mergeCourse } from '../src/storage/merge.js';
import { fixture, needsFixture, findRaw } from './helpers.js';

// Local 'YYYY-MM-DD HH:MM' -> UTC ISO, the way Canvas sends it.
const iso = (local) => {
  const [d, t = '23:59'] = local.split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const [h, min] = t.split(':').map(Number);
  return new Date(y, m - 1, day, h, min).toISOString();
};

let nextId = 1;
const mk = (over = {}) => {
  const { due, unlock, ...rest } = over;
  const id = String(nextId++);
  return {
    id, courseId: '1', title: `Item ${id.padStart(3, '0')}`, type: 'upload', nonSubmittable: false,
    dueAt: due === null ? null : iso(due ?? '2026-10-03'), unlockAt: unlock ? iso(unlock) : null,
    lockAt: null, points: 100, canvasStatus: 'unsubmitted', canvasDone: false, submittedAt: null,
    descriptionText: '', url: null, prevDueAt: null, hidden: false,
    ...USER_FIELD_DEFAULTS, minutesOverride: 20, ...rest,
  };
};
const many = (n, over) => Array.from({ length: n }, () => mk(over));

const MON = '2026-09-28 08:00';
const run = (items, over = {}) =>
  plan({ items, settings: { ...S, ...over.settings }, weekState: over.weekState ?? {}, now: iso(over.now ?? MON) });
const placedOn = (p) => Object.fromEntries(p.days.map((d) => [d.date, d.items.map((e) => e.id)]));
const dateOf = (p, id) => p.days.find((d) => d.items.some((e) => e.id === id))?.date ?? null;

test('scenario 1: sixteen items due Saturday are spread within capacity by Wednesday', () => {
  const p = run(many(16, { due: '2026-10-03 23:59', minutesOverride: 20 })); // 16 x 20 min
  assert.equal(p.week.cutoff, '2026-09-30');
  assert.deepEqual(p.days.map((d) => [d.date, d.load]), [
    ['2026-09-28', 120], ['2026-09-29', 120], ['2026-09-30', 80],
  ]);
  assert.equal(p.overflow.length, 0);
  assert.ok(p.days.every((d) => !d.over));
});

test('scenario 2: overflow appears, then Add a day resolves it', () => {
  const items = many(7, { due: '2026-10-03', minutesOverride: 45 }); // 7 x 45 min, 2 fit per day
  const before = run(items);
  assert.equal(before.overflow.length, 1);
  assert.equal(before.overflowMinutes, 45);
  assert.equal(before.week.canAddDay, true);

  const after = run(items, { weekState: { '2026-09-28': { extraDays: 1 } } });
  assert.equal(after.week.cutoff, '2026-10-01');
  assert.equal(after.overflow.length, 0);
  assert.equal(after.days.at(-1).date, '2026-10-01');
  assert.equal(after.week.canRemoveDay, true);

  // Can't go past the end of the planning week.
  const max = run(items, { weekState: { '2026-09-28': { extraDays: 9 } } });
  assert.equal(max.week.cutoff, '2026-10-04');
  assert.equal(max.week.canAddDay, false);
});

test('past the target day, work pulled in from next week is ahead, not behind', () => {
  const items = [mk({ due: '2026-10-03', minutesOverride: 30 }), mk({ due: '2026-10-06', minutesOverride: 30, pulledIn: true })];
  const p = run(items, { now: '2026-10-01 09:00' }); // Thursday, target Wednesday
  const all = p.days.flatMap((d) => d.items);
  assert.equal(all.find((e) => e.pulledIn).behind, false);
  assert.equal(all.find((e) => !e.pulledIn).behind, true);
});

test('scenario 3: Wednesday passed, items flagged behind and scheduled ASAP', () => {
  const items = many(10, { due: '2026-10-03', minutesOverride: 45 });
  const p = run(items, { now: '2026-10-01 09:00' }); // Thursday
  assert.equal(p.behind, true);
  // 2 fit per day; the 4 left over still have to be done by Saturday, so they go on the
  // least-full days anyway, flagged tight.
  assert.deepEqual(p.days.map((d) => [d.date, d.items.length]), [
    ['2026-10-01', 4], ['2026-10-02', 3], ['2026-10-03', 3],
  ]);
  assert.ok(p.days.flatMap((d) => d.items).every((e) => e.behind));
  assert.equal(p.atRisk.length, 4);
  assert.ok(p.atRisk.every((e) => e.tight && e.date));
  assert.equal(p.overflow.length, 0);
});

test('scenario 4: a locked item is never scheduled before its unlock date', () => {
  const opensWed = mk({ due: '2026-10-03', unlock: '2026-09-30 00:00' });
  const opensThu = mk({ due: '2026-10-03', unlock: '2026-10-01 00:00' });
  const p = run([opensWed, opensThu]);
  assert.equal(dateOf(p, opensWed.id), '2026-09-30');
  // Unlocks after the cutoff: window is unlock date through due date.
  assert.equal(dateOf(p, opensThu.id), '2026-10-01');
  assert.equal(p.days.find((d) => d.date === '2026-10-01').items[0].notOpenYet, true);
});

test('scenario 5: graded with null submitted_at is done, not planned', () => {
  const graded = mk({ canvasStatus: 'graded', canvasDone: true, submittedAt: null });
  const p = run([graded]);
  assert.equal(p.days.flatMap((d) => d.items).length, 0);
  assert.deepEqual(p.done.map((e) => [e.id, e.canUncheck]), [[graded.id, false]]);
});

test('scenario 6: DST change on 1 Nov 2026', () => {
  // Week of Mon 26 Oct. Clocks fall back at 2 AM Sunday 1 Nov.
  const evalItem = mk({
    dueAt: '2026-11-02T06:59:59Z', // 11:59:59 PM Sun 1 Nov MST
    unlockAt: '2026-10-26T06:00:00Z', // 12:00 AM Mon 26 Oct MDT
    minutesOverride: 5,
  });
  const lateOpen = mk({ due: '2026-11-01 23:59', unlock: '2026-10-31 00:00' });
  const p = run([evalItem, lateOpen], { now: '2026-10-26 10:00' });
  assert.equal(p.week.start, '2026-10-26');
  assert.equal(p.week.end, '2026-11-01');
  assert.equal(dateOf(p, evalItem.id), '2026-10-26');
  assert.equal(dateOf(p, lateOpen.id), '2026-10-31');

  // Behind plan on Sunday 1 Nov itself: still schedulable that day.
  const sun = run([evalItem], { now: '2026-11-01 20:00' });
  assert.equal(sun.week.start, '2026-10-26');
  assert.equal(dateOf(sun, evalItem.id), '2026-11-01');
  assert.equal(sun.overdue.length, 0);

  // Monday 2 Nov is a new week; the item is no longer in scope.
  assert.equal(run([evalItem], { now: '2026-11-02 08:00' }).week.start, '2026-11-02');
});

test('scenario 7a: blocked weekday is never used', () => {
  const p = run(many(3, { minutesOverride: 120 }), { settings: { blockedWeekdays: [2] } }); // no Tuesdays
  assert.deepEqual(placedOn(p)['2026-09-29'], []);
  assert.equal(p.days.find((d) => d.date === '2026-09-29').blocked, true);
  assert.equal(p.overflow.length, 1);
});

test('scenario 7b: oversized item goes on an empty day, flagged over capacity', () => {
  const big = mk({ descriptionText: 'It should take about 3 hours.', minutesOverride: null });
  const small = mk({ minutesOverride: 20 });
  const p = run([big, small]);
  const mon = p.days[0];
  assert.deepEqual(mon.items.map((e) => e.id), [big.id]);
  assert.equal(mon.load, 180);
  assert.equal(mon.over, true);
  assert.equal(dateOf(p, small.id), '2026-09-29');
});

test('scenario 7c: pinned item sits on its due date and counts toward load', () => {
  const pinned = mk({ due: '2026-09-30', pinned: true, minutesOverride: 120 });
  const other = mk({ due: '2026-09-30', minutesOverride: 20 });
  const p = run([pinned, other]);
  assert.equal(dateOf(p, pinned.id), '2026-09-30');
  assert.equal(dateOf(p, other.id), '2026-09-28');
  // Wed is full with the pinned 120 min. More days can't help something due Wed, so it
  // isn't "won't fit" (Add a day): it goes on Wed anyway, over its hours, flagged.
  const squeezed = mk({ due: '2026-09-30', minutesOverride: 20 });
  const tight = run([pinned, squeezed], { now: '2026-09-30 08:00' });
  assert.equal(tight.overflow.length, 0);
  assert.deepEqual(tight.atRisk.map((e) => e.id), [squeezed.id]);
  assert.equal(dateOf(tight, squeezed.id), '2026-09-30');
  assert.equal(tight.days[0].over, true);
});

test('scenario 8: pull next week, by day and by amount', () => {
  const doneThisWeek = mk({ canvasDone: true, canvasStatus: 'submitted' });
  const monA = mk({ due: '2026-10-05', minutesOverride: 45 });
  const monB = mk({ due: '2026-10-05', minutesOverride: 5 });
  const tue = mk({ due: '2026-10-06', minutesOverride: 20 });
  const locked = mk({ due: '2026-10-07', unlock: '2026-10-05 00:00', minutesOverride: 20 });
  const items = [doneThisWeek, monA, monB, tue, locked];

  const p = run(items);
  assert.equal(p.pull.enabled, true);
  assert.equal(p.pull.nextDay.date, '2026-10-05');
  assert.deepEqual(p.pull.nextDay.entries.map((e) => e.id), [monB.id, monA.id]);
  // Budgets: earliest due first, ties smallest first, stop at the first that doesn't fit.
  assert.deepEqual(p.pull.byAmount[15].map((e) => e.id), [monB.id]); // 5
  assert.deepEqual(p.pull.byAmount[30].map((e) => e.id), [monB.id]); // 5, then 45 doesn't fit 30
  assert.deepEqual(p.pull.byAmount[120].map((e) => e.id), [monB.id, monA.id, tue.id, locked.id]); // 5+45+20+20

  // Gate: undone work this week disables it unless the setting is off.
  const busy = [...items, mk()];
  assert.equal(run(busy).pull.enabled, false);
  assert.equal(run(busy, { settings: { gatePullOnCompletion: false } }).pull.enabled, true);

  // Pulled items are planned by the same algorithm; not-yet-open ones are marked.
  const pulled = [doneThisWeek, monA, monB, { ...tue, pulledIn: true }, { ...locked, pulledIn: true }];
  const q = run(pulled);
  assert.equal(dateOf(q, tue.id), '2026-09-28');
  // Opens Mon 5 Oct, after the cutoff: window is unlock date through due date.
  assert.equal(dateOf(q, locked.id), '2026-10-05');
  assert.equal(q.days.at(-1).items[0].notOpenYet, true);
  assert.equal(q.pull.nextDay.date, '2026-10-05');
});

test('per-date capacity override: smaller day, day off, and unblocking a blocked weekday', () => {
  const items = many(6, { due: '2026-10-03', minutesOverride: 20 }); // 6 x 20 min
  const weekState = { '2026-09-28': { extraDays: 0, capacity: { '2026-09-28': 40, '2026-09-29': 0 } } };
  const p = run(items, { weekState });
  assert.deepEqual(p.days.map((d) => [d.date, d.load, d.capacity, d.capacityOverridden, d.blocked]), [
    ['2026-09-28', 40, 40, true, false],
    ['2026-09-29', 0, 0, true, true], // day off
    ['2026-09-30', 80, 120, false, false],
  ]);
  assert.equal(p.days[0].defaultCapacity, 120);
  // Tuesday is a blocked weekday, but an explicit override for that date wins.
  const q = run(many(9, { due: '2026-10-03', minutesOverride: 20 }), { settings: { blockedWeekdays: [2] }, weekState: { '2026-09-28': { capacity: { '2026-09-29': 60 } } } });
  assert.equal(q.days[1].load, 60);
  // Forecast "over" uses the same capacity.
  const f = run(many(3, { due: '2026-09-29', minutesOverride: 20 }), { weekState });
  assert.equal(f.forecast[1].over, true);
});

test('overdue items wait on the Catch up page; Do today puts them on today', () => {
  const late = mk({ due: '2026-09-29', minutesOverride: 20 });
  const p = run([late], { now: '2026-09-30 08:00' });
  assert.deepEqual(p.overdue.map((e) => e.id), [late.id]);
  assert.equal(p.catchUp.waitingMinutes, 20);
  assert.equal(p.catchUp.count, 1);
  assert.equal(dateOf(p, late.id), null);
  assert.equal(p.overdue[0].doToday, false);
  const picked = run([{ ...late, plannedOn: '2026-09-30' }], { now: '2026-09-30 08:00' });
  assert.equal(dateOf(picked, late.id), '2026-09-30');
  assert.equal(picked.overdue[0].doToday, true);
  // Picked yesterday and not done: back on the Catch up page, not on today.
  assert.equal(dateOf(run([{ ...late, plannedOn: '2026-09-30' }], { now: '2026-10-01 08:00' }), late.id), null);
});

test('Catch up order: biggest share of the grade, then quickest', () => {
  const big = mk({ due: '2026-09-25', minutesOverride: 90 });
  const quick = mk({ due: '2026-09-25', minutesOverride: 10 });
  const slow = mk({ due: '2026-09-24', minutesOverride: 60 });
  const p = plan({ items: [slow, quick, big], settings: S, now: iso(MON), shares: { [big.id]: 0.1 } });
  assert.deepEqual(p.overdue.map((e) => e.id), [big.id, quick.id, slow.id]);
});

test('overdue items from earlier weeks carry over until done or dismissed', () => {
  const lastWeek = mk({ due: '2026-09-24', minutesOverride: 20 });
  const p = run([lastWeek]);
  assert.deepEqual(p.overdue.map((e) => e.id), [lastWeek.id]);
  assert.equal(p.pull.enabled, false); // still undone, so the gate stays closed
  assert.equal(run([{ ...lastWeek, dismissed: true }]).overdue.length, 0);
  assert.equal(run([{ ...lastWeek, manualDone: true }]).overdue.length, 0);
});

test('due before 5 PM must be done the day before', () => {
  const morning = mk({ due: '2026-10-01 09:00', minutesOverride: 20 });
  const p = run([...many(6, { due: '2026-09-29' }), morning], { now: '2026-09-29 08:00' });
  // Tue is full (6 x 20), Wed is the last day for a 9 AM Thursday item.
  assert.equal(dateOf(p, morning.id), '2026-09-30');
  // On Thursday at 8 AM it can still be done that morning, and isn't overdue.
  const thu = run([morning], { now: '2026-10-01 08:00' });
  assert.equal(dateOf(thu, morning.id), '2026-10-01');
  assert.equal(thu.overdue.length, 0);
});

test('filters: no due date, dismissed, hidden, excluded course, non-submittable', () => {
  const noDue = mk({ due: null });
  const items = [
    noDue,
    mk({ dismissed: true }),
    mk({ hidden: true }),
    mk({ courseId: '2' }),
    mk({ nonSubmittable: true }),
  ];
  const p = run(items, { settings: { courses: { 2: { include: false } } } });
  assert.deepEqual(p.noDueDate.map((e) => e.id), [noDue.id]);
  assert.deepEqual(p.days.flatMap((d) => d.items).map((e) => e.item.nonSubmittable), [true]);
  const off = run(items, { settings: { includeNonSubmittable: false, courses: { 2: { include: false } } } });
  assert.equal(off.days.flatMap((d) => d.items).length, 0);
  assert.ok(p.forecast.every((f) => f.count === (f.date === '2026-10-03' ? 1 : 0)));
});

test('forecast: 14 days of due load, including items not open yet', () => {
  const p = run([
    ...many(7, { due: '2026-10-03', minutesOverride: 20 }),
    mk({ due: '2026-10-05', unlock: '2026-10-04 00:00', minutesOverride: 5 }),
  ]);
  assert.equal(p.forecast.length, 14);
  assert.equal(p.forecast[0].date, '2026-09-28');
  assert.equal(p.forecast.at(-1).date, '2026-10-11');
  const sat = p.forecast.find((f) => f.date === '2026-10-03');
  assert.deepEqual(sat, { date: '2026-10-03', count: 7, minutes: 140, over: true });
  assert.equal(p.forecast.find((f) => f.date === '2026-10-05').count, 1);
});

test('fixture: plan invariants hold on real data', needsFixture, () => {
  let items = {};
  for (const c of fixture) {
    items = mergeCourse(items, c.course.id, c.assignments.map((a) => normalizeAssignment(a, c.course.id)));
  }
  for (const now of ['2026-09-28 08:00', '2026-09-30 12:00', '2026-10-02 18:00', '2026-10-29 07:00']) {
    const p = plan({ items, settings: S, weekState: {}, now: iso(now) });
    for (const day of p.days) {
      for (const e of day.items) {
        assert.ok(day.date >= p.today, `${e.item.title} scheduled in the past`);
        if (!e.overdue && !e.pinned) {
          assert.ok(!e.unlockDate || day.date >= e.unlockDate, `${e.item.title} before unlock`);
          assert.ok(day.date <= e.lastDay, `${e.item.title} after its due date`);
        }
        assert.ok(!e.item.canvasDone);
      }
      if (day.items.length > 1) assert.ok(!day.over || day.items.some((e) => e.overdue || e.pinned || e.tight));
    }
  }
  // The W07 evaluation across the DST change comes from real data.
  const { raw, courseId } = findRaw('W07 Evaluation');
  const w07 = mergeCourse({}, courseId, [normalizeAssignment(raw, courseId)]);
  const p = plan({ items: w07, settings: S, weekState: {}, now: iso('2026-10-26 10:00') });
  assert.equal(p.days[0].items[0]?.item.title, 'W07 Evaluation');
});

test('next week: projected plan leaves out this week and pulled items', async () => {
  const { planNextWeek } = await import('../src/planner/plan.js');
  const thisWeek = mk({ due: '2026-10-02' });
  const overdue = mk({ due: '2026-09-20' });
  const pulled = mk({ due: '2026-10-06', pulledIn: true });
  const monday = mk({ due: '2026-10-05', minutesOverride: 45 });
  const saturday = many(8, { due: '2026-10-10', minutesOverride: 45 });
  const opensThu = mk({ due: '2026-10-10', unlock: '2026-10-08 00:00', minutesOverride: 5 });
  const items = [thisWeek, overdue, pulled, monday, ...saturday, opensThu];
  // Next week's own state: one added day and a light Tuesday.
  const weekState = { '2026-10-05': { extraDays: 1, capacity: { '2026-10-06': 45 } } };

  const p = planNextWeek({ items, settings: S, weekState, now: iso('2026-09-30 08:00') });
  assert.equal(p.today, '2026-10-05');
  assert.equal(p.week.start, '2026-10-05');
  assert.equal(p.week.cutoff, '2026-10-08'); // Wednesday + 1 added day
  assert.equal(p.behind, false);
  assert.equal(p.overdue.length, 0);
  const ids = p.days.flatMap((d) => d.items.map((e) => e.id));
  for (const left of [thisWeek, overdue, pulled]) assert.ok(!ids.includes(left.id));
  assert.equal(dateOf(p, monday.id), '2026-10-05');
  assert.equal(p.days[1].capacity, 45);
  assert.equal(p.days[1].capacityOverridden, true);
  // Opens Thursday: never placed before then.
  assert.equal(dateOf(p, opensThu.id), '2026-10-08');
  assert.equal(p.days.find((d) => d.date === '2026-10-08').items.find((e) => e.id === opensThu.id).notOpenYet, true);
  // Every remaining next-week item is either placed by the cutoff or reported as overflow.
  const placed = p.days.reduce((s, d) => s + d.items.length, 0);
  assert.equal(placed + p.overflow.length, 10);
});

test('dismissed items are listed so they can be restored', () => {
  const gone = mk({ due: '2026-09-20', dismissed: true });
  const p = run([gone, mk({ dismissed: true, canvasDone: true })]);
  assert.deepEqual(p.dismissed.map((e) => e.id), [gone.id]);
});

test('in-class activity: on its class day, 0 minutes, past ones drop off', () => {
  const teach = mk({ due: '2026-09-30 09:00', inClass: true, minutesOverride: null });
  const pastTeach = mk({ due: '2026-09-21 09:00', inClass: true, minutesOverride: null });
  const homework = many(6, { due: '2026-10-03', minutesOverride: 20 });
  const p = run([teach, pastTeach, ...homework]);
  // Placed on the class day itself (not the day before, unlike homework due at 9 AM).
  assert.equal(dateOf(p, teach.id), '2026-09-30');
  const wed = p.days.find((d) => d.date === '2026-09-30');
  assert.equal(wed.items.find((e) => e.id === teach.id).minutes, 0);
  assert.equal(p.days[0].load, 120); // homework still fills Monday as before
  assert.equal(dateOf(p, pastTeach.id), null);
  assert.equal(p.overdue.length, 0);
  assert.equal(p.forecast.find((f) => f.date === '2026-09-30').count, 0);
});

test('in-class by rule, and an item override beats the rule', () => {
  const settings = { estimateRules: [{ courseId: null, type: null, keyword: 'teach', size: null, minutes: null, inClass: true }] };
  const teach = mk({ title: 'W03 Day 1 Teach', due: '2026-09-30', minutesOverride: null });
  const p = run([teach], { settings });
  assert.equal(p.days.find((d) => d.date === '2026-09-30').items[0].inClass, true);
  const overridden = run([{ ...teach, minutesOverride: 30 }], { settings });
  assert.equal(dateOf(overridden, teach.id), '2026-09-28'); // planned as homework again
});

test('pull gate: pulled items do not re-close it; cap limits unfinished pulled work', async () => {
  const { canPullItem } = await import('../src/planner/plan.js');
  const doneThisWeek = mk({ canvasDone: true });
  const next = [
    mk({ due: '2026-10-05', minutesOverride: 60 }),
    mk({ due: '2026-10-05', minutesOverride: 90 }),
    mk({ due: '2026-10-06', minutesOverride: 45 }),
    mk({ due: '2026-10-07', minutesOverride: 240 }),
  ];
  const settings = { pullCapMinutes: 180 };
  // Nothing pulled yet: unlocked, full 3h available, Monday's 2h 30m fits.
  const a = run([doneThisWeek, ...next], { settings });
  assert.equal(a.pull.enabled, true);
  assert.equal(a.pull.remainingMinutes, 180);
  assert.equal(a.pull.nextDay.fits, true);
  assert.equal(canPullItem(a.pull, 240), true); // a single big item when nothing is pulled

  // Pulled Monday's 2h 30m: still unlocked (pulled work doesn't close the gate), 30m left.
  const pulled = [doneThisWeek, { ...next[0], pulledIn: true }, { ...next[1], pulledIn: true }, next[2], next[3]];
  const b = run(pulled, { settings });
  assert.equal(b.pull.enabled, true);
  assert.equal(b.pull.pulledMinutes, 150);
  assert.equal(b.pull.remainingMinutes, 30);
  assert.equal(canPullItem(b.pull, 45), false); // would pass the cap
  assert.equal(b.pull.nextDay.fits, false);
  assert.deepEqual(b.pull.byAmount[120].map((e) => e.id), []); // 45m doesn't fit in 30m left

  // Finishing a pulled item frees room again.
  const c = run([doneThisWeek, { ...next[0], pulledIn: true, manualDone: true }, { ...next[1], pulledIn: true }, next[2], next[3]], { settings });
  assert.equal(c.pull.remainingMinutes, 90);
  assert.equal(canPullItem(c.pull, 45), true);

  // At the cap: blocked, reason "cap". Unfinished own work: blocked, reason "week".
  const full = run([doneThisWeek, { ...next[3], pulledIn: true }], { settings });
  assert.equal(full.pull.enabled, false);
  assert.equal(full.pull.blockedReason, 'cap');
  const busy = run([mk(), ...next], { settings });
  assert.equal(busy.pull.blockedReason, 'week');
  // In-class items this week don't keep the gate closed.
  assert.equal(run([mk({ inClass: true, due: '2026-10-02', minutesOverride: null }), ...next], { settings }).pull.enabled, true);
});

test('urgency flags follow the real Canvas due date, not the planned day', () => {
  const today = mk({ due: '2026-09-28 23:59' });
  const tomorrowMorning = mk({ due: '2026-09-29 09:00' }); // planned for today (due before 5 PM)
  const later = mk({ due: '2026-10-03' });
  const p = run([today, tomorrowMorning, later]);
  const entry = (id) => p.days.flatMap((d) => d.items).find((e) => e.id === id);
  assert.deepEqual([entry(today.id).dueToday, entry(today.id).dueTomorrow], [true, false]);
  assert.deepEqual([entry(tomorrowMorning.id).dueToday, entry(tomorrowMorning.id).dueTomorrow], [false, true]);
  assert.equal(dateOf(p, tomorrowMorning.id), '2026-09-28');
  assert.deepEqual([entry(later.id).dueToday, entry(later.id).dueTomorrow], [false, false]);
});

test('checking items off today does not pull later work into today', () => {
  const items = many(12, { due: '2026-10-03', minutesOverride: 20 }); // 6 per day
  const before = run(items);
  const todayIds = placedOn(before)['2026-09-28'];
  assert.equal(todayIds.length, 6);
  const done = new Set(todayIds.slice(0, 3));
  const after = run(items.map((i) => (done.has(i.id) ? { ...i, manualDone: true, doneOn: '2026-09-28' } : i)));
  assert.deepEqual(placedOn(after)['2026-09-28'], todayIds.slice(3));
  assert.equal(after.days[0].load, 120);
  assert.equal(after.days[0].doneMinutes, 60);
  assert.deepEqual(placedOn(after)['2026-09-29'], placedOn(before)['2026-09-29']);
});

test('done today: Canvas submissions today count, older ones do not', () => {
  const todayIso = iso('2026-09-28 07:30');
  const items = [
    mk({ canvasDone: true, submittedAt: todayIso, minutesOverride: 30 }),
    mk({ canvasDone: true, submittedAt: iso('2026-09-27 20:00'), minutesOverride: 30 }),
    mk({ manualDone: true, doneOn: '2026-09-28', minutesOverride: 45, log: { minutes: 25, difficulty: null, finishedOn: '2026-09-28' } }),
    mk({ manualDone: true, doneOn: '2026-09-28', inClass: true, minutesOverride: null }),
    mk({ manualDone: true, minutesOverride: 20 }), // checked off before doneOn existed
  ];
  const p = run(items);
  assert.deepEqual(p.doneToday, { count: 2, minutes: 55 }); // logged 25 beats the 45 estimate
  assert.equal(p.days[0].doneMinutes, 55); // time spent, like the header: 30 + logged 25
});

test('move to a day: tomorrow, or today even past capacity', () => {
  const a = mk({ due: '2026-10-03', minutesOverride: 60 });
  const b = mk({ due: '2026-10-03', minutesOverride: 60 });
  const c = mk({ due: '2026-10-03', minutesOverride: 60 });
  const base = run([a, b, c]);
  assert.deepEqual(placedOn(base), { '2026-09-28': [a.id, b.id], '2026-09-29': [c.id], '2026-09-30': [] });

  const later = run([{ ...a, plannedOn: '2026-09-29' }, b, c]);
  assert.equal(dateOf(later, a.id), '2026-09-29');
  assert.equal(later.days[0].load + later.days[1].load, 180);

  const sooner = run([a, b, { ...c, plannedOn: '2026-09-28' }]);
  assert.equal(dateOf(sooner, c.id), '2026-09-28');
  // Moved items are placed first, so c takes today and the planner fits a and b after it.
  assert.deepEqual(placedOn(sooner), { '2026-09-28': [c.id, a.id], '2026-09-29': [b.id], '2026-09-30': [] });

  // Moving a third hour onto a full today goes past capacity rather than refusing. It was
  // your choice, so the day isn't flagged over (decided 2026-11-11).
  const finished = mk({ manualDone: true, doneOn: '2026-09-28', minutesOverride: 120 });
  const full = run([finished, a, b, { ...c, plannedOn: '2026-09-28' }]);
  assert.deepEqual(placedOn(full)['2026-09-28'], [c.id]);
  assert.equal(full.days[0].load, 180);
  assert.equal(full.days[0].over, false);

  // Past the cutoff but before the due date is allowed; the days list extends.
  const thursday = run([{ ...a, plannedOn: '2026-10-01' }]);
  assert.equal(dateOf(thursday, a.id), '2026-10-01');
});

test('a move is ignored once it is in the past, after the last work day, or before unlock', () => {
  const past = mk({ due: '2026-10-03', plannedOn: '2026-09-27' });
  const afterDue = mk({ due: '2026-09-29 09:00', plannedOn: '2026-09-30' }); // last work day is Mon
  const beforeUnlock = mk({ due: '2026-10-03', unlock: '2026-09-30 00:00', plannedOn: '2026-09-28' });
  const inClass = mk({ due: '2026-10-02', inClass: true, minutesOverride: null, plannedOn: '2026-09-28' });
  const p = run([past, afterDue, beforeUnlock, inClass]);
  assert.equal(dateOf(p, past.id), '2026-09-28');
  assert.equal(dateOf(p, afterDue.id), '2026-09-28');
  assert.equal(dateOf(p, beforeUnlock.id), '2026-09-30');
  assert.equal(dateOf(p, inClass.id), '2026-10-02');
  assert.ok(p.days.flatMap((d) => d.items).every((e) => e.movedTo == null));
});

test('a move beats a pin', () => {
  const item = mk({ due: '2026-10-02', pinned: true, plannedOn: '2026-09-29' });
  assert.equal(dateOf(run([item]), item.id), '2026-09-29');
  assert.equal(dateOf(run([{ ...item, plannedOn: null }]), item.id), '2026-10-02');
});

test('class entries: one class, unfinished, earliest due first, no due date last', () => {
  const later = mk({ due: '2026-10-20' });
  const soon = mk({ due: '2026-09-29' });
  const noDue = mk({ due: null });
  const other = mk({ courseId: '2' });
  const done = mk({ manualDone: true });
  const gone = mk({ dismissed: true });
  const list = classEntries({ items: [later, noDue, soon, other, done, gone], settings: S, courseId: '1', now: iso(MON) });
  assert.deepEqual(list.map((e) => e.id), [soon.id, later.id, noDue.id]);
  assert.equal(list[0].minutes, 20);
});

test('exams: matched by title, still ahead this week, "not an exam" removes one', () => {
  const exam = mk({ title: 'Exam 01', type: 'quiz', due: '2026-10-01 23:59' });
  const midterm = mk({ title: 'Physics Midterm', type: 'upload', due: '2026-09-29 17:00' });
  const finalQuiz = mk({ title: 'CYBER201 Final', type: 'quiz', due: '2026-10-02' });
  const finalDoc = mk({ title: 'Final Reflection Document', type: 'upload', due: '2026-10-02' });
  const example = mk({ title: 'Example essay', due: '2026-10-02' });
  const nextWeek = mk({ title: 'Exam 02', type: 'quiz', due: '2026-10-06' });
  const done = mk({ title: 'Exam 00', type: 'quiz', due: '2026-10-01', manualDone: true });
  const items = [exam, midterm, finalQuiz, finalDoc, example, nextWeek, done];
  assert.deepEqual(run(items).exams.map((e) => e.id), [midterm.id, exam.id, finalQuiz.id]);
  assert.deepEqual(run(items, { now: '2026-09-30 09:00' }).exams.map((e) => e.id), [exam.id, finalQuiz.id]); // past ones drop off
  assert.deepEqual(run([{ ...exam, notExam: true }, finalQuiz]).exams.map((e) => e.id), [finalQuiz.id]);
  assert.deepEqual(planNextWeek({ items, settings: S, now: iso(MON) }).exams.map((e) => e.id), [nextWeek.id]);
});

test("Monday-morning work belongs to the week before; Monday-night work doesn't", () => {
  const morning = mk({ due: '2026-10-05 09:00' }); // next Monday, before 5 PM: Sunday's work
  const night = mk({ due: '2026-10-05 23:59' });
  const morningExam = mk({ due: '2026-10-05 08:00', title: 'Midterm Exam', type: 'quiz' });
  const p = run([morning, night, morningExam]);
  // Planned this week like any other work, so by the Wednesday target day.
  assert.ok(dateOf(p, morning.id) <= p.week.cutoff, dateOf(p, morning.id));
  assert.equal(dateOf(p, night.id), null);
  assert.deepEqual(p.pull.nextDay.entries.map((e) => e.id), [night.id]);
  assert.deepEqual(p.exams.map((e) => e.id), [morningExam.id]);
  // Next week's projection leaves the morning items to this week.
  const next = planNextWeek({ items: [morning, night, morningExam], settings: S, now: iso('2026-09-28 12:00') });
  const nextIds = next.days.flatMap((d) => d.items.map((e) => e.id));
  assert.deepEqual(nextIds, [night.id]);
});

test('split item: parts on different days in order, sharing a day only when needed', () => {
  const big = mk({ due: '2026-10-03 23:59', minutesOverride: 120, splitParts: 4 }); // 4 x 30m, target Wed 09-30
  const p = run([big]);
  const parts = p.days.flatMap((d) => d.items.map((e) => [e.id, d.date, e.minutes]));
  assert.deepEqual(parts, [
    [`${big.id}#1`, '2026-09-28', 30], [`${big.id}#2`, '2026-09-29', 30],
    [`${big.id}#3`, '2026-09-30', 30], [`${big.id}#4`, '2026-09-30', 30], // only 3 days before the target
  ]);
  // Two parts done (one today): only parts 3 and 4 are left, and today's done part uses today's time.
  const half = { ...big, partsDone: ['2026-09-27', '2026-09-28'] };
  const q = run([half]);
  assert.deepEqual(q.days.flatMap((d) => d.items.map((e) => e.id)), [`${big.id}#3`, `${big.id}#4`]);
  assert.equal(q.days[0].load, 30 + (dateOf(q, `${big.id}#3`) === '2026-09-28' ? 30 : 0));
  assert.deepEqual(q.doneToday, { count: 1, minutes: 30 });
});

test('split item on days you chose: each part on its day, renumbered by date', () => {
  // 3 x 40m on Wed, Mon, Fri (unsorted on purpose; Fri is past the Wed target but before the due day).
  const big = mk({ due: '2026-10-03 23:59', minutesOverride: 120, splitParts: 3, splitDays: ['2026-09-30', '2026-09-28', '2026-10-02'] });
  const p = run([big]);
  const parts = p.days.flatMap((d) => d.items.map((e) => [e.id, d.date, e.minutes]));
  assert.deepEqual(parts, [
    [`${big.id}#1`, '2026-09-28', 40], [`${big.id}#2`, '2026-09-30', 40], [`${big.id}#3`, '2026-10-02', 40],
  ]);
});

test('split item: a chosen day that passed or left the window goes back to the planner', () => {
  // Chose Sun 09-27 (past) and Tue 09-29; the planner places the other part, avoiding Tue.
  const big = mk({ due: '2026-10-03 23:59', minutesOverride: 60, splitParts: 2, splitDays: ['2026-09-27', '2026-09-29'] });
  const p = run([big]);
  assert.deepEqual(p.days.flatMap((d) => d.items.map((e) => [e.id, d.date])), [
    [`${big.id}#1`, '2026-09-28'], [`${big.id}#2`, '2026-09-29'],
  ]);
  // Due date moved earlier (Tue): a chosen Thursday no longer fits, so that part is placed by the planner.
  const moved = mk({ due: '2026-09-29 23:59', minutesOverride: 60, splitParts: 2, splitDays: ['2026-09-28', '2026-10-01'] });
  const q = run([moved]);
  assert.deepEqual(q.days.flatMap((d) => d.items.map((e) => [e.id, d.date])), [
    [`${moved.id}#1`, '2026-09-28'], [`${moved.id}#2`, '2026-09-29'],
  ]);
});

test('split item: some parts chosen, the rest placed by the planner on other days', () => {
  // 3 parts, only Monday chosen: the free parts skip Monday even though it has room.
  const big = mk({ due: '2026-10-03 23:59', minutesOverride: 60, splitParts: 3, splitDays: ['2026-09-28'] });
  const p = run([big]);
  assert.deepEqual(p.days.flatMap((d) => d.items.map((e) => [e.id, d.date])), [
    [`${big.id}#1`, '2026-09-28'], [`${big.id}#2`, '2026-09-29'], [`${big.id}#3`, '2026-09-30'],
  ]);
  // A chosen day can go over the day's hours, like moving any item there (and doesn't flag it over).
  const tiny = { ...S.capacity, 1: 30 };
  const r = run([big], { settings: { capacity: tiny } });
  assert.equal(dateOf(r, `${big.id}#1`), '2026-09-28');
});

test('an exam you take in class (no online submission) takes no homework time', () => {
  const paper = mk({ title: 'Midterm Exam', due: '2026-10-01 10:00', nonSubmittable: true, minutesOverride: null });
  const online = mk({ title: 'Exam 02', due: '2026-10-01 23:59', type: 'quiz', minutesOverride: null });
  const p = run([paper, online]);
  const entry = (id) => p.days.flatMap((d) => d.items).find((e) => e.id === id);
  assert.equal(entry(paper.id).inClass, true);
  assert.equal(entry(paper.id).minutes, 0);
  assert.equal(entry(online.id).inClass, false);
  assert.ok(entry(online.id).minutes > 0);
  assert.deepEqual(p.exams.map((e) => e.id), [paper.id, online.id]);
  // Minutes you set on it still count.
  const q = run([{ ...paper, minutesOverride: 50 }]);
  assert.equal(q.days.flatMap((d) => d.items).find((e) => e.id === paper.id).minutes, 50);
});

test('checking off a split item adds a part; the last part finishes it', async () => {
  const { checkOffPatch } = await import('../src/planner/plan.js');
  assert.deepEqual(checkOffPatch({ splitParts: null }, '2026-09-28'), { manualDone: true, doneOn: '2026-09-28' });
  assert.deepEqual(checkOffPatch({ splitParts: 3, partsDone: null }, '2026-09-28'), { partsDone: ['2026-09-28'] });
  assert.deepEqual(checkOffPatch({ splitParts: 2, partsDone: ['2026-09-27'] }, '2026-09-28'),
    { partsDone: ['2026-09-27', '2026-09-28'], manualDone: true, doneOn: '2026-09-28' });
  // A part on a day you chose frees that day; checking off a part placed elsewhere frees none.
  const chosen = { splitParts: 3, partsDone: null, splitDays: ['2026-09-28', '2026-09-30'] };
  assert.deepEqual(checkOffPatch(chosen, '2026-09-28', '2026-09-30'), { partsDone: ['2026-09-28'], splitDays: ['2026-09-28'] });
  assert.deepEqual(checkOffPatch(chosen, '2026-09-28', '2026-09-29'), { partsDone: ['2026-09-28'], splitDays: chosen.splitDays });
  // Chosen days that have passed drop off too (they'd crowd out later ones).
  assert.deepEqual(checkOffPatch({ splitParts: 3, partsDone: null, splitDays: ['2026-09-26', '2026-09-30'] }, '2026-09-28', '2026-09-28'),
    { partsDone: ['2026-09-28'], splitDays: ['2026-09-30'] });
  assert.deepEqual(checkOffPatch({ splitParts: 2, partsDone: ['2026-09-27'], splitDays: ['2026-09-28'] }, '2026-09-28'),
    { partsDone: ['2026-09-27', '2026-09-28'], splitDays: null, manualDone: true, doneOn: '2026-09-28' });
});

test('day streak counts a split part done that day', async () => {
  const { dayStreak } = await import('../src/planner/streaks.js');
  const big = mk({ due: '2026-10-03 23:59', minutesOverride: 120, splitParts: 4, partsDone: ['2026-09-28'] });
  const dayLog = { '2026-09-28': { left: [`${big.id}#1`] }, '2026-09-29': { left: [`${big.id}#2`] } };
  const s = dayStreak({ items: [big], settings: S, dayLog, now: iso('2026-09-30 12:00') });
  assert.equal(s.current, 0); // part 2 wasn't done on the 29th
  assert.equal(s.best, 1);
});

test('catch up: what is worth most toward your grade first; Up next stays today\'s own work', () => {
  const small = mk({ due: '2026-09-24 23:59' });
  const big = mk({ due: '2026-09-26 23:59' });
  const unknown = mk({ due: '2026-09-23 23:59' });
  const todays = mk({ due: '2026-09-28 23:59' });
  const p = plan({ items: [small, big, unknown, todays], settings: S, now: iso(MON), shares: { [small.id]: 0.01, [big.id]: 0.125 } });
  // Under 5% (no chip) counts as no share: then quickest, then oldest.
  assert.deepEqual(p.overdue.map((e) => e.id), [big.id, unknown.id, small.id]);
  assert.equal(p.overdue[0].gradeShare, 0.125);
  assert.equal(p.overdue[1].gradeShare, null);
  assert.equal(dateOf(p, todays.id), '2026-09-28');
});

test('a missing item graded 0 stays overdue', () => {
  const m = mk({ due: '2026-09-25 23:59', canvasStatus: 'graded', canvasDone: false, canvasMissing: true });
  const p = run([m]);
  assert.deepEqual(p.overdue.map((e) => e.id), [m.id]);
});

test('closed in Canvas: not planned, listed (for Catch up) until done or dismissed', () => {
  const lockAt = iso('2026-09-27 23:59');
  const closed = mk({ due: '2026-09-25 23:59', lockAt, canvasMissing: true });
  const notMissing = mk({ due: '2026-09-25 23:59', lockAt }); // overdue but not missing: unchanged
  const p = run([closed, notMissing]);
  assert.equal(dateOf(p, closed.id), null);
  assert.deepEqual(p.closed.map((e) => e.id), [closed.id]);
  assert.deepEqual(p.overdue.map((e) => e.id), [notMissing.id]);
  assert.deepEqual(run([closed], { now: '2026-10-20 08:00' }).closed.map((e) => e.id), [closed.id]); // weeks later too
  assert.deepEqual(run([mk({ ...closed, dismissed: true })]).closed, []);
  assert.deepEqual(classEntries({ items: [closed], settings: S, courseId: '1', now: iso(MON) }), []);
});

test('missing but not closed yet (lock date ahead) is still planned', () => {
  const m = mk({ due: '2026-09-25 23:59', lockAt: iso('2026-10-02 23:59'), canvasMissing: true });
  const p = run([m]);
  assert.deepEqual(p.closed, []);
  assert.deepEqual(p.overdue.map((e) => e.id), [m.id]);
});

test('overdue work picked for today does not push today\'s own work off today', () => {
  const late = many(4, { due: '2026-09-25', minutesOverride: 60, plannedOn: '2026-09-28' }); // 4 h overdue, Do today
  const dueTue = mk({ due: '2026-09-29 09:00', minutesOverride: 60 }); // must be done Mon
  const p = run([...late, dueTue]);
  assert.equal(dateOf(p, dueTue.id), '2026-09-28');
  assert.equal(p.overflow.length, 0);
  assert.equal(p.atRisk.length, 0);
  assert.equal(p.days[0].load, 300); // the bar still shows all of it
  assert.equal(p.days[0].over, true);
});

test('won\'t fit (Add a day) only when more days would help', () => {
  // 7 x 45 min, 2 fit per day. Due Saturday: the 7th is overflow and Add a day fixes it
  // (scenario 2). Due Wednesday: more days can't help, so it goes on a day anyway.
  const wed = many(7, { due: '2026-09-30', minutesOverride: 45 });
  const p = run(wed);
  assert.equal(p.overflow.length, 0);
  assert.equal(p.atRisk.length, 1);
  assert.equal(p.days.flatMap((d) => d.items).length, 7);
  assert.deepEqual(p.days.filter((d) => d.over).map((d) => d.date), ['2026-09-28']);
});

test('extra credit: only into hours left over, never overdue, never in the pull gate', () => {
  const required = many(2, { due: '2026-09-29 23:59', minutesOverride: 60 }); // Mon full (120)
  const bonus = mk({ title: 'Stand Forever --Extra Credit', due: '2026-09-28 23:59', minutesOverride: 30 });
  const p = run([...required, bonus]);
  // Due Mon, Mon has no room left: waits in its own list, no overflow or over days.
  assert.deepEqual(p.extraCredit.map((e) => e.id), [bonus.id]);
  assert.equal(p.overflow.length + p.atRisk.length, 0);
  assert.ok(p.days.every((d) => !d.over));
  // With room it's planned, after required work.
  const roomy = run([required[0], mk({ ...bonus, dueAt: iso('2026-09-30') })]);
  assert.equal(roomy.extraCredit.length, 0);
  assert.ok(roomy.days.flatMap((d) => d.items).find((e) => e.id === bonus.id).optional);
  // Past due: dropped, not overdue.
  const late = run([mk({ title: 'Bonus reflection', due: '2026-09-25' })]);
  assert.equal(late.overdue.length, 0);
  assert.equal(late.extraCredit.length, 0);
  // Doesn't hold up pulling next week; not in the due forecast.
  const pullOk = run([mk({ title: 'Extra credit essay', due: '2026-10-02' }), mk({ due: '2026-10-06', minutesOverride: 20 })]);
  assert.equal(pullOk.pull.enabled, true);
  assert.equal(pullOk.forecast.find((f) => f.date === '2026-10-02').count, 0);
});

test('a dismissed closed item stays in Dismissed, so Restore brings it back to Catch up', () => {
  const c = mk({ due: '2026-09-25 23:59', lockAt: iso('2026-09-27 23:59'), canvasMissing: true, dismissed: true });
  assert.equal(run([c]).dismissed.length, 1);
  assert.equal(run([c], { now: '2026-10-20 08:00' }).dismissed.length, 1);
  assert.equal(run([c]).closed.length, 0);
});

test('finished work past the day\'s hours is a bonus, not over', () => {
  const doneToday = many(3, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28' });
  const p = run(doneToday);
  const mon = p.days[0];
  assert.equal(mon.load, 180);
  assert.deepEqual([mon.over, mon.bonus], [false, true]);
  // Still work left on top of that: over, as before.
  const left = mk({ due: '2026-09-28 23:59', minutesOverride: 30 });
  const q = run([...doneToday, left]);
  assert.deepEqual([q.days[0].over, q.days[0].bonus], [true, true]);
});

test('over/bonus: logged time, work you moved to today, a blocked day', () => {
  // Logged less than the estimates: 60 min spent of 120, so no bonus.
  const logged = many(3, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28', log: { minutes: 20 } });
  const p = run(logged);
  assert.equal(p.days[0].doneMinutes, 60);
  assert.equal(p.days[0].bonus, false);
  assert.equal(p.doneToday.minutes, 60);
  // All 120 done, then you start one from tomorrow: your choice, not "over".
  const done = many(2, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28' });
  const pulled = mk({ due: '2026-10-01', minutesOverride: 45, plannedOn: '2026-09-28' });
  const q = run([...done, pulled]);
  assert.equal(dateOf(q, pulled.id), '2026-09-28');
  assert.equal(q.days[0].over, false);
  // A blocked weekday never turns gold.
  const r = run(many(3, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28' }), { settings: { blockedWeekdays: [1] } });
  assert.equal(r.days[0].bonus, false);
  // Past your hours (180 of 120), then you start one from tomorrow: still gold, not red.
  const pulled2 = mk({ due: '2026-10-01', minutesOverride: 45, plannedOn: '2026-09-28' });
  const g = run([...many(3, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28' }), pulled2]);
  assert.deepEqual([g.days[0].over, g.days[0].bonus], [false, true]);
});

test('logging a time never reshuffles the plan (scheduling uses the estimate)', () => {
  const done = many(2, { due: '2026-10-02', minutesOverride: 60, manualDone: true, doneOn: '2026-09-28' });
  const later = mk({ due: '2026-10-02', minutesOverride: 60 });
  const before = run([...done, later]);
  const logged = run([...done.map((i) => ({ ...i, log: { minutes: 20 } })), later]);
  assert.equal(dateOf(logged, later.id), dateOf(before, later.id));
  assert.notEqual(dateOf(logged, later.id), '2026-09-28');
  assert.equal(logged.days[0].doneMinutes, 40); // shown: the time you spent
  assert.equal(logged.days[0].load, 40);
});

test('an exam due next week that is already open: on the card, and on this week once you pick a day', () => {
  const FRI = '2026-10-02 09:00';
  const exam = mk({ title: 'Exam 03', type: 'quiz', unlock: '2026-10-02 07:00', due: '2026-10-06 23:59' }); // opens Fri, due Tue
  const opensSun = mk({ title: 'Exam 04', type: 'quiz', unlock: '2026-10-04 07:00', due: '2026-10-07 23:59' });
  const later = mk({ title: 'Final Exam', type: 'quiz', unlock: '2026-09-01 07:00', due: '2026-10-20 23:59' }); // open for weeks, due later
  const paper = mk({ title: 'Midterm', nonSubmittable: true, minutesOverride: null, unlock: '2026-10-01 07:00', due: '2026-10-06 10:00' }); // in class
  const items = [exam, opensSun, later, paper];
  const p = run(items, { now: FRI });
  assert.deepEqual(p.exams.map((e) => e.id), [exam.id, opensSun.id]);
  // Not picked: it stays next week's work.
  assert.equal(dateOf(p, exam.id), null);
  assert.ok(dateOf(planNextWeek({ items, settings: S, now: iso(FRI) }), exam.id) >= '2026-10-05');
  // Picked Saturday: on this week's plan, not next week's, and not offered to pull.
  const picked = [{ ...exam, plannedOn: '2026-10-03' }, opensSun, later, paper];
  const q = run(picked, { now: FRI });
  assert.equal(dateOf(q, exam.id), '2026-10-03');
  assert.ok(!q.pull.byAmount[Object.keys(q.pull.byAmount)[0]].some((e) => e.id === exam.id));
  assert.ok(!q.pull.nextDay.entries.some((e) => e.id === exam.id));
  const next = planNextWeek({ items: picked, settings: S, now: iso(FRI) });
  assert.equal(dateOf(next, exam.id), null);
  assert.ok(!next.exams.some((e) => e.id === exam.id));
});

test('checking off measures the time since you opened it, and clears the open', async () => {
  const { checkOffPatch } = await import('../src/planner/plan.js');
  const now = new Date('2026-09-28T15:30:00').getTime();
  const opened = { splitParts: null, openedAt: new Date('2026-09-28T14:42:00').toISOString() };
  assert.deepEqual(checkOffPatch(opened, '2026-09-28', '2026-09-28', now),
    { manualDone: true, doneOn: '2026-09-28', openedAt: null, measuredMinutes: 50 });
  // Opened yesterday: nothing believable to measure.
  assert.deepEqual(checkOffPatch({ ...opened, openedAt: new Date('2026-09-27T20:00:00').toISOString() }, '2026-09-28', '2026-09-28', now),
    { manualDone: true, doneOn: '2026-09-28', openedAt: null, measuredMinutes: null });
});

test("a day reports the minutes you moved there yourself, so the banner doesn't count them as over", () => {
  const mine = mk({ due: '2026-10-02 23:59', minutesOverride: 300, plannedOn: '2026-09-29' }); // 5 h moved to Tue
  const p = run([mine]);
  const tue = p.days.find((d) => d.date === '2026-09-29');
  assert.equal(tue.chosenMinutes, 300);
  assert.equal(tue.over, false);
  assert.equal(p.days.find((d) => d.date === '2026-09-28').chosenMinutes, 0);
});

test('split item due next week: parts you put on days this week show this week, the rest next week', () => {
  // Opens Fri, due next Tue; split in 2 on Sat (this week) and Mon (next week).
  const exam = mk({ due: '2026-10-06 23:59', unlock: '2026-10-02 00:00', minutesOverride: 60, splitParts: 2, splitDays: ['2026-10-03', '2026-10-05'] });
  const now = iso('2026-10-02 08:00');
  const p = plan({ items: [exam], settings: S, weekState: {}, now });
  assert.deepEqual(p.days.flatMap((d) => d.items.map((e) => [e.id, d.date, e.part.of])), [[`${exam.id}#1`, '2026-10-03', 2]]);
  const n = planNextWeek({ items: [exam], settings: S, weekState: {}, now });
  assert.deepEqual(n.days.flatMap((d) => d.items.map((e) => [e.id, d.date, e.part.n, e.part.of])), [[`${exam.id}#2`, '2026-10-05', 2, 2]]);
  // Both parts this week: nothing left for next week.
  const both = { ...exam, splitDays: ['2026-10-02', '2026-10-03'] };
  assert.equal(plan({ items: [both], settings: S, weekState: {}, now }).days.flatMap((d) => d.items).length, 2);
  assert.equal(planNextWeek({ items: [both], settings: S, weekState: {}, now }).days.flatMap((d) => d.items).length, 0);
});

test('Catch up: closed items most recently due first; an overdue split item is one row with what is left', () => {
  const older = mk({ due: '2026-09-10 23:59', lockAt: iso('2026-09-12 23:59'), canvasMissing: true });
  const newer = mk({ due: '2026-09-20 23:59', lockAt: iso('2026-09-22 23:59'), canvasMissing: true });
  assert.deepEqual(run([older, newer]).closed.map((e) => e.id), [newer.id, older.id]);
  const split = mk({ due: '2026-09-25', minutesOverride: 90, splitParts: 3, partsDone: ['2026-09-23'] });
  const p = run([split]);
  assert.equal(p.overdue.length, 1);
  assert.equal(p.overdue[0].part, undefined);
  assert.equal(p.overdue[0].minutes, 60); // 2 of 3 parts left
  assert.equal(p.catchUp.count, 1);
});

test('Catch up: closed extra credit stays off it; picking everything keeps the page (any) with count 0', () => {
  const ec = mk({ title: 'Extra Credit Reflection', due: '2026-09-20 23:59', lockAt: iso('2026-09-22 23:59'), canvasMissing: true });
  assert.equal(run([ec]).closed.length, 0);
  const late = mk({ due: '2026-09-25', plannedOn: '2026-09-28' });
  const p = run([late]);
  assert.equal(p.overdue[0].doToday, true);
  assert.equal(p.catchUp.count, 0);
  assert.equal(p.catchUp.any, true);
});

test('checkOffPatch whole: an overdue split item finishes in one check', () => {
  const item = { ...mk({ splitParts: 3, partsDone: ['2026-09-23'], splitDays: ['2026-10-01'] }) };
  const patch = checkOffPatch(item, '2026-09-28', '2026-09-28', null, { whole: true });
  assert.equal(patch.manualDone, true);
  assert.equal(patch.partsDone.length, 3);
  assert.equal(patch.splitDays, null);
});
