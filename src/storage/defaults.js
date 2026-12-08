// Single source of default settings. Placeholder values (SPEC section 8).
// Weekday indexes follow Date#getDay: 0 = Sunday ... 6 = Saturday.

const rules = (minutes, words) => words.map((keyword) => ({ courseId: null, type: null, keyword, minutes, inClass: false }));

export const DEFAULT_SETTINGS = Object.freeze({
  weekStartDay: 1,
  targetDay: 3,
  capacity: [120, 120, 120, 120, 120, 120, 120],
  blockedWeekdays: [],
  typeDefaults: { quiz: 20, discussion: 45, upload: 45, external_tool: 5, other: 45 }, // minutes
  // Estimate rules: optional courseId/type/keyword (at least one), and minutes (or in
  // class). Rules naming a course beat instructor-stated times; others don't.
  estimateRules: [
    ...rules(120, ['report', 'essay', 'paper', 'project', 'exam', 'midterm', 'final']),
    ...rules(5, ['evaluation', 'feedback', 'survey']),
    ...rules(20, ['quiz', 'reading']),
  ],
  statedScale: 100, // percent applied to instructor-stated minutes
  courses: {}, // courseId -> { include, displayName, color }
  autoSyncMinutes: 30,
  gatePullOnCompletion: true,
  pullCapMinutes: 180, // most unfinished pulled-in work allowed in this week
  showForecast: true,
  forecastView: 'days', // the forecast panel shows 'days' (next 14 days) or 'semester'
  showGrades: false, // class grades in the sidebar (hidden by default: anyone can glance at a new tab)
  theme: 'system', // 'system', 'light' or 'dark'
  accent: 'blue',
  look: 'plain', // theme: plain, ocean, forest, sunset, lavender, fall, christmas, patriotic, neon, shelby or custom
  customAccent: '#2563c9', // the Custom theme's colors
  customTint: '#2563c9',
  customSidebar: '#eef2f8', // the Custom theme's sidebar (light mode; dark mode darkens it)
  textScale: 100, // text size in percent (85-130, steps of 5)
  font: 'system', // see FONTS in src/ui/fonts.js
  readableText: false, // deeper text and accent colors in themes that are light on contrast (Shelby)
  shelbyUnlocked: false, // the Shelby theme shows in the list (typed "!shelby!" in search)
  neonGlow: '#22d3ee', // Neon's main glow (accent, finished time)
  neonGlow2: '#d946ef', // Neon's second glow (planned time)
  neonBg: '#7c3aed', // tints Neon's near-black background (always stays dark)
  holidayLooks: null, // dress up on holidays (just that day): null until you answer
  seasonOffers: true, // offer the Fall / Christmas theme when the season starts
  seasonAnswered: [], // ['fall-2026', …]: seasons already offered this year
  effects: 2, // falling snow and leaves: 0 off, 1 light, 2 normal, 3 lots (never with reduced motion)
  themeClassColors: false, // tint class colors toward the theme
  funMessages: true, // "days ahead" celebrations and the late-night note
  reviewAsked: false, // the one-time "leave a review" invite has been shown (never again)
  includeNonSubmittable: true,
  openOnCanvasVisit: true, // first Canvas visit each browser session opens the planner
  newTabPlanner: true, // the planner is the new tab page (off: new tabs open nearly blank, with a link)
  syncSettings: true, // copy settings, class settings and school to the browser's own sync (this computer's switch)
});

/** Fallback when nothing else gives an estimate. */
export const DEFAULT_MINUTES = 45;

/** Size names from schema v3 and older, and their default minutes (for migrations). */
export const LEGACY_SIZES = Object.freeze({ XS: 5, S: 20, M: 45, L: 120 });

/** Preset times offered for rules and type defaults. */
export const TIME_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

/** User-owned item fields. Sync never touches these. */
export const USER_FIELD_DEFAULTS = Object.freeze({
  manualDone: false,
  minutesOverride: null, // minutes you set on the item (beats every estimate)
  pinned: false,
  dismissed: false,
  pulledIn: false,
  inClass: false, // in-class activity: no homework time
  log: null, // { minutes, difficulty (1-5), finishedOn: 'YYYY-MM-DD' } once logged
  doneOn: null, // 'YYYY-MM-DD' you checked it off (counts toward that day's load)
  plannedOn: null, // 'YYYY-MM-DD' you moved it to (beats the planner's pick)
  notExam: false, // you said a title that looks like an exam isn't one
  studyChoice: null, // exams: 'yes' (study task added) or 'no' (don't ask again)
  splitParts: null, // split into this many parts (2-8), planned on different days
  partsDone: null, // ['YYYY-MM-DD', …]: the day each finished part was checked off, in order
  splitDays: null, // ['YYYY-MM-DD', …]: days you chose for the parts still to do (the rest the planner places)
  openedAt: null, // ISO time you last opened it from the planner or popup (cleared when finished)
  measuredMinutes: null, // minutes from that open to checking it off, when believable (starts Log time)
});
