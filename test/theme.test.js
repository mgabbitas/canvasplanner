process.env.TZ = 'America/Denver';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseColorKey, CLASS_COLORS, ACCENTS } from '../src/ui/theme.js';
import { validateSettings } from '../src/storage/schema.js';
import { DEFAULT_SETTINGS } from '../src/storage/defaults.js';

const courses = { 434496: { name: 'Atoms' }, 422484: { name: 'Intro' }, 48558: { name: 'Majors' } };

test('class colors: stable by course id, picked color wins', () => {
  const s = validateSettings({});
  assert.equal(courseColorKey('48558', s, courses), 'blue'); // lowest id first
  assert.equal(courseColorKey('422484', s, courses), 'orange');
  assert.equal(courseColorKey('434496', s, courses), 'green');
  const picked = validateSettings({ courses: { 422484: { color: 'pink' } } });
  assert.equal(courseColorKey('422484', picked, courses), 'pink');
  assert.ok(CLASS_COLORS[courseColorKey('999', s, courses)]); // unknown course still gets a color
});

test('appearance settings validate and fall back', () => {
  const s = validateSettings({ theme: 'neon', accent: 'gold', courses: { 1: { color: 'chartreuse' } } });
  assert.equal(s.theme, 'system');
  assert.equal(s.accent, 'blue');
  assert.equal(s.courses['1'].color, null);
  const ok = validateSettings({ theme: 'dark', accent: 'teal' });
  assert.deepEqual([ok.theme, ok.accent], ['dark', 'teal']);
  // Schema's accent list matches the UI's.
  for (const a of Object.keys(ACCENTS)) assert.equal(validateSettings({ accent: a }).accent, a);
  for (const c of Object.keys(CLASS_COLORS)) assert.equal(validateSettings({ courses: { 1: { color: c } } }).courses['1'].color, c);
});

test('sidebar colors: themes get their own, text and links stay readable', async () => {
  const { sidebarFor, THEMES } = await import('../src/ui/theme.js');
  const { contrast } = await import('../src/ui/color.js');
  const S = { ...DEFAULT_SETTINGS };
  assert.equal(sidebarFor('plain', S, false, '#2563c9'), null);
  assert.equal(sidebarFor('neon', S, true, '#22d3ee'), null);
  for (const look of ['ocean', 'forest', 'sunset', 'lavender', 'fall', 'christmas', 'patriotic', 'custom']) {
    for (const dark of [false, true]) {
      const v = sidebarFor(look, S, dark, THEMES[look]?.accent ?? '#2563c9');
      assert.ok(contrast(v['--side-text'], v['--side-bg']) >= 4.5, `${look} ${dark} text`);
      assert.ok(contrast(v['--side-muted'], v['--side-bg']) >= 4.5, `${look} ${dark} muted`);
      assert.ok(contrast(v['--side-accent'], v['--side-bg']) >= 4.5, `${look} ${dark} accent`);
    }
  }
  // Custom: your sidebar color in light mode, sunk into the dark in dark mode.
  assert.equal(sidebarFor('custom', { ...S, customSidebar: '#123456' }, false, '#2563c9')['--side-bg'], '#123456');
  assert.notEqual(sidebarFor('custom', { ...S, customSidebar: '#ffeeee' }, true, '#2563c9')['--side-bg'], '#ffeeee');
});

test('Shelby: her exact pinks by default; Easier-to-read text deepens them to 4.5:1', async () => {
  const { sidebarFor, shelbyVars } = await import('../src/ui/theme.js');
  const { contrast } = await import('../src/ui/color.js');
  const v = shelbyVars({ readableText: false });
  assert.equal(v['--text'], '#ff0088');
  assert.equal(v['--bg'], '#f1e9e9');
  assert.equal(sidebarFor('shelby', { readableText: false }, false)['--side-text'], '#ffffff');
  assert.equal(sidebarFor('shelby', { readableText: false }, false)['--side-bg'], '#f490b3');
  const r = shelbyVars({ readableText: true });
  assert.ok(contrast(r['--text'], r['--surface']) >= 4.5);
  assert.ok(contrast(r['--muted'], r['--surface-2']) >= 4.5);
  assert.ok(contrast(r['--accent'], r['--surface']) >= 4.5);
  const side = sidebarFor('shelby', { readableText: true }, false);
  assert.ok(contrast(side['--side-text'], side['--side-bg']) >= 4.5);
});

test('lists kept in step: every pickable theme and every font validates', async () => {
  const { THEMES } = await import('../src/ui/theme.js');
  const { FONTS } = await import('../src/ui/fonts.js');
  const { FONT_KEYS } = await import('../src/storage/schema.js');
  for (const k of Object.keys(THEMES).filter((x) => THEMES[x].pick)) {
    assert.equal(validateSettings({ ...DEFAULT_SETTINGS, look: k }).look, k, k);
  }
  assert.deepEqual(FONTS.map((f) => f[0]), FONT_KEYS);
});
