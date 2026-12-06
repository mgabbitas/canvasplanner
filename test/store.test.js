process.env.TZ = 'America/Denver';
// Settings sync end to end: two fake computers sharing one browser.storage.sync.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { save, loadState, pullSettings, clearThisComputer, clearEverywhere, startDemo, endDemo } from '../src/storage/store.js';
import { SCHEMA_VERSION } from '../src/storage/schema.js';

function area(data = {}) {
  return {
    data,
    get: async () => structuredClone(data),
    set: async (o) => { Object.assign(data, structuredClone(o)); },
    remove: async (keys) => { for (const k of [keys].flat()) delete data[k]; },
    clear: async () => { for (const k of Object.keys(data)) delete data[k]; },
  };
}
function world() {
  const sync = area();
  const computer = () => ({ storage: { local: area(), sync } });
  return { sync, computer };
}
/** Run `fn` as this computer. */
async function on(computer, fn) {
  globalThis.browser = computer;
  return fn();
}
const settingsOf = async (c) => on(c, async () => (await loadState()).settings);
const school = { host: 'yourschool.instructure.com' };

test('a new computer never pushes its defaults over your settings', async () => {
  const { computer } = world();
  const a = computer();
  const b = computer();
  await on(a, async () => {
    await save({ canvas: school });
    await save({ settings: { ...(await loadState()).settings, look: 'forest', targetDay: 4 } });
  });
  // B is installed and you type the school before A's copy has "arrived": B sends nothing.
  await on(b, () => save({ canvas: school }));
  assert.equal((await settingsOf(a)).look, 'forest');
  // The copy arrives: B takes it.
  assert.equal(await on(b, pullSettings), true);
  assert.equal((await settingsOf(b)).look, 'forest');
  // B's next change reaches A.
  await on(b, async () => save({ settings: { ...(await loadState()).settings, look: 'ocean' } }));
  assert.equal(await on(a, pullSettings), true);
  assert.equal((await settingsOf(a)).look, 'ocean');
  // A doesn't take its own copy back, and nothing changes on a second check.
  assert.equal(await on(a, pullSettings), false);
});

test('a set-up computer seeds an empty sync; a fresh one does not', async () => {
  const { sync, computer } = world();
  await on(computer(), () => save({ canvas: school }));
  await on(computer(), pullSettings);
  assert.deepEqual(sync.data, {});
  const old = computer();
  old.storage.local.data.settings = { look: 'forest' };
  old.storage.local.data.schemaVersion = SCHEMA_VERSION;
  await on(old, pullSettings);
  assert.equal(sync.data.cp_settings.settings.look, 'forest');
});

test('stored data in an older shape is left for the page to upgrade first', async () => {
  const { sync, computer } = world();
  const old = computer();
  old.storage.local.data.schemaVersion = SCHEMA_VERSION - 1;
  old.storage.local.data.settings = { look: 'forest' };
  await on(old, pullSettings);
  assert.deepEqual(sync.data, {});
  assert.equal(old.storage.local.data.schemaVersion, SCHEMA_VERSION - 1);
});

test('clear this computer: sync off here, nothing comes back, other computers untouched', async () => {
  const { sync, computer } = world();
  const a = computer();
  const b = computer();
  await on(a, async () => save({ settings: { ...(await loadState()).settings, look: 'forest' } }));
  await on(b, pullSettings);
  await on(a, clearThisComputer);
  assert.equal(sync.data.cp_settings.settings.look, 'forest');
  assert.equal(await on(a, pullSettings), false);
  const here = await settingsOf(a);
  assert.equal(here.syncSettings, false);
  assert.equal(here.look, 'plain');
  assert.equal(await on(b, pullSettings), false);
  assert.equal((await settingsOf(b)).look, 'forest');
});

