// Theme, accent and class colors. Pure helpers plus applyTheme() for the page.
import { palette, mix, ensureContrast, contrast, sidebarVars, darkSidebar } from './color.js';
import { activeLook, HOLIDAY_LOOK } from '../planner/seasons.js';
import { toLocalDate } from '../planner/dates.js';

// Accent colors (light-mode values; dark mode lightens them until they're readable).
export const ACCENT_COLORS = {
  blue: '#2563c9', teal: '#0f766e', purple: '#7c3aed', green: '#166c34', orange: '#b03b0b', pink: '#be185d',
  red: '#b42318', amber: '#a15c07', indigo: '#4f46e5', cyan: '#0e7490', brown: '#8a4b2a',
};
export const ACCENTS = Object.fromEntries(Object.keys(ACCENT_COLORS).map((k) => [k, k[0].toUpperCase() + k.slice(1)]));

/**
 * Themes: a background tint and an accent (Plain uses your accent on neutral grays).
 * `pick` themes show in Appearance; `holiday` ones only appear on their day.
 */
export const THEMES = {
  plain: { label: 'Plain', pick: true },
  ocean: { label: 'Ocean', pick: true, tint: '#0ea5e9', accent: '#0369a1' },
  forest: { label: 'Forest', pick: true, tint: '#22a35a', accent: '#166534' },
  sunset: { label: 'Sunset', pick: true, tint: '#f97316', accent: '#be185d' },
  lavender: { label: 'Lavender', pick: true, tint: '#8b5cf6', accent: '#6d28d9' },
  fall: { label: 'Fall', pick: true, seasonal: true, tint: '#d97706', accent: '#b45309', accentDark: '#f59e0b' },
  christmas: { label: 'Christmas', pick: true, seasonal: true, tint: '#15803d', accent: '#9b2335', accentDark: '#e57a86' }, // deep cranberry: red that doesn't read as an error
  patriotic: { label: 'Patriotic', pick: true, tint: '#1d4ed8', accent: '#9b2335', accentDark: '#e57a86' },
  // Always dark, with its own deeper palette (a glow needs a dark background).
  neon: {
    label: 'Neon', pick: true, alwaysDark: true, tint: '#7c3aed', accent: '#22d3ee',
    vars: {
      '--bg': '#06060c', '--surface': '#0e0e1a', '--surface-2': '#151527', '--border': '#2a2a4d', '--bar': '#22223a',
      '--text': '#eef0ff', '--muted': '#a6abcc', '--accent': '#22d3ee', '--accent-soft': '#0c2a33', '--on-accent': '#06060c',
    },
  },
  // Always light, in Shelby's own pinks (from her BetterCampus theme). Hidden until
  // "!shelby!" is typed in search (settings.shelbyUnlocked).
  shelby: { label: 'Shelby', pick: true, hidden: true, alwaysLight: true, tint: '#f490b3', accent: '#ff0095', sidebar: '#f490b3' },
  custom: { label: 'Custom', pick: true },
  halloween: { label: 'Halloween', holiday: true, tint: '#7c3aed', accent: '#c2410c', accentDark: '#fb923c' },
  thanksgiving: { label: 'Thanksgiving', holiday: true, tint: '#a16207', accent: '#9a3412' },
};

/** Tint and accent for a look ({ tint, accent }), or null for Plain. */
export function lookColors(look, settings) {
  if (look === 'custom') return { tint: settings.customTint, accent: settings.customAccent };
  const t = THEMES[look];
  return t?.tint ? { tint: t.tint, accent: t.accent, accentDark: t.accentDark ?? t.accent } : null;
}

/** Accent variables on Plain's fixed surfaces. */
function accentVars(accent, dark) {
  const surface = dark ? '#1c1f23' : '#ffffff';
  const a = ensureContrast(accent, surface, dark ? 5.5 : 4.5, dark ? '#ffffff' : '#000000');
  return {
    '--accent': a,
    '--accent-soft': mix(a, surface, dark ? 0.82 : 0.88),
    '--on-accent': dark ? (contrast('#0f1217', a) >= 4.5 ? '#0f1217' : '#ffffff') : (contrast('#ffffff', a) >= 4.5 ? '#ffffff' : '#0f1217'),
  };
}

