// Explore fixture: a small sample of everything a student's Canvas API offers, to see
// what new features could use. Paste into the browser console on a logged-in Canvas
// tab (e.g. https://byui.instructure.com). Read-only: GET requests to your own Canvas
// only, using your existing login. Downloads canvas-explore.json; move it to
// test/fixtures/canvas-explore.json (gitignored: it holds your data, never commit it).
//
// Samples only (the first page, up to SAMPLE items), raw objects so every field shows.
// Each endpoint records its HTTP status, so "not allowed for students" shows up too.
// Left out on purpose: inbox (conversations), other people (discussion replies, user
// lists), files, your profile. Author/user objects are dropped, long text is cut.
(async () => {
  const SAMPLE = 8;
  const DROP = new Set(['author', 'user', 'participants', 'avatar_image_url', 'avatar_url', 'email', 'login_id', 'sis_user_id', 'sis_login_id', 'integration_id', 'uuid', 'author_name', 'user_name', 'display_name', 'short_name', 'sortable_name', 'teachers', 'ics', 'feed', 'calendar']);
  const scrub = (v) => {
    if (Array.isArray(v)) return v.slice(0, SAMPLE).map(scrub);
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, x] of Object.entries(v)) if (!DROP.has(k)) out[k] = scrub(x);
      return out;
    }
    if (typeof v === 'string' && v.length > 600) return `${v.slice(0, 600)}… [${v.length} chars]`;
    return v;
  };
  const get = async (path) => {
    try {
      const res = await fetch(`${location.origin}/api/v1/${path}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (!res.ok) return { status: res.status };
      const body = await res.json();
      const more = /rel="next"/.test(res.headers.get('Link') ?? '');
      return { status: res.status, count: Array.isArray(body) ? body.length : undefined, more: more || undefined, data: scrub(body) };
    } catch (e) {
      return { error: String(e) };
    }
  };

  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const from = iso(new Date(today.getTime() - 14 * 864e5));
  const to = iso(new Date(today.getTime() + 60 * 864e5));
  const p = `per_page=${SAMPLE}`;

  const out = { capturedAt: new Date().toISOString(), self: {}, courses: [] };
  const self = {
    courses: `courses?enrollment_state=active&include[]=term&include[]=total_scores&include[]=course_progress&include[]=sections&include[]=concluded&per_page=50`,
    todo: `users/self/todo?${p}`,
    upcoming_events: `users/self/upcoming_events`,
    missing_submissions: `users/self/missing_submissions?include[]=planner_overrides&${p}`,
    planner_items: `planner/items?start_date=${from}&end_date=${to}&per_page=50`,
    planner_notes: `planner_notes?${p}`,
    planner_overrides: `planner/overrides?${p}`,
    colors: `users/self/colors`,
    nicknames: `users/self/course_nicknames`,
    favorites: `users/self/favorites/courses?${p}`,
    activity_summary: `users/self/activity_stream/summary`,
    terms_self: `users/self/enrollments?state[]=active&${p}`,
  };
  for (const [k, path] of Object.entries(self)) out.self[k] = { path, ...(await get(path)) };

  const courses = (await (await fetch(`${location.origin}/api/v1/courses?enrollment_state=active&per_page=50`, { credentials: 'same-origin' })).json())
    .filter((c) => c.id && !c.access_restricted_by_date);
  for (const c of courses) {
    const id = c.id;
    const ctx = `context_codes[]=course_${id}`;
    const ep = {
      course: `courses/${id}?include[]=term&include[]=syllabus_body&include[]=course_progress&include[]=tabs`,
      tabs: `courses/${id}/tabs`,
      modules: `courses/${id}/modules?include[]=items&include[]=content_details&${p}`,
      pages: `courses/${id}/pages?sort=updated_at&order=desc&${p}`,
      assignments: `courses/${id}/assignments?include[]=submission&include[]=all_dates&include[]=overrides&include[]=score_statistics&order_by=due_at&${p}`,
      assignment_groups: `courses/${id}/assignment_groups?include[]=assignments&${p}`,
      quizzes: `courses/${id}/quizzes?${p}`,
      discussion_topics: `courses/${id}/discussion_topics?${p}`,
      announcements: `announcements?${ctx}&start_date=${from}&end_date=${to}&${p}`,
      calendar_events: `calendar_events?${ctx}&type=event&start_date=${from}&end_date=${to}&${p}`,
      calendar_assignments: `calendar_events?${ctx}&type=assignment&start_date=${from}&end_date=${to}&${p}`,
      grading_periods: `courses/${id}/grading_periods`,
      enrollment_self: `courses/${id}/enrollments?user_id=self`,
      submissions_self: `courses/${id}/students/submissions?student_ids[]=self&include[]=submission_comments&${p}`,
      front_page: `courses/${id}/front_page`,
    };
    const entry = { id, name: c.name, course_code: c.course_code, endpoints: {} };
    for (const [k, path] of Object.entries(ep)) entry.endpoints[k] = { path, ...(await get(path)) };
    out.courses.push(entry);
    console.log(`explore: ${c.course_code ?? c.name} done`);
  }

  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'canvas-explore.json' });
  a.click();
  console.log(`canvas-explore.json: ${out.courses.length} courses`);
})().catch((e) => console.error('Explore fixture failed:', e));
