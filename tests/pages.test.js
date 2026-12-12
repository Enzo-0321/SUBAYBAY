const { open, login, rows, text } = require('./harness');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL:', name, extra); } };
const STALE = /Mar 27, 2026|Thursday, Mar|Talisay Proper|Sample announcement/;

(async () => {
  const plan = {
    'superadmin': ['super-admin', ['dashboard','activities','submissions','roster','rankings','reports','updates','account']],
    'captain_binanuaan': ['captain', ['dashboard','requirements','approvals','tracking','roster','compliance','updates','account']],
    'secretary_binanuaan': ['secretary', ['dashboard','requirements','history','roster','compliance','updates','account']],
  };
  for (const [user, [role, tabs]] of Object.entries(plan)) {
    const jar = await login(user);
    for (const tab of tabs) {
      const p = await open(`${role}/${tab}.html`, jar);
      const label = `${role}/${tab}`;
      ok(`${label}: no JS errors`, p.errors.length === 0, p.errors.join(' | '));
      ok(`${label}: ready`, p.doc.body.dataset.ready === '1');
      ok(`${label}: sidebar user filled`, !/Loading/.test(text(p, 'app-shell')) && p.doc.querySelector('.user-name').textContent.length > 3);
      ok(`${label}: clock filled`, [...p.doc.querySelectorAll('.live-date')].every(e => /\d{4}/.test(e.textContent)) );
      ok(`${label}: no stale mock text`, !STALE.test(p.doc.body.textContent));
      if ((role === 'captain' || role === 'secretary') && tab === 'account') {
        ok(`${label}: no self-service password form`, !p.doc.querySelector('#sb-password-form'));
      }
      p.close();
    }
  }
  console.log(`\nPAGE LOAD RESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