// Class colors: mid tones that keep 3:1 contrast as stripes/dots on light and dark
// cards. Always shown next to the class name, never as the only cue.
export const CLASS_COLORS = {
  blue: '#3b82f6', orange: '#ea580c', green: '#16a34a', purple: '#9333ea', red: '#dc2626',
  teal: '#0d9488', pink: '#db2777', amber: '#d97706', indigo: '#6366f1', slate: '#64748b',
  brown: '#a0693a',
};
// Colors given out automatically, in order. Red only if you pick it: on its own it
// looks like "overdue". Brown takes red's slot so no other class changes color.
const CLASS_COLOR_KEYS = ['blue', 'orange', 'green', 'purple', 'brown', 'teal', 'pink', 'amber', 'indigo', 'slate'];

/**
 * A class's color key: the one you picked, else assigned by course id order so it
 * stays stable when classes are renamed.
 */
export function courseColorKey(courseId, settings, courses) {
  const picked = settings.courses?.[courseId]?.color;
  if (picked && CLASS_COLORS[picked]) return picked;
  const ids = Object.keys(courses ?? {}).sort((a, b) => Number(a) - Number(b));
  const i = ids.indexOf(String(courseId));
  return CLASS_COLOR_KEYS[(i === -1 ? Number(courseId) || 0 : i) % CLASS_COLOR_KEYS.length];
}

// The look on screen right now (set by applyTheme), for "class colors match the theme".
let shownTint = null;

export function courseColor(courseId, settings, courses) {
  const base = CLASS_COLORS[courseColorKey(courseId, settings, courses)];
  return settings.themeClassColors && shownTint ? mix(base, shownTint, 0.3) : base;
}

const prefersDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

/**
 * Put the theme on the page: light/dark, the look's colors (or Plain + accent), and
 * data-look / data-mode for decorations. `preview` (a holiday key) shows that
 * holiday's look without saving anything. Returns the look shown.
 */
export function applyTheme(settings, date = toLocalDate(Date.now()), preview = null) {
  const root = document.documentElement;
  const look = preview && HOLIDAY_LOOK[preview] ? HOLIDAY_LOOK[preview] : activeLook(settings, date);
  const mode = THEMES[look]?.alwaysDark ? 'dark' : THEMES[look]?.alwaysLight ? 'light' : settings.theme;
  if (mode === 'light' || mode === 'dark') root.dataset.theme = mode;
  else delete root.dataset.theme;
  const dark = mode === 'dark' || (mode !== 'light' && prefersDark());
  root.dataset.mode = dark ? 'dark' : 'light';
  const colors = lookColors(look, settings);
  root.dataset.look = look;
  root.dataset.accent = settings.accent;
  root.style.setProperty('--text-scale', String((settings.textScale ?? 100) / 100));
  if (settings.font && settings.font !== 'system') root.dataset.font = settings.font;
  else delete root.dataset.font;
  for (const name of PALETTE_VARS) root.style.removeProperty(name);
  const vars = lookVars(look, settings, dark);
  const side = sidebarFor(look, settings, dark, vars['--accent']);
  for (const [name, value] of Object.entries({ ...vars, ...side })) root.style.setProperty(name, value);
  if (side) root.dataset.side = ''; else delete root.dataset.side;
  shownTint = colors?.tint ?? null;
  return look;
}
/**
 * Neon with your colors: the background color is mixed lightly into near-black (so it
 * always stays dark), and the glows are brightened if needed to read on the cards.
 */
