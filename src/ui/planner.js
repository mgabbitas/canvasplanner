// New-tab planner page. Views by URL hash: '' this week, #next, #catchup, #stats,
// #class/<id>, #settings[/tab]. Search (search.js) can stand in for any but Settings.
// All Canvas text goes in via textContent (see dom.js), never innerHTML. The pieces
// live in app.js (state), shell.js, week.js, items.js, settings.js and statsview.js.
import '../browser.js';
import { plan, planNextWeek } from '../planner/plan.js';
import { loadState, save, pullSettings, startDemo } from '../storage/store.js';
import { syncSeries, syncStudyTasks } from '../planner/tasks.js';
import { gradeShares } from '../planner/grades.js';
import { toLocalDate } from '../planner/dates.js';
import { el } from './dom.js';
import { renderSettings, resetSettingsDraft } from './settings.js';
import { renderStats } from './statsview.js';
import { renderClass, emptyClassFilter } from './classview.js';
import { renderCatchUp } from './catchup.js';
import { renderSearchResults, searching, emptySearch, searchCodes } from './search.js';
import { showToast } from './toast.js';
import { applyTheme } from './theme.js';
import { app, view, settingsTab, classId, saveState, sync, courseName, recordDay, firstRun } from './app.js';
import { finishDay, openLog, panel } from './items.js';
import { setNavOpen, renderSidebar, renderHeader, renderWelcome, renderDemoNote } from './shell.js';
import { renderBanners, renderPullBar, renderForecast, renderDayLayout } from './week.js';
import { renderExams } from './exams.js';
import { renderThemeOffer } from './offers.js';
import { renderLateNight, renderWhatsNew, settleOnboarding, celebrateAhead, maybeStartTour } from './notes.js';
import { updateDecorations, watchIdle } from './decor.js';
import { activeHoliday, HOLIDAYS } from '../planner/seasons.js';

// --- settings view hooks ---------------------------------------------------------

const settingsContext = () => ({
  state: app.state,
  saveState,
  render,
  tab: settingsTab(),
  afterClear: async () => {
    app.state = await loadState();
    app.syncMessage = null;
    location.hash = '';
    render();
    sync();
  },
});

// --- render ------------------------------------------------------------------------

// Every module redraws through app.render().
app.render = render;

