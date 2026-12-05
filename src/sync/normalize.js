// Canvas assignment JSON -> item (Canvas-owned fields only). Pure.

import { isCanvasUrl } from './school.js';

const DESCRIPTION_MAX = 2000;
const DONE_STATES = ['submitted', 'graded', 'pending_review'];
const NON_SUBMITTABLE = ['none', 'on_paper'];

// First match wins, checked in this order (SPEC section 5).
const TYPE_ORDER = [
  ['quiz', ['online_quiz']],
  ['discussion', ['discussion_topic']],
  ['upload', ['online_upload', 'online_text_entry', 'online_url', 'media_recording']],
  ['external_tool', ['external_tool']],
];

export function collapseWhitespace(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

export function resolveType(submissionTypes) {
  const types = Array.isArray(submissionTypes) ? submissionTypes : [];
  for (const [type, canvasTypes] of TYPE_ORDER) {
    if (types.some((t) => canvasTypes.includes(t))) return type;
  }
  return 'other';
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Rough HTML -> plain text. Output is only ever shown via textContent. */
export function htmlToText(html) {
  return String(html ?? '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
    })
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function isoOrNull(v) {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null;
}

function canvasUrl(v) {
  return isCanvasUrl(v) ? v : null;
}

export function normalizeAssignment(raw, courseId) {
  const sub = raw.submission ?? {};
  const types = Array.isArray(raw.submission_types) ? raw.submission_types : [];
  const status = typeof sub.workflow_state === 'string' ? sub.workflow_state : null;
  // Graded with nothing submitted usually means done outside Canvas (a survey, a paper
  // check-in). But a teacher can also grade a missing item 0, and that isn't done.
  const missing = sub.missing === true && !sub.submitted_at && sub.excused !== true && !(sub.score > 0);
  return {
    id: String(raw.id),
    courseId: String(courseId),
    title: collapseWhitespace(raw.name) || '(untitled)',
    type: resolveType(types),
    nonSubmittable: types.length > 0 && types.every((t) => NON_SUBMITTABLE.includes(t)),
    dueAt: isoOrNull(raw.due_at),
    unlockAt: isoOrNull(raw.unlock_at),
    lockAt: isoOrNull(raw.lock_at),
    points: Number.isFinite(raw.points_possible) ? raw.points_possible : null,
    canvasStatus: status,
    canvasDone: (DONE_STATES.includes(status) || sub.excused === true) && !missing,
    canvasMissing: missing,
    submittedAt: isoOrNull(sub.submitted_at),
    descriptionText: htmlToText(raw.description).slice(0, DESCRIPTION_MAX),
    url: canvasUrl(raw.html_url),
    // For "% of grade": which assignment group it's in, and whether it counts at all.
    groupId: raw.assignment_group_id == null ? null : String(raw.assignment_group_id),
    countsToGrade: raw.omit_from_final_grade !== true,
    // Your score once it's posted (Canvas hides it until then), for grade stats. A quiz
    // still being graded by hand ("pending_review") has a partial score that Canvas
    // leaves out of your grade until it's done (checked against real scores 2026-12-05).
    score: Number.isFinite(sub.score) && status !== 'pending_review' ? sub.score : null,
    gradedAt: isoOrNull(sub.graded_at),
    excused: sub.excused === true,
  };
}

/** Assignment groups: { groupId: weight in % } (weights matter only when the class uses them). */
export function normalizeGroups(raw) {
  const out = {};
  for (const g of Array.isArray(raw) ? raw : []) {
    if (g?.id != null && Number.isFinite(g.group_weight)) out[String(g.id)] = g.group_weight;
  }
  return out;
}

/** Returns null for courses the spec says to skip (restricted or unnamed). */
export function normalizeCourse(raw) {
  if (!raw || raw.access_restricted_by_date || !collapseWhitespace(raw.name)) return null;
  // Your current score (needs include[]=total_scores) and whether groups are weighted.
  const student = (Array.isArray(raw.enrollments) ? raw.enrollments : []).find((e) => e?.type === 'student');
  const score = Number.isFinite(student?.computed_current_score) ? student.computed_current_score : null;
  // The term's dates (needs include[]=term), for the Semester view. A shell class in a
  // "Non-Academic" term has none.
  const termStart = isoOrNull(raw.term?.start_at);
  const termEnd = isoOrNull(raw.term?.end_at);
  return { id: String(raw.id), name: collapseWhitespace(raw.name), weighted: raw.apply_assignment_group_weights === true, score, termStart, termEnd };
}