export function neonVars(settings) {
  const tint = settings.neonBg ?? THEMES.neon.tint;
  const surface = mix('#0b0b14', tint, 0.07);
  const surface2 = mix('#111120', tint, 0.09);
  const base = {
    ...THEMES.neon.vars,
    '--bg': mix('#040408', tint, 0.05),
    '--surface': surface,
    '--surface-2': surface2,
    '--border': mix('#1e1e36', tint, 0.22),
    '--bar': mix('#1a1a2e', tint, 0.12),
    '--track': mix('#17172a', tint, 0.12),
    '--muted': ensureContrast(THEMES.neon.vars['--muted'], surface2, 4.5, '#ffffff'),
  };
  const glow = ensureContrast(settings.neonGlow ?? THEMES.neon.accent, surface, 4.5, '#ffffff');
  const glow2 = ensureContrast(settings.neonGlow2 ?? '#d946ef', surface, 3, '#ffffff');
  const rgba = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`;
  return {
    ...base,
    '--haze-1': rgba(glow2, 0.2),
    '--haze-2': rgba(glow, 0.13),
    '--accent': glow,
    '--accent-soft': mix(glow, base['--surface'], 0.82),
    '--on-accent': contrast('#06060c', glow) >= 4.5 ? '#06060c' : '#ffffff',
    '--glow': rgba(glow, 0.55),
    '--glow-2': rgba(glow2, 0.45),
    '--glow-2-soft': rgba(glow2, 0.35),
  };
}

const PALETTE_VARS = ['--bg', '--surface', '--surface-2', '--border', '--bar', '--text', '--muted', '--accent', '--accent-soft', '--on-accent', '--glow', '--glow-2', '--glow-2-soft', '--track', '--haze-1', '--haze-2',
  '--heading', '--rule', '--side-bg', '--side-text', '--side-muted', '--side-hover', '--side-active-bg', '--side-accent', '--side-on-accent', '--side-surface', '--side-border'];

/** A theme's color variables (neon and Shelby have their own; others come from tint + accent). */
export function lookVars(look, settings, dark) {
  if (look === 'neon') return neonVars(settings);
  if (look === 'shelby') return shelbyVars(settings);
  const colors = lookColors(look, settings);
  return THEMES[look]?.vars ?? (colors ? palette(colors, dark) : accentVars(ACCENT_COLORS[settings.accent] ?? ACCENT_COLORS.blue, dark));
}

/**
 * A theme's sidebar color, as sidebar variables (null: the sidebar is a plain card, as
 * in Plain and Neon). Color themes get a soft tint of their own color; Custom uses
 * yours; Shelby has her pink with white text (dark plum with "Easier-to-read text").
 */
export function sidebarFor(look, settings, dark, accent) {
  if (look === 'shelby') {
    return sidebarVars(THEMES.shelby.sidebar, settings.readableText ? { text: '#5c0b35', accent: '#5c0b35' } : { text: '#ffffff', accent: '#ffffff' });
  }
  if (look === 'custom') {
    const c = settings.customSidebar;
    return sidebarVars(dark ? darkSidebar(c) : c, { accent });
  }
  const tint = THEMES[look]?.tint;
  if (!tint || look === 'neon') return null;
  return sidebarVars(dark ? darkSidebar(tint, 0.84) : mix(tint, '#ffffff', 0.8), { accent });
}

/**
 * Shelby: light pinks with hot pink text, headings and lines, exactly as in her theme.
 * Pink text on pink is light on contrast, so "Easier-to-read text" deepens text, muted
 * text and the accent to 4.5:1 while keeping them pink.
 */
export function shelbyVars(settings) {
  const surface = '#f7f1f1';
  const base = {
    '--bg': '#f1e9e9', '--surface': surface, '--surface-2': '#f6e3ea', '--border': '#efc3d5', '--bar': '#f6c5d8',
    '--text': '#ff0088', '--muted': '#fc369d', '--accent': '#ff0095', '--heading': '#ff0095', '--rule': '#ff007b',
  };
  if (settings.readableText) {
    base['--text'] = ensureContrast('#ff0088', surface, 7, '#000000');
    base['--muted'] = ensureContrast('#fc369d', '#f6e3ea', 4.5, '#000000');
    base['--accent'] = ensureContrast('#ff0095', surface, 4.5, '#000000');
    base['--heading'] = base['--accent'];
  }
  return {
    ...base,
    '--accent-soft': mix(base['--accent'], surface, 0.88),
    '--on-accent': contrast('#ffffff', base['--accent']) >= 3 ? '#ffffff' : '#0f1217',
  };
}