function render() {
  if (!app.state || app.blank) return; // the nearly blank new tab has nothing to draw
  // Re-rendering replaces the DOM; put keyboard focus back where it was.
  const focusKey = document.activeElement?.getAttribute?.('data-key');

  // Once a day, create the coming days' copies of your repeating tasks.
  const today = toLocalDate(Date.now());
  if (app.seriesDay !== today) {
    app.seriesDay = today;
    const items = syncSeries(app.state.items, app.state.taskSeries, today, app.state.settings);
    if (items !== app.state.items) {
      app.state.items = items;
      save({ items }).catch(() => {});
    }
  }

  // Study tasks follow their exam (a new day, or gone with it).
  const studied = syncStudyTasks(app.state.items, today);
  if (studied !== app.state.items) {
    app.state.items = studied;
    save({ items: studied }).catch(() => {});
  }

  // Share of the class grade per item, from all items (before any filtering by week).
  app.shares = gradeShares(app.state.items, app.state.courses);
  const args = { items: app.state.items, settings: app.state.settings, weekState: app.state.weekState, now: Date.now(), shares: app.shares };
  app.thisWeekPlan = plan(args);
  if (app.state.meta.lastSyncAt) recordDay(app.thisWeekPlan);
  const v = view();
  const p = v === 'next' ? planNextWeek(args) : app.thisWeekPlan;
  app.shownPlan = p;
  if (v === 'this' && app.state.meta.lastSyncAt) celebrateAhead(app.thisWeekPlan);

  const $ = (id) => document.getElementById(id);
  // ?preview=july4 (or christmasday, halloween, thanksgiving): see a holiday's look today.
  app.preview = new URLSearchParams(location.search).get('preview');
  app.look = applyTheme(app.state.settings, today, app.preview);
  app.holiday = HOLIDAYS[app.preview] ? app.preview : activeHoliday(app.state.settings, today);
  // Holiday-only decorations key off this (e.g. Christmas Day vs the Christmas theme).
  if (app.holiday) document.documentElement.dataset.holiday = app.holiday;
  else delete document.documentElement.dataset.holiday;
  updateDecorations(app.look, app.state.settings, app.holiday);
  $('sidebar').replaceChildren(...renderSidebar().filter(Boolean));
  $('header').replaceChildren(...renderHeader(p).filter(Boolean));
  const fill = (id, nodes) => $(id).replaceChildren(...nodes.filter(Boolean));
  const days = (kind) => renderDayLayout(p, kind);
  let rail = [];
  if (v === 'settings') {
    fill('banners', []);
    fill('days', renderSettings(settingsContext()));
    fill('extras', []);
  } else if (searching() && !firstRun()) {
    fill('banners', []);
    fill('days', renderSearchResults());
    fill('extras', []);
  } else if (v === 'stats') {
    fill('banners', []);
    fill('days', renderStats({ state: app.state, saveState, courseName, finishDay, openLog: (i) => openLog(i) }));
    fill('extras', []);
  } else if (v === 'class') {
    fill('banners', []);
    fill('days', renderClass(classId()));
    fill('extras', []);
  } else if (firstRun()) {
    fill('banners', []);
    fill('days', [renderWelcome()]);
    fill('extras', []);
  } else if (v === 'catchup') {
    fill('banners', []);
    fill('days', renderCatchUp(app.thisWeekPlan));
    fill('extras', []);
    // The same Dismissed panel as This week, so Restore works from here too.
    rail = [panel('Dismissed', app.thisWeekPlan.dismissed, 'dismissed')];
  } else if (v === 'next') {
    fill('banners', renderBanners(p));
    // Not in #banners: that's a live region, and this bar has controls.
    fill('days', [renderPullBar(), ...days('next')]);
    fill('extras', [
      panel("Won't fit by next week's target day", p.overflow, 'next', true),
      panel("Can't fit before it's due", p.atRisk.filter((e) => !e.date), 'next', true),
      panel('Extra credit', p.extraCredit, 'next', false, 'if you have time'),
    ]);
    rail = [renderForecast(app.thisWeekPlan), renderExams(p)];
  } else {
    // One friendly card at a time: What's new first, then a theme offer another day.
    const whatsNew = renderWhatsNew();
    fill('banners', [renderDemoNote(), renderLateNight(), whatsNew, whatsNew || app.state.demo ? null : renderThemeOffer(), ...renderBanners(p)]);
    fill('days', days('plan'));
    fill('extras', [
      panel("Won't fit by the target day", p.overflow, 'plan', true),
      panel("Can't fit before it's due", p.atRisk.filter((e) => !e.date), 'plan', true),
      panel('Done this week', p.done, 'done', false, (() => {
        const n = p.done.filter((e) => !e.item.log && !e.inClass).length;
        return n ? `${n} need${n === 1 ? 's' : ''} a time` : '';
      })()),
    ]);
    rail = [
      renderForecast(p),
      renderExams(p),
      panel('No due date', p.noDueDate, 'plan'),
      panel('Extra credit', p.extraCredit, 'plan', false, 'if you have time'),
      panel('Dismissed', p.dismissed, 'dismissed'),
    ];
  }
  fill('rail', rail);
  $('content').classList.toggle('no-rail', !rail.filter(Boolean).length);
  if (v === 'this' && app.state.meta.lastSyncAt) maybeStartTour();
  const focused = focusKey ? document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`) : null;
  focused?.focus();
  // Typing in a filter re-renders; keep the caret at the end.
  if (focused?.type === 'search') focused.setSelectionRange(focused.value.length, focused.value.length);
}

// --- startup -----------------------------------------------------------------------

// Typing "!shelby!" in search: the Shelby theme, a welcome, and it stays in the theme
// list from then on. Undo goes back to the theme you had.
searchCodes['!shelby!'] = () => {
  const before = app.state.settings.look;
  saveState({ settings: { ...app.state.settings, shelbyUnlocked: true, look: 'shelby' } });
  showToast({
    message: 'Welcome, Shelby!! 💗 Your theme is on, and it\'s in Settings → Appearance now.',
    actions: before === 'shelby' ? [] : [{ label: 'Undo', onclick: () => saveState({ settings: { ...app.state.settings, look: before } }) }],
  });
};

/**
 * New tab page switched off (Settings → General): a browser add-on can't give the new tab
 * back, so a new tab shows a nearly blank page with a link instead. The planner opened
 * any other way (toolbar, Canvas visit, Settings) carries ?open=1.
 */
function blankNewTab() {
  const q = new URLSearchParams(location.search);
  if (app.state.settings.newTabPlanner || q.has('open') || q.has('sync') || location.hash || firstRun()) return false;
  app.blank = true;
  applyTheme(app.state.settings, toLocalDate(Date.now()));
  document.title = 'New Tab';
  document.body.replaceChildren(el('main', { className: 'blank-tab' },
    el('a', { href: '?open=1', className: 'blank-open', 'data-key': 'blank-open' }, 'Open planner')));
  return true;
}

async function init() {
  watchIdle();
  await pullSettings(); // newer settings from another computer, if any
  app.state = await loadState();
  if (blankNewTab()) return;
  await settleOnboarding();
  await maybeStartIntro();
  render();
  // Opened by the background script after a Canvas visit (?sync=1): always sync.
  const forced = new URLSearchParams(location.search).has('sync');
  if (forced) history.replaceState(null, '', `${location.pathname}?open=1${location.hash}`);
  if (forced) await sync();
  else await syncIfStale();
}

/**
 * A new install (no school, never synced, not toured): the tour runs on the example
 * semester, then the example goes and the welcome card asks for your Canvas.
 */
async function maybeStartIntro() {
  const s = app.state;
  if (s.demo || s.canvas.host || s.meta.lastSyncAt || s.meta.lastError || s.onboarding.toured !== false) return;
  await startDemo(Date.now(), { intro: true });
  app.state = await loadState();
}

/** Sync when the last one is older than the auto-sync interval. */
async function syncIfStale() {
  if (!app.state?.canvas.host || app.syncing || app.blank) return; // no school yet: the welcome card asks first
  const last = app.state.meta.lastSyncAt ? Date.parse(app.state.meta.lastSyncAt) : 0;
  if (Date.now() - last > app.state.settings.autoSyncMinutes * 60_000) await sync();
}

// A planner tab left open: catch up with Canvas when you come back to it.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncIfStale().catch(() => {});
});

document.getElementById('scrim').addEventListener('click', () => setNavOpen(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && app.navOpen) setNavOpen(false); });

// Item ⋮ menus: one open at a time; a click outside or Escape closes it.
const openMenus = () => document.querySelectorAll('details.item-menu[open]');
document.addEventListener('click', (e) => {
  for (const m of openMenus()) if (!m.contains(e.target)) m.open = false;
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const m of openMenus()) { m.open = false; m.querySelector('summary').focus(); }
});

window.addEventListener('hashchange', () => {
  if (view() !== 'settings') resetSettingsDraft(); // keep unsaved rules across settings tabs
  app.editingDay = null;
  app.selectedDay = app.pendingDay ?? null; // a day opened from the Semester grid
  app.pendingDay = null;
  app.schoolDraft = null;
  app.classFilter = emptyClassFilter();
  app.search = emptySearch(); // going somewhere else closes the search
  render();
});

// Another tab changed something: reload and redraw.
// Following the system's light/dark setting: recolor when it changes.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());

browser.storage.onChanged.addListener(async (_changes, area) => {
  if (area !== 'local' || app.syncing || app.editingDay || app.blank) return;
  app.state = await loadState();
  app.seriesDay = null; // an import or another tab may have changed repeating tasks
  render();
});

init().catch((e) => {
  document.getElementById('banners').replaceChildren(el('div', { className: 'banner bad' }, `Failed to load: ${e.message}`));
});
