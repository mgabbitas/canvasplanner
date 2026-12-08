// App shell: sidebar navigation, page header, and the first-run welcome card.
import { dayLabel, minutesLabel, el } from './dom.js';
import { icon, logo, lookIcon } from './icons.js';
import { courseColor } from './theme.js';
import { renderSearchBox, searching, emptySearch } from './search.js';
import { openTaskForm } from './taskform.js';
import { aheadText } from './notes.js';
import { ACCESS_MESSAGE, isLoginError } from '../sync/canvas.js';
import { canvasBase, normalizeHost } from '../sync/school.js';
import { app, IS_FIREFOX, BROWSER, view, classId, timeAgo, courseName, sync, allowCanvasAccess, setSchool, changeExtraDays, homework, itemCount, streaks, plural, firstRun, required, sumMinutes, saveState } from './app.js';

const NAV = [
  ['', 'this', 'This week', 'week'],
  ['next', 'next', 'Next week', 'next'],
  ['catchup', 'catchup', 'Catch up', 'catchup'],
  ['stats', 'stats', 'Stats', 'stats'],
  ['settings', 'settings', 'Settings', 'settings'],
];

/** Overdue work waiting on the Catch up page (not picked for today). */
const catchUpCount = () => app.thisWeekPlan?.catchUp.count ?? 0;
const catchUpAny = () => Boolean(app.thisWeekPlan?.catchUp.any);

export function setNavOpen(open) {
  app.navOpen = open;
  document.getElementById('app').classList.toggle('nav-open', open);
  document.getElementById('scrim').hidden = !open;
  document.querySelector('[data-key="menu"]')?.setAttribute('aria-expanded', String(open));
}

/** "Syncing class 3 of 7" and a bar, while a sync runs. */
export function syncProgress() {
  const pr = app.syncProgress;
  if (!pr?.total) return el('span', { 'data-key': 'sync-progress' }, 'Syncing…');
  const pct = Math.round((pr.done / pr.total) * 100);
  return el('div', { className: 'sync-progress', 'data-key': 'sync-progress' },
    el('span', {}, pr.done < pr.total ? `Syncing class ${pr.done + 1} of ${pr.total}…` : 'Saving…'),
    el('div', {
      className: 'meter', role: 'progressbar', 'aria-label': 'Sync progress',
      'aria-valuemin': '0', 'aria-valuemax': String(pr.total), 'aria-valuenow': String(pr.done),
    }, el('span', { style: `width:${pct}%` })));
}

app.drawProgress = syncProgress;

/** An error message without HTTP status codes, which mean nothing to students. */
const plainError = (msg) => msg.replace(/\s*\(?HTTP \d+\)?/g, '');