test('clear every computer: the others clear too; a new computer starts fresh', async () => {
  const { computer } = world();
  const a = computer();
  const b = computer();
  await on(a, async () => save({ settings: { ...(await loadState()).settings, look: 'forest' } }));
  await on(b, pullSettings);
  b.storage.local.data.items = { 1: { id: '1' } };
  // Stamps are milliseconds: a clear in the same millisecond as b's last pull looks like
  // the copy b already has. Real computers are never that close.
  await new Promise((r) => setTimeout(r, 5));
  await on(a, clearEverywhere);
  assert.deepEqual(a.storage.local.data, {});
  assert.equal(await on(b, pullSettings), true);
  assert.equal(b.storage.local.data.items, undefined);
  assert.equal((await settingsOf(b)).look, 'plain');
  const c = computer();
  assert.equal(await on(c, pullSettings), false);
});

test('example semester: starts without a school, leaving it keeps your settings only', async () => {
  const { computer } = world();
  const a = computer();
  await on(a, async () => {
    await save({ settings: { ...(await loadState()).settings, look: 'forest' } });
    await startDemo(new Date(2026, 11, 5, 10).getTime());
    const s = await loadState();
    assert.equal(s.demo, true);
    assert.equal(s.canvas.host, null);
    assert.ok(Object.keys(s.items).length > 100);
    assert.equal(s.settings.look, 'forest'); // the example doesn't touch your settings
    assert.equal(await endDemo(), true);
    const after = await loadState();
    assert.deepEqual([after.demo, Object.keys(after.items).length, Object.keys(after.courses).length, after.meta.lastSyncAt], [false, 0, 0, null]);
    assert.equal(after.settings.look, 'forest');
    assert.equal(await endDemo(), false); // not showing: nothing happens
  });
});

test('example semester: a school arriving from another computer ends it first', async () => {
  const { computer } = world();
  const a = computer();
  const b = computer();
  await on(a, async () => {
    await save({ canvas: school });
    await save({ settings: { ...(await loadState()).settings, look: 'forest' } });
  });
  // B opens the example before A's copy has arrived.
  await on(b, async () => {
    await save({ settings: { ...(await loadState()).settings } });
    await startDemo(new Date(2026, 11, 5, 10).getTime());
  });
  assert.equal(await on(b, pullSettings), true);
  const s = await on(b, loadState);
  assert.deepEqual([s.demo, s.canvas.host, Object.keys(s.items).length, Object.keys(s.courses).length],
    [false, school.host, 0, 0]);
  assert.equal(s.settings.look, 'forest');
});

test('example semester from Settings: your own classes and school come back when you leave it', async () => {
  const { computer } = world();
  const a = computer();
  await on(a, async () => {
    const mine = { id: '5', courseId: '1', title: 'My essay', type: 'upload', dueAt: '2026-12-10T06:59:00Z', manualDone: true, doneOn: '2026-12-04' };
    await save({ canvas: school, items: { 5: mine }, courses: { 1: { name: 'Physics' } }, dayLog: { '2026-12-04': { left: [] } } });
    await startDemo(new Date(2026, 11, 5, 10).getTime());
    const d = await loadState();
    assert.deepEqual([d.demo, d.demoKept, d.canvas.host, Boolean(d.items[5])], [true, true, null, false]);
    assert.deepEqual(d.weekState, {});
    await startDemo(); // already showing: nothing happens (your data stays set aside)
    assert.equal(await endDemo(), true);
    const back = await loadState();
    assert.deepEqual([back.demo, back.demoKept, back.canvas.host, back.items[5]?.title, back.items[5]?.manualDone, back.courses[1]?.name, Object.keys(back.dayLog)],
      [false, false, school.host, 'My essay', true, 'Physics', ['2026-12-04']]);
    assert.equal((await browser.storage.local.get(null)).beforeDemo, undefined);
  });
});

test('example semester as a new install\'s intro: marked, and leaving it leaves a blank start', async () => {
  const { computer } = world();
  const a = computer();
  await on(a, async () => {
    await startDemo(new Date(2026, 11, 5, 10).getTime(), { intro: true });
    const s = await loadState();
    assert.deepEqual([s.demo, s.demoIntro, s.demoKept], [true, true, false]);
    await endDemo();
    const after = await loadState();
    assert.deepEqual([after.demo, after.demoIntro, Object.keys(after.items).length, after.canvas.host], [false, false, 0, null]);
  });
});
