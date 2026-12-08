// Fake WebExtension APIs for testing the page outside the extension.
(() => {
  window.__errors = [];
  window.addEventListener('error', (e) => window.__errors.push(`error: ${e.message} @ ${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) => window.__errors.push(`rejection: ${e.reason?.stack || e.reason}`));
  const origError = console.error;
  console.error = (...a) => { window.__errors.push(`console.error: ${a.join(' ')}`); origError(...a); };
  const xhr = new XMLHttpRequest();
  const demo = new URLSearchParams(location.search).has('demo');
  xhr.open('GET', demo ? '/data-demo.json' : '/data.json', false);
  xhr.send();
  const q = new URLSearchParams(location.search);
  // ?empty: first run. ?loginerror / ?noaccess: first run after a failed sync.
  const failed = q.has('loginerror') ? "Canvas didn't recognize your login (HTTP 401)."
    : q.has('noaccess') ? "Planner for Canvas isn't allowed to read Canvas yet" : null;
  const store = failed ? { meta: { lastSyncAt: null, lastError: failed } }
    : q.has('empty') ? {} : JSON.parse(xhr.responseText);
  // ?toured: the tour already seen (a first run straight to the welcome card, no intro).
  if (q.has('toured')) store.onboarding = { seenVersion: '9.0.0', toured: true };
  // The page's clock: the check's fixed day (checkNow from run.mjs), or ?date=2026-10-31
  // (noon) for holiday screenshots. Both Date.now() and new Date() follow it.
  const pinTo = q.get('date') ? new Date(`${q.get('date')}T12:00:00`).getTime() : store.checkNow;
  delete store.checkNow;
  if (pinTo) {
    const RealDate = Date;
    const offset = pinTo - RealDate.now();
    window.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [RealDate.now() + offset])); }
      static now() { return RealDate.now() + offset; }
    };
  }
  // ?look=fall&mode=dark: start in a theme (for screenshots).
  if (q.get('look') && store.settings) store.settings.look = q.get('look');
  if (q.get('mode')) (store.settings ??= {}).theme = q.get('mode');
  // ?shelby&readable&sidebar=%23hex: Shelby unlocked, easier-to-read text, Custom sidebar color.
  if (q.has('shelby') && store.settings) store.settings.shelbyUnlocked = true;
  if (q.has('readable') && store.settings) store.settings.readableText = true;
  if (q.get('sidebar') && store.settings) store.settings.customSidebar = q.get('sidebar');
  // ?text=120&font=lexend: text size and font (for screenshots).
  if (q.get('text') && store.settings) store.settings.textScale = Number(q.get('text'));
  if (q.get('font') && store.settings) store.settings.font = q.get('font');
  // ?catchupmix: two overdue items picked for today and two closed in Canvas (shots of
  // today's "From Catch up" group and the Closed in Canvas group).
  if (q.has('catchupmix') && store.items) {
    const nowMs = pinTo ?? Date.now();
    const d = new Date(nowMs);
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const late = Object.values(store.items)
      .filter((i) => i.dueAt && Date.parse(i.dueAt) < nowMs - 864e5 && !i.manualDone && !i.canvasDone && !i.hidden && !i.dismissed)
      .sort((a, b) => Date.parse(b.dueAt) - Date.parse(a.dueAt));
    late.slice(0, 2).forEach((i) => { i.plannedOn = today; });
    late.slice(2, 4).forEach((i) => { i.canvasMissing = true; i.lockAt = new Date(Date.parse(i.dueAt) + 36e5).toISOString(); });
  }
  // ?newtaboff: "Show the planner on new tabs" switched off (the nearly blank page).
  if (q.has('newtaboff') && store.settings) store.settings.newTabPlanner = false;
  if (q.has('holiday') && store.settings) store.settings.holidayLooks = true;
  // ?semester: the forecast panel on Semester.
  if (q.has('semester') && store.settings) store.settings.forecastView = 'semester';
  // ?load: the Semester heat map on Workload (clicks the switch once it appears).
  if (q.has('load')) {
    const mo = new MutationObserver(() => {
      const b = document.querySelector('[data-key="sgrid-load"]');
      if (b) { mo.disconnect(); b.click(); }
    });
    mo.observe(document, { childList: true, subtree: true });
  }
  // ?search=word: open the header search and type it (once the button appears).
  if (q.get('search')) {
    const mo = new MutationObserver(() => {
      const b = document.querySelector('[data-key="search-open"]');
      if (!b) return;
      mo.disconnect();
      b.click();
      const input = document.querySelector('[data-key="search-input"]');
      input.value = q.get('search');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    mo.observe(document, { childList: true, subtree: true });
  }
  // ?click=menu-: click the first element whose data-key starts with that, once it's
  // there and the page has settled (an open ⋮ menu or dialog for screenshots).
  if (q.get('click')) {
    // Hold the load event (when --screenshot fires) until after the click.
    const slow = new Image();
    slow.src = '/slow.gif';
    slow.hidden = true;
    document.addEventListener('DOMContentLoaded', () => document.body.append(slow));
    const mo = new MutationObserver(() => {
      const b = document.querySelector(`[data-key^="${q.get('click')}"]`);
      if (!b) return;
      mo.disconnect();
      setTimeout(() => document.querySelector(`[data-key^="${q.get('click')}"]`)?.click(), 300);
    });
    mo.observe(document, { childList: true, subtree: true });
  }
  // ?hide=<selector>: leave those elements out (a store shot that has to fit 800 px).
  if (q.get('hide')) {
    const style = document.createElement('style');
    style.textContent = `${q.get('hide')} { display: none !important; }`;
    document.documentElement.append(style);
  }
  // ?nogate: pulling allowed before this week's work is done (the Get ahead bar's buttons).
  if (q.has('nogate') && store.settings) store.settings.gatePullOnCompletion = false;
  // ?grades: Show grades on.
  if (q.has('grades') && store.settings) store.settings.showGrades = true;
  // ?newuser: a fresh install that just synced (gets the tour, not What's new).
  if (q.has('newuser')) store.onboarding = { seenVersion: '1.3.0', toured: false };
  // ?roomy: 8 hours every day, so today isn't over capacity.
  if (q.has('roomy') && store.settings) store.settings.capacity = Array(7).fill(480);
  // ?somedone: check off three items due in the next week today (to see the done part of the bars).
  if (q.has('somedone') && store.items) {
    const now = Date.now();
    const today = new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    Object.values(store.items).filter((i) => !i.canvasDone && i.dueAt && Date.parse(i.dueAt) > now && Date.parse(i.dueAt) < now + 7 * 864e5)
      .slice(0, 3).forEach((i) => { i.manualDone = true; i.doneOn = today; });
  }
  // ?alldone: everything due in the next day is finished today (gold day + get-ahead card).
  if (q.has('alldone') && store.items) {
    const now = Date.now();
    const today = new Date(now - new Date(now).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    Object.values(store.items).filter((i) => !i.canvasDone && !i.manualDone && i.dueAt && Date.parse(i.dueAt) < now + 864e5)
      .forEach((i) => { i.manualDone = true; i.doneOn = today; });
  }
  window.__store = store;
  const listeners = [];
  const clone = (v) => JSON.parse(JSON.stringify(v));
  window.browser = {
    storage: {
      local: {
        get: async () => clone(store),
        set: async (o) => { Object.assign(store, clone(o)); setTimeout(() => listeners.forEach((l) => l(o, 'local')), 0); },
        clear: async () => { for (const k of Object.keys(store)) delete store[k]; },
      },
      session: { get: async () => ({}), set: async () => {} },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: { getURL: (p) => `/${p}`, id: 'test', getManifest: () => ({ version: '1.3.0' }) },
    permissions: { contains: async () => !q.has('noaccess'), request: async () => true },
    tabs: { create: async (o) => { (window.__opened ??= []).push(o.url); } },
  };
  // Never call the real Canvas from the harness.
  window.__realFetch = window.fetch.bind(window);
  window.fetch = async () => {
    if (q.has('loginerror')) return new Response('{"status":"unauthenticated"}', { status: 401 });
    throw new TypeError('fetch blocked in harness');
  };
})();