export function renderSidebar() {
  const v = view();
  const meta = app.state.meta;
  const error = app.syncMessage || meta.lastError;
  const status = app.state.demo
    ? el('span', {}, 'Example semester')
    : app.syncing
    ? syncProgress()
    : error
      ? el('span', { className: 'error' }, plainError(error), isLoginError(error) ? [' ', loginLink()] : null,
        error === ACCESS_MESSAGE ? [' ', allowButton()] : null)
      : el('span', {}, meta.lastSyncAt ? `Synced ${timeAgo(meta.lastSyncAt)}` : 'Never synced');

  const courses = Object.keys(app.state.courses)
    .filter((id) => app.state.settings.courses[id]?.include !== false)
    .sort((a, b) => courseName(a).localeCompare(courseName(b)));
  const hasGrades = courses.some((id) => Number.isFinite(app.state.courses[id]?.score));
  const showGrades = hasGrades && app.state.settings.showGrades;
  const catchUp = firstRun() ? 0 : catchUpCount();

  return [
    el('div', { className: 'brand' },
      logo(),
      el('span', {}, 'Planner for Canvas'),
      lookIcon(app.look, app.holiday),
      el('button', { className: 'icon-btn close-nav', 'aria-label': 'Close menu', onclick: () => setNavOpen(false) }, icon('close')),
    ),
    SPLASH[app.holiday] ? el('p', { className: 'splash', 'data-key': 'splash' }, SPLASH[app.holiday]) : null,
    el('nav', { className: 'nav', 'aria-label': 'Views' }, NAV
      // Catch up only while there's something to catch up on (or you're on it).
      .filter(([, key]) => key !== 'catchup' || (!firstRun() && catchUpAny()) || v === 'catchup')
      .map(([hash, key, label, ic]) => el('a', {
        href: `#${hash}`, className: `nav-link${v === key ? ' active' : ''}`, 'aria-current': v === key ? 'page' : null,
        'data-key': `nav-${key}`,
        onclick: (e) => {
          e.preventDefault();
          setNavOpen(false);
          if (`#${hash}` === (location.hash || '#') && app.search.open) { app.search = emptySearch(); app.render(); }
          location.hash = hash;
        },
      }, icon(ic), el('span', {}, label),
      key === 'catchup' && catchUp ? el('span', { className: 'nav-count', 'aria-label': `${catchUp} to catch up` }, String(catchUp)) : null)),
    host() ? el('a', {
      href: `${canvasBase(host())}/`, target: '_blank', rel: 'noopener noreferrer',
      className: 'nav-link', 'data-key': 'open-canvas', title: `Open ${host()} in a new tab`,
    }, icon('external'), el('span', {}, 'Open Canvas')) : null),
    courses.length ? el('div', { className: 'side-section' },
      el('div', { className: 'side-head' },
        el('h2', {}, 'Classes'),
        hasGrades ? el('button', {
          className: 'link grades-toggle', 'data-key': 'grades-toggle', 'aria-pressed': String(showGrades),
          onclick: () => saveState({ settings: { ...app.state.settings, showGrades: !showGrades } }),
        }, showGrades ? 'Hide grades' : 'Show grades') : null),
      el('ul', { className: 'legend' }, courses.map((id) => el('li', {}, el('a', {
        href: `#class/${id}`, className: `legend-link${classId() === id ? ' active' : ''}`,
        'aria-current': classId() === id ? 'page' : null, 'data-key': `class-${id}`,
        title: `${courseName(id)}: everything left in this class`,
        onclick: (e) => { e.preventDefault(); setNavOpen(false); location.hash = `class/${id}`; },
      },
        el('span', { className: 'dot', style: `--course:${courseColor(id, app.state.settings, app.state.courses)}`, 'aria-hidden': 'true' }),
        el('span', { className: 'legend-name' }, courseName(id)),
        showGrades && Number.isFinite(app.state.courses[id]?.score)
          ? el('span', { className: 'legend-grade', 'data-key': `grade-${id}` }, `${Math.round(app.state.courses[id].score * 10) / 10}%`) : null))))) : null,
    el('div', { className: 'side-sync' },
      el('div', { className: 'sync-status' }, status),
      // Before the first sync the welcome card has the button.
      app.state.demo || firstRun() ? null : el('button', { onclick: sync, disabled: app.syncing, 'data-key': 'sync' }, icon('sync'), el('span', {}, app.syncing ? 'Syncing…' : 'Sync now')),
    ),
  ];
}

const host = () => app.state.canvas.host;
export const loginLink = () => (host()
  ? el('a', { href: `${canvasBase(host())}/`, target: '_blank', rel: 'noopener noreferrer' }, 'Open Canvas')
  : null);

/**
 * "Your school's Canvas address": a text box that takes "byui", "byui.instructure.com"
 * or a pasted link. Used on the welcome card and in Settings → General.
 */
export function schoolForm({ value = '', button = 'Save', onSaved = setSchool, confirmChange = false } = {}) {
  // What you've typed and any error survive a redraw (e.g. a save in the background).
  const draft = app.schoolDraft ?? { value, error: '' };
  const input = el('input', {
    type: 'text', value: draft.value, placeholder: 'yourschool.instructure.com', 'aria-label': "Your school's Canvas address",
    'data-key': 'school-input', autocomplete: 'url', spellcheck: false,
    oninput: (e) => { app.schoolDraft = { value: e.target.value, error: '' }; },
  });
  const error = el('p', { className: 'warn-text', role: 'alert', 'data-key': 'school-error' }, draft.error);
  const fail = (text) => {
    error.textContent = text;
    app.schoolDraft = { value: input.value, error: text };
  };
  const save = (e) => {
    e.preventDefault();
    const h = normalizeHost(input.value);
    if (!h) return fail("That doesn't look like a Canvas address. It should end in instructure.com, like yourschool.instructure.com.");
    if (h === host()) return fail('');
    if (confirmChange && host() && !confirm(`Switch to ${h}? Everything from ${host()} is cleared: assignments, classes, class names, colors and rules, and the tasks you added to those classes. Your other settings, themes and history stay.`)) return;
    app.schoolDraft = null;
    Promise.resolve(onSaved(h)).catch((err) => fail(`Couldn't save that: ${err.message}`));
  };
  return el('form', { className: 'school-form', onsubmit: save },
    el('div', { className: 'row' }, input, el('button', { type: 'submit', className: 'primary', 'data-key': 'school-save' }, button)),
    error);
}
const allowButton = () => el('button', { className: 'link', onclick: allowCanvasAccess, 'data-key': 'allow-access' }, 'Allow access');

