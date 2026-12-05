// Full fixture refresh: paste into the browser console on a logged-in Canvas tab. Read-only:
// GET requests to your own Canvas only, using your existing login. Downloads two files:
//   canvas-dump-<date>.json    [{ course, assignments }]  (same shape as canvas-dump.json)
//   canvas-grades-<date>.json  [{ course, assignment_groups }]  (same shape as canvas-grades.json)
// Move them to test/fixtures/ (gitignored: they hold your grades, never commit them).
(async () => {
  const get = async (path) => {
    const out = [];
    let url = `${location.origin}/api/v1/${path}`;
    while (url) {
      const res = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (!res.ok) throw new Error(`${res.status} on ${url}`);
      const body = await res.json();
      if (!Array.isArray(body)) return body;
      out.push(...body);
      url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('Link') ?? '')?.[1] ?? null;
    }
    return out;
  };
  const courses = await get('courses?enrollment_state=active&include[]=total_scores&include[]=term&per_page=50');
  const dump = [];
  const grades = [];
  for (const c of courses) {
    if (!c.id || c.access_restricted_by_date) continue;
    const course = {
      id: c.id, name: c.name, course_code: c.course_code,
      apply_assignment_group_weights: c.apply_assignment_group_weights,
      term: c.term ? { name: c.term.name, start_at: c.term.start_at, end_at: c.term.end_at } : null,
      enrollments: (c.enrollments ?? []).filter((e) => e.type === 'student').map((e) => ({
        type: e.type, computed_current_score: e.computed_current_score, computed_final_score: e.computed_final_score,
      })),
    };
    const assignments = await get(`courses/${c.id}/assignments?include[]=submission&per_page=100`);
    const groups = await get(`courses/${c.id}/assignment_groups?per_page=100`);
    dump.push({ course, assignments });
    grades.push({ course, assignment_groups: groups.map((g) => ({ id: g.id, name: g.name, position: g.position, group_weight: g.group_weight, rules: g.rules })) });
  }
  const day = new Date().toISOString().slice(0, 10);
  const save = (name, data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }).click();
  };
  save(`canvas-dump-${day}.json`, dump);
  save(`canvas-grades-${day}.json`, grades);
  console.log(`fixture dump: ${dump.length} courses`);
})().catch((e) => console.error('Fixture dump failed:', e));
