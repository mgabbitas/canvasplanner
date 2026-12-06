// Store screenshots: the real page with a made-up semester (no real classes or
// assignments), captured in headless Firefox at 1280x800 for addons.mozilla.org and the
// Chrome Web Store. Usage: npm run shots:store  -> web-ext-artifacts/store/<version>/
process.env.TZ = process.env.TZ || 'America/Denver';
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const VERSION = JSON.parse(readFileSync(join(REPO, 'manifest.json'), 'utf8')).version;
const OUT = process.env.SHOTS_OUT || join(REPO, 'web-ext-artifacts/store', VERSION);
const rel = (name) => join(OUT, name);
const { migrate } = await import(join(REPO, 'src/storage/schema.js'));
const { sampleState } = await import(join(REPO, 'src/storage/sample.js'));

// The example semester (the same made-up classes as "See an example semester"), on a
// Tuesday morning in week 6. The stub pins Date.now to this moment.
const NOW = new Date('2026-12-08T10:00:00').getTime();

function buildState() {
  return {
    ...migrate({
      ...sampleState(NOW, { forShots: true }),
      onboarding: { seenVersion: '9.0.0', toured: true },
      settings: { seasonOffers: false },
    }),
    checkNow: NOW,
  };
}

// --- serve the page with the fake browser API ---------------------------------------

const work = mkdtempSync(join(tmpdir(), 'canvasplanner-shots-'));
const site = join(work, 'site');
cpSync(join(REPO, 'src'), join(site, 'src'), { recursive: true });
writeFileSync(join(site, 'data.json'), JSON.stringify(buildState()));
cpSync(join(REPO, 'tools/ui-check/stub.js'), join(site, 'src/ui/stub.js'));
const withStub = (file, entry, stub) => writeFileSync(join(site, file.replace(/[^/]+$/, 'shot.html')),
  readFileSync(join(site, file), 'utf8').replace(`<script type="module" src="${entry}"></script>`,
    `<script src="${stub}"></script><script type="module" src="${entry}"></script>`));
withStub('src/ui/planner.html', 'planner.js', 'stub.js');
withStub('src/popup/popup.html', 'popup.js', '../ui/stub.js');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const path = normalize(join(site, decodeURIComponent(req.url.split('?')[0].split('#')[0])));
  if (!path.startsWith(site)) { res.statusCode = 403; res.end(); return; }
  try {
    res.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

function shot(file, url, size) {
  const profile = mkdtempSync(join(work, 'profile-'));
  return new Promise((r) => spawn('firefox', ['--headless', '--no-remote', '--profile', profile,
    '--screenshot', file, '--window-size', size, url], { stdio: 'ignore' }).on('exit', r));
}

mkdirSync(OUT, { recursive: true });
const q = '?';
const SHOTS = [
  ['1-this-week', `/src/ui/shot.html${q}&mode=light#`],
  ['2-next-week', `/src/ui/shot.html${q}&mode=light#next`],
  ['3-stats', `/src/ui/shot.html${q}&mode=light&grades&hide=${encodeURIComponent('.stat-cards:not(.early-cards):not(.streak-cards), .stat-help')}#stats`],
  ['4-settings-week', `/src/ui/shot.html${q}&mode=light#settings/week`],
  ['5-dark-ocean', `/src/ui/shot.html${q}&look=ocean&mode=dark&semester#`],
];
for (const [name, path] of SHOTS) {
  await shot(join(OUT, `${name}.png`), origin + path, '1280,800');
  console.log(rel(`${name}.png`));
}
// The toolbar popup, centered on a 1280x800 backdrop.
const popup = join(work, 'popup.png');
await shot(popup, `${origin}/src/popup/shot.html${q}&mode=light`, '340,430');
execFileSync('magick', ['-size', '1280x800', 'gradient:#eaf1fb-#c9daf3',
  '(', popup, '-bordercolor', '#d0d7e2', '-border', '1', '(', '+clone', '-background', '#1e3a6b', '-shadow', '35x14+0+8', ')',
  '+swap', '-background', 'none', '-layers', 'merge', ')', '-gravity', 'center', '-compose', 'over', '-composite', join(OUT, '6-popup.png')]);
console.log(rel('6-popup.png'));

server.close();
rmSync(work, { recursive: true, force: true });

// Chrome Web Store promo tile (440x280).
execFileSync('rsvg-convert', ['-w', '440', '-h', '280', join(REPO, 'tools/store-shots/promo-tile.svg'), '-o', join(OUT, 'promo-tile-440x280.png')]);
console.log(rel('promo-tile-440x280.png'));

// Chrome Web Store icon: 128x128 with the logo at 96x96 and 16px of transparent padding.
const icon96 = join(tmpdir(), 'planner-icon-96.png');
execFileSync('rsvg-convert', ['-w', '96', '-h', '96', join(REPO, 'icons/logo.svg'), '-o', icon96]);
execFileSync('magick', [icon96, '-background', 'none', '-gravity', 'center', '-extent', '128x128', join(OUT, 'store-icon-128.png')]);
rmSync(icon96);
console.log(rel('store-icon-128.png'));