/** What to try when Canvas doesn't see the login. Shown on the welcome card. */
const loginHelp = () => el('div', {},
  el('p', {}, 'Things to check:'),
  el('ol', { className: 'help-list' },
    el('li', {}, 'Open Canvas in a normal (not private) window and make sure you see your Dashboard. Then come back and sync.'),
    IS_FIREFOX
      ? el('li', {}, 'In the address bar, go to about:addons, click Planner for Canvas, open the Permissions tab, and make sure access to instructure.com sites is turned on.')
      : el('li', {}, 'In the address bar, go to chrome://extensions, click Details under Planner for Canvas, and make sure Site access allows instructure.com sites.'),
    IS_FIREFOX
      ? el('li', {}, `If you changed Firefox privacy settings to block cookies, add ${host()} as an exception: Settings → Privacy & Security → Cookies and Site Data → Manage Exceptions → Allow.`)
      : el('li', {}, `If you changed Chrome's cookie settings, allow ${host()}: Settings → Privacy and security → Third-party cookies → Sites allowed to use third-party cookies → Add.`),
    el('li', {}, `Check that ${host()} is the address you use for Canvas (Settings → General → School).`),
    el('li', {}, 'Still stuck? Settings → General → Report a problem.'),
  ),
);

/** Shown instead of the plan until the first successful sync. */
export function renderWelcome() {
  const error = app.syncMessage || app.state.meta.lastError;
  if (!host()) {
    const suggested = normalizeHost(new URLSearchParams(location.search).get('school')) ?? '';
    return el('section', { className: 'panel welcome' },
      el('h2', {}, 'Welcome to Planner for Canvas'),
      el('p', {}, el('strong', {}, 'Open Canvas in another tab and log in.'),
        ' The planner picks up your school from there and brings in your assignments.'),
      el('p', { className: 'hint' }, "Or type your school's Canvas address (what you see in the address bar on Canvas):"),
      schoolForm({ value: suggested, button: 'Save and sync' }),
      el('p', { className: 'hint' }, 'The planner uses your existing Canvas login in this browser and only reads your assignments.'),
      el('p', { className: 'hint' }, 'The planner is also your new tab page. You can turn that off in Settings → General.'));
  }
  return el('section', { className: 'panel welcome' },
    el('h2', {}, app.syncing ? 'Getting your assignments from Canvas…'
      : isLoginError(error) ? "Canvas didn't recognize your login"
        : error === ACCESS_MESSAGE ? 'Allow access to Canvas' : 'Welcome to Planner for Canvas'),
    app.syncing
      ? el('div', {}, syncProgress(), el('p', { className: 'hint' }, 'This takes a few seconds the first time.'))
      : el('div', {},
        // The title says it for a login or access problem; other errors in plain words (no HTTP codes).
        error && !isLoginError(error) && error !== ACCESS_MESSAGE ? el('p', { className: 'warn-text' }, plainError(error)) : null,
        error === ACCESS_MESSAGE
          ? el('p', {}, `${BROWSER} needs your OK before the add-on can read your assignments from ${host()}.`)
          : isLoginError(error)
            ? loginHelp()
            : el('p', {}, 'Sync to bring in your assignments. It uses your existing Canvas login in this browser.'),
        el('div', { className: 'row' },
          error === ACCESS_MESSAGE
            ? el('button', { className: 'primary', onclick: allowCanvasAccess, 'data-key': 'welcome-allow' }, 'Allow access')
            : el('button', { className: 'primary', onclick: sync, 'data-key': 'welcome-sync' }, 'Sync now'),
          isLoginError(error) ? loginLink() : null,
        ),
      ),
  );
}

/** While the example semester shows: what it is. Leaving it is in Settings only, so a demo can't end by a stray click. */
export function renderDemoNote() {
  if (!app.state.demo) return null;
  return el('div', { className: 'banner offer', 'data-key': 'demo-note' },
    el('span', {}, el('strong', {}, 'Example semester'), app.state.demoIntro
      ? ' with made-up classes, for the tour. Then you\'ll connect your own Canvas.'
      : ' with made-up classes.'));
}

/** The two streak counters, side by side. `lit` when this week / today already counts. */
function renderStreaks() {
  const { days, weeks } = streaks();
  // "Week" on top, a flame and the count under it. The flame lights up once this week /
  // today already counts.
  const counter = (key, n, label, lit, title) => el('span', {
    className: `streak${n ? '' : ' zero'}${lit ? ' lit' : ''}`, 'data-key': key, title,
  }, el('span', { className: 'streak-label' }, label),
  el('span', { className: 'streak-count' }, icon('flame'), el('strong', {}, String(n))));
  // The whole card opens Stats, where each streak's history is.
  return el('a', {
    className: 'streaks', href: '#stats', 'data-key': 'streaks',
    'aria-label': `Streaks: ${plural(weeks.current, 'week')} on target, ${plural(days.current, 'day')} on plan. Open Stats.`,
  },
    counter('streak-weeks', weeks.current, 'Week', weeks.thisWeek === 'hit',
      `Weeks in a row with everything done by the target day. Best: ${plural(weeks.best, 'week')}.`),
    counter('streak-days', days.current, 'Day', days.today === 'hit',
      `Days in a row where you finished everything planned for the day. Best: ${plural(days.best, 'day')}.`),
  );
}

