// Merge one course's freshly synced items into the stored item map. Pure.
import { USER_FIELD_DEFAULTS } from './defaults.js';
import { toLocalDate } from '../planner/dates.js';

const USER_FIELDS = Object.keys(USER_FIELD_DEFAULTS);

/**
 * Call only for a course whose fetch succeeded. Canvas-owned fields are replaced,
 * user-owned fields are kept, a changed due date is remembered in prevDueAt, and
 * stored items of this course missing from the fetch are hidden (not deleted). Your
 * own tasks aren't from Canvas, so they're left alone.
 * Items of other courses are returned unchanged.
 */
export function mergeCourse(storedItems, courseId, freshItems) {
  const out = { ...storedItems };
  const seen = new Set();
  for (const fresh of freshItems) {
    seen.add(fresh.id);
    const old = storedItems[fresh.id];
    const user = {};
    for (const f of USER_FIELDS) user[f] = old && f in old ? old[f] : USER_FIELD_DEFAULTS[f];
    let prevDueAt = old?.prevDueAt ?? null;
    if (old && old.dueAt !== fresh.dueAt) {
      prevDueAt = old.dueAt;
      // A day you moved it to that's now after its due date isn't a choice anymore (it
      // would otherwise read as "Do today" from Catch up once the new date passes).
      if (user.plannedOn && fresh.dueAt && user.plannedOn > toLocalDate(fresh.dueAt)) user.plannedOn = null;
    }
    out[fresh.id] = { ...fresh, ...user, prevDueAt, hidden: false };
  }
  for (const [id, item] of Object.entries(storedItems)) {
    if (item.courseId === String(courseId) && !seen.has(id) && !item.hidden && !item.task) {
      out[id] = { ...item, hidden: true };
    }
  }
  return out;
}


/**
 * The storage changes for switching to another school's Canvas. Everything tied to the
 * old school's classes goes: its assignments, classes, per-class names and colors,
 * class rules, and your tasks and repeating tasks (they belong to those classes).
 * General settings, themes, week state and history stay.
 */
export function changeSchool(state, host) {
  const settings = {
    ...state.settings,
    courses: {},
    estimateRules: (state.settings.estimateRules ?? []).filter((r) => !r.courseId),
  };
  return {
    canvas: { host },
    items: {},
    courses: {},
    taskSeries: {},
    settings,
    meta: { lastSyncAt: null, lastError: null },
  };
}