// A line of fun on the holidays you've let the planner dress up for.
const SPLASH = {
  halloween: "Don't let the deadlines haunt you!",
  thanksgiving: 'Grateful for early finishes!',
  christmasday: 'Merry Christmas! Homework can wait today.',
  july4: 'Independence from last-minute homework!',
};

export function renderHeader(p) {
  const v = view();
  const week = p.week;
  const find = searching();
  const weekView = (v === 'this' || v === 'next') && !find;
  const title = find ? 'Search' : v === 'settings' ? 'Settings' : v === 'stats' ? 'Your stats' : v === 'class' ? courseName(classId())
    : v === 'catchup' ? 'Catch up'
    : `Week of ${dayLabel(week.start, { month: 'long', day: 'numeric' })}`;

  const menuBtn = el('button', {
    className: 'icon-btn menu-btn', 'aria-label': 'Menu', 'aria-expanded': String(app.navOpen), 'data-key': 'menu',
    onclick: () => setNavOpen(!app.navOpen),
  }, icon('menu'));

  let subtitle = null;
  if (v === 'settings') subtitle = el('p', { className: 'subtitle' }, 'Changes save automatically.');
  if (v === 'stats') subtitle = el('p', { className: 'subtitle' }, 'How early you finish and how long your work takes.');
  if (v === 'class') subtitle = el('p', { className: 'subtitle' }, 'Everything left in this class. Filter, then set many estimates at once.');
  if (v === 'catchup') subtitle = el('p', { className: 'subtitle' }, 'Work past its due date. Biggest share of your grade first, then the quickest.');
  if (weekView && !firstRun()) {
    const today = v === 'this' ? p.days.find((d) => d.date === p.today) : null;
    const parts = [];
    if (today) {
      const left = required(today.items);
      parts.push(el('strong', { className: 'nowrap' }, left.length
        ? `Today: ${plural(left.length, 'item')} · ${minutesLabel(sumMinutes(left))} left`
        : 'Today: all done'));
    }
    const { count: doneCount, minutes: doneMinutes } = v === 'this' ? p.doneToday : { count: 0 };
    if (doneCount) {
      parts.push(el('span', { className: 'good-text', 'data-key': 'done-today', title: 'Finished today (logged time where you logged it)' },
        `✓ ${doneCount} done · ${minutesLabel(doneMinutes)}`));
      parts.at(-1).classList.add('nowrap');
    }
    // Overdue isn't repeated here: today's Catch up line says it.
    const work = v === 'this' ? required(p.days.flatMap((d) => d.items)) : [];
    const dueToday = work.filter((e) => e.dueToday && !e.overdue).length;
    if (dueToday) parts.push(el('span', { className: 'urgent-text nowrap' }, `${dueToday} due today`));
    const ahead = v === 'this' ? aheadText() : null;
    if (ahead) parts.push(el('span', { className: 'good-text', 'data-key': 'ahead-text' }, `↑ ${ahead}`));
    if (v === 'next') parts.push(el('span', {}, 'Projected plan'));
    subtitle = el('div', { className: 'subtitle-row' },
      el('p', { className: 'subtitle' }, ...parts.flatMap((x, i) => (i ? [' · ', x] : [x]))),
      el('div', { className: 'target' },
        el('span', { className: 'muted' }, 'Finish by'),
        el('button', {
          disabled: !week.canRemoveDay, 'aria-label': 'Target one day earlier', 'data-key': 'remove-day',
          title: 'Target one day earlier', onclick: () => changeExtraDays(week.start, -1),
        }, '−'),
        el('strong', {}, dayLabel(week.cutoff, { weekday: 'short', month: 'short', day: 'numeric' })),
        el('button', {
          disabled: !week.canAddDay, 'aria-label': 'Give yourself one more day', 'data-key': 'add-day',
          title: 'Give yourself one more day', onclick: () => changeExtraDays(week.start, 1),
        }, '+'),
      ),
    );
  }

  if (find) subtitle = null;
  return [
    el('div', { className: 'title-row' }, menuBtn, el('h1', {}, title),
      v !== 'settings' && v !== 'class' && !firstRun() ? renderSearchBox() : null,
      v === 'this' && !firstRun() && !app.search.open ? renderStreaks() : null,
      (weekView || v === 'class') && !firstRun() ? el('button', {
        className: 'add-task', 'data-key': 'add-task',
        onclick: () => openTaskForm({ courseId: v === 'class' ? classId() : null }),
      }, '+ Add task') : null),
    subtitle,
  ];
}
