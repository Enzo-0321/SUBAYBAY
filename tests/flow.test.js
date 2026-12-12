const { open, login, sleep, rows, text } = require('./harness');
process.on('unhandledRejection', (e) => { if (!(e && e.handled)) { console.log('  FAIL: genuinely unhandled rejection:', e); process.exitCode = 1; } });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL:', name, extra); } };
const PDF = Buffer.from('%PDF-1.4\n%ui test\n%%EOF');
const click = (p, el) => el.dispatchEvent(new p.win.MouseEvent('click', { bubbles: true, cancelable: true }));
const setv = (p, id, v) => { const el = p.$(id); el.value = v; el.dispatchEvent(new p.win.Event('input', { bubbles: true })); el.dispatchEvent(new p.win.Event('change', { bubbles: true })); };
const submit = (p, form) => form.dispatchEvent(new p.win.Event('submit', { bubbles: true, cancelable: true }));
const attach = (p, id, name, buf) => Object.defineProperty(p.$(id), 'files', { value: [new p.win.File([buf], name)], configurable: true });
const wait = async (fn, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (fn()) return true; await sleep(50); } return false; };
const noerr = (label, p) => ok(`${label}: no JS errors`, p.errors.length === 0, p.errors.join(' | '));

(async () => {
  const [saJar, capJar, secJar, cap2Jar] = await Promise.all([login('superadmin'), login('captain_binanuaan'), login('secretary_binanuaan'), login('captain_poblacion')]);

  /* ---------- super admin: activities CRUD through the UI ---------- */
  let p = await open('super-admin/activities.html', saJar);
  ok('activities: 5 rows', rows(p, 'activities-tbody').length === 5, rows(p, 'activities-tbody').length);
  ok('activities KPI total=5', text(p, 'act-kpi-total') === '5');
  ok('activities KPI assigned 15/15', text(p, 'act-kpi-lgus') === '15 / 15', text(p, 'act-kpi-lgus'));
  ok('activities: pager info', /Showing 1–5 of 5 activities/.test(text(p, 'activities-showing-text')));
  click(p, p.$('btn-open-new-activity'));
  ok('new modal visible + 15 checkboxes', p.$('activity-modal').style.display === 'flex' && p.doc.querySelectorAll('#barangayChecklist input').length === 15);
  ok('new modal: 15/15 selected badge', /15 \/ 15/.test(text(p, 'barangayCountBadge')));
  click(p, p.$('clearAllBarangays')); ok('clear all -> 0 selected', /0 \/ 15/.test(text(p, 'barangayCountBadge')));
  setv(p, 'field-activity-name', 'UI Test Activity'); setv(p, 'field-activity-desc', 'made in test'); setv(p, 'field-frequency', 'MONTHLY'); setv(p, 'field-recurrence-end', p.$('field-deadline-date').value.slice(0,4) + '-12-31');
  submit(p, p.$('activity-form'));
  ok('no barangays -> error shown', p.$('barangayErrorMsg').hidden === false);
  p.doc.querySelectorAll('#barangayChecklist input')[0].checked = true; p.doc.querySelectorAll('#barangayChecklist input')[0].dispatchEvent(new p.win.Event('change', { bubbles: true }));
  submit(p, p.$('activity-form'));
  ok('created -> 6 rows', await wait(() => rows(p, 'activities-tbody').length === 6), rows(p, 'activities-tbody').length);
  setv(p, 'activity-search-input', 'UI Test'); await sleep(250);
  ok('search filters to 1', rows(p, 'activities-tbody').length === 1);
  click(p, p.doc.querySelector('#activities-tbody button[data-act="edit"]'));
  ok('edit modal prefilled', p.$('field-activity-name').value === 'UI Test Activity' && /1 \/ 15/.test(text(p, 'barangayCountBadge')) && p.$('activity-modal-title').textContent.includes('Edit'));
  setv(p, 'field-activity-name', 'UI Test Renamed'); submit(p, p.$('activity-form'));
  ok('edit saved', await wait(() => /UI Test Renamed/.test(text(p, 'activities-tbody'))));
  click(p, p.doc.querySelector('#activities-tbody button[data-act="delete"]'));
  setv(p, 'activity-search-input', ''); 
  ok('deleted -> 5 rows', await wait(() => rows(p, 'activities-tbody').length === 5));
  noerr('activities flow', p); p.close();

  /* ---------- secretary submits through the UI ---------- */
  p = await open('secretary/requirements.html', secJar);
  const rowsBefore = rows(p, 'sec-requirements-tbody');
  ok('secretary requirements: 5 rows (a1,a2,a3,a4,a5)', rowsBefore.length === 5, rowsBefore.length);
  const peace = [...rowsBefore].find(r => /Peace and Order/.test(r.textContent));
  ok('peace row is Pending + Submit button', /Pending/.test(peace.textContent) && !!peace.querySelector('button[data-act="submit"]'));
  click(p, peace.querySelector('button[data-act="submit"]'));
  ok('submit modal opens, late warning shown', p.$('sec-submit-modal').style.display === 'flex' && p.$('sec-late-warning-box').style.display === 'block');
  submit(p, p.$('sec-submit-form'));                                   // no file yet
  ok('no file -> still open', p.$('sec-submit-modal').style.display === 'flex');
  attach(p, 'sec-report-file', 'minutes.pdf', PDF); setv(p, 'sec-report-notes', 'from ui test');
  submit(p, p.$('sec-submit-form'));
  const peaceRow = () => rows(p, 'sec-requirements-tbody').find(r => /Peace and Order/.test(r.textContent));
  ok('submitted -> peace row becomes For Captain Review', await wait(() => /For Captain Review/.test(peaceRow()?.textContent || '')));
  noerr('secretary requirements', p); p.close();

  p = await open('secretary/history.html', secJar);
  ok('history lists the new submission', /Peace and Order/.test(text(p, 'sec-history-tbody')) && /Late/.test(text(p, 'sec-history-tbody')));
  noerr('secretary history', p); p.close();

  p = await open('secretary/dashboard.html', secJar);
  ok('secretary dashboard KPIs', text(p, 'sec-kpi-submitted') !== '0' && /^\d+$/.test(text(p, 'sec-kpi-pending')));
  noerr('secretary dashboard', p); p.close();

  /* ---------- captain approves through the UI ---------- */
  p = await open('captain/approvals.html', capJar);
  ok('captain approvals: 2 pending (a2 + new a3)', rows(p, 'cap-approvals-tbody').length === 2, rows(p, 'cap-approvals-tbody').length);
  const target = rows(p, 'cap-approvals-tbody').find(r => /Peace and Order/.test(r.textContent));
  click(p, target.querySelector('button[data-id]'));
  ok('review modal shows attachment link + notes', p.$('cap-review-modal').style.display === 'flex' && /minutes\.pdf/.test(text(p, 'cap-review-attachment')) && /from ui test/.test(text(p, 'cap-review-summary')));
  click(p, p.$('cap-review-return-btn'));
  ok('return without remarks shows error', p.$('cap-review-error').hidden === false);
  p.$('cap-review-remarks').value = 'ok'; click(p, p.$('cap-review-approve-btn'));
  ok('approved -> 1 left', await wait(() => rows(p, 'cap-approvals-tbody').length === 1));
  noerr('captain approvals', p); p.close();

  p = await open('captain/tracking.html', capJar);
  const trow = rows(p, 'cap-tracking-tbody').find(r => /Peace and Order/.test(r.textContent));
  ok('tracking shows Pending DILG Review', /Pending DILG Review/.test(trow.textContent));
  click(p, trow.querySelector('button[data-id]'));
  ok('timeline modal has 3 events + waiting step', await wait(() => p.doc.querySelectorAll('#cap-timeline-steps .cap-timeline-step').length === 3), p.doc.querySelectorAll('#cap-timeline-steps .cap-timeline-step').length);
  noerr('captain tracking', p); p.close();

  /* ---------- DILG confirms through the UI ---------- */
  p = await open('super-admin/submissions.html', saJar);
  const pend = rows(p, 'submissions-tbody').filter(r => /Pending/.test(r.cells[5].textContent));
  ok('DILG sees pending items incl. new', pend.some(r => /Peace and Order/.test(r.textContent)), pend.length);
  const rev = pend.find(r => /Peace and Order/.test(r.textContent));
  ok('late timing pill on it', /Late/.test(rev.cells[3].textContent));
  click(p, rev.querySelector('button.btn-review-sub'));
  ok('review modal: 0.5 pt + file link', /0\.5/.test(text(p, 'rev-points')) && /submissions\/\d+\/file/.test(p.$('rev-file-link').href));
  click(p, p.$('btn-deny-submission')); await sleep(150);
  ok('deny w/o reason keeps modal open', p.$('submission-review-modal').style.display === 'flex');
  click(p, p.$('btn-confirm-submission'));
  ok('confirmed -> row Confirmed', await wait(() => /Confirmed/.test(rows(p, 'submissions-tbody').find(r => /Peace and Order/.test(r.textContent))?.cells[5].textContent || '')));
  noerr('super-admin submissions', p); p.close();

  /* ---------- rankings / reports ---------- */
  p = await open('super-admin/rankings.html', saJar);
  ok('rankings: 15 rows, rank 1 first', rows(p, 'rankings-tbody').length === 15 && rows(p, 'rankings-tbody')[0].cells[0].textContent.trim() === '1');
  ok('rankings filter options built from data', p.$('rank-activity-filter').options.length >= 5);
  setv(p, 'rank-type-filter', 'QUARTERLY');
  ok('quarterly filter reloads', await wait(() => /Binanuaan/.test(text(p, 'rankings-tbody'))));
  noerr('rankings', p); p.close();

  p = await open('super-admin/reports.html', saJar);
  ok('summary report rendered', rows(p, 'reports-tbody').length > 10 && /On-Time/.test(text(p, 'reports-thead')));
  for (const [type, head] of [['ranking', 'Compliance'], ['delinquent', 'Result']]) {
    setv(p, 'rep-type-select', type); click(p, p.$('btn-generate-report'));
    ok(`report ${type}`, await wait(() => new RegExp(head).test(text(p, 'reports-thead'))), text(p, 'reports-thead'));
  }
  click(p, p.$('btn-print-report')); ok('print triggered', p.win.__printed === true);
  noerr('reports', p); p.close();

  /* ---------- announcements through the UI ---------- */
  p = await open('super-admin/updates.html', saJar);
  ok('updates: 5 rows incl draft', rows(p, 'updates-tbody').length === 5);
  click(p, p.$('btn-open-new-ann'));
  ok('recipient list has 15 barangays', p.doc.querySelectorAll('.brgy-rec-check').length === 15 && /All 15 barangays/.test(text(p, 'recipients-section')));
  setv(p, 'ann-title', 'UI Public Notice'); setv(p, 'ann-message', 'Hello public');
  p.$('aud-public').checked = true; p.$('aud-barangay').checked = false; p.$('aud-barangay').dispatchEvent(new p.win.Event('change', { bubbles: true }));
  ok('recipients hidden when barangays unchecked', p.$('recipients-section').style.display === 'none');
  attach(p, 'ann-file-input', 'notice.pdf', PDF); p.$('ann-file-input').dispatchEvent(new p.win.Event('change', { bubbles: true }));
  submit(p, p.$('announcement-form'));
  ok('published -> 6 rows', await wait(() => rows(p, 'updates-tbody').length === 6));
  ok('shows Public audience + attachment', /UI Public Notice[\s\S]*notice\.pdf/.test(text(p, 'updates-tbody')) && /Public/.test(text(p, 'updates-tbody')));
  noerr('updates', p); p.close();

  /* ---------- account management ---------- */
  p = await open('super-admin/account.html', saJar);
  ok('30 accounts, paged by 10', /Showing 1–10 of 30/.test(text(p, 'accounts-showing-text')) && rows(p, 'accounts-tbody').length === 10);
  ok('pager has 3 pages', p.doc.querySelectorAll('#accounts-pagination button[data-page]').length >= 4);
  click(p, [...p.doc.querySelectorAll('#accounts-pagination button')].find(b => b.textContent === '2')); await sleep(80);
  ok('page 2 info', /Showing 11–20 of 30/.test(text(p, 'accounts-showing-text')));
  setv(p, 'acc-search-input', 'secretary_gabon'); await sleep(250);
  ok('search narrows', rows(p, 'accounts-tbody').length === 1);
  click(p, p.doc.querySelector('#accounts-tbody button[data-act="view"]'));
  submit(p, p.$('account-reset-form'));
  ok('reset password shown', await wait(() => /New password for/.test(text(p, 'acc-reset-result'))), text(p, 'acc-reset-result'));
  ok('profile prefilled', p.$('sa-full-name').value.length > 3);
  noerr('account', p); p.close();

  /* ---------- roster (secretary CRUD) ---------- */
  p = await open('secretary/roster.html', secJar);
  const n0 = rows(p, 'sec-roster-tbody').length;
  ok('secretary roster has full council (paged)', /of 1[89]|of 2\d/.test(text(p, 'sec-roster-showing-text')) && n0 === 10, text(p, 'sec-roster-showing-text'));
  click(p, p.$('btn-open-add-official'));
  setv(p, 'sec-off-name', 'Test Treasurer Old'); setv(p, 'sec-off-position', 'Barangay Treasurer'); setv(p, 'sec-off-term', '2018-2023');
  setv(p, 'sec-off-phone', '0917 000 0000'); submit(p, p.$('sec-official-form'));
  ok('added', await wait(() => /Test Treasurer Old/.test(text(p, 'sec-roster-tbody'))) || (setv(p,'sec-roster-term-filter','2018-2023'), await wait(() => /Test Treasurer Old/.test(text(p, 'sec-roster-tbody')))));
  setv(p, 'sec-off-name', 'dup'); setv(p, 'sec-off-position', 'Barangay Captain'); setv(p, 'sec-off-term', '2023-2026');
  click(p, p.$('btn-open-add-official')); setv(p, 'sec-off-name', 'Another Captain'); setv(p, 'sec-off-position', 'Barangay Captain'); setv(p, 'sec-off-term', '2023-2026'); submit(p, p.$('sec-official-form')); await sleep(400);
  ok('duplicate captain rejected (modal stays open)', p.$('sec-official-modal').style.display === 'flex' && !/Another Captain/.test(text(p, 'sec-roster-tbody')));
  noerr('secretary roster', p); p.close();
  const del = await open('secretary/roster.html', secJar); setv(del, 'sec-roster-term-filter', '2018-2023');
  await sleep(150); const dr = rows(del, 'sec-roster-tbody').find(r => /Test Treasurer Old/.test(r.textContent));
  click(del, dr.querySelector('button[data-act="delete"]')); ok('removed', await wait(() => !/Test Treasurer Old/.test(text(del, 'sec-roster-tbody')))); del.close();

  /* ---------- captain read-only pages + isolation ---------- */
  p = await open('captain/compliance.html', capJar);
  setv(p, 'cap-comp-period-filter', 'year'); setv(p, 'cap-comp-year', String(new Date().getFullYear())); setv(p, 'cap-comp-type-filter', 'all'); await sleep(250);
  ok('captain compliance numbers', /%/.test(text(p, 'cap-comp-rate')) && rows(p, 'cap-compliance-tbody').length >= 4, text(p, 'cap-comp-rate'));
  noerr('captain compliance', p); p.close();
  p = await open('captain/updates.html', capJar);
  ok('captain updates: sees targeted', /Reminder for Binanuaan and Poblacion/.test(text(p, 'cap-updates-list')) && !/Draft:/.test(text(p, 'cap-updates-list')));
  click(p, p.doc.querySelector('#cap-updates-list [data-update-id]')); ok('update modal opens', p.$('cap-update-modal').style.display === 'flex');
  noerr('captain updates', p); p.close();
  p = await open('captain/account.html', capJar);
  ok('captain account + support card', text(p, 'cap-acc-barangay') === 'Binanuaan' && !!p.doc.querySelector('.account-help a'));
  noerr('captain account', p); p.close();

  /* ---------- wrong-portal and signed-out guards ---------- */
  p = await open('super-admin/dashboard.html', capJar, { expectReady: false }); await sleep(600);
  ok('captain on super-admin page is redirected away (no data loaded)', p.doc.body.dataset.ready !== '1'); p.close();

  /* ---------- public viewer ---------- */
  const anon = new (require('jsdom').CookieJar)();
  p = await open('viewer/viewer.html', anon, { expectReady: false }); await sleep(900);
  ok('viewer: 15 barangays in strip', p.doc.querySelectorAll('.barangay-strip li').length === 15);
  ok('viewer: captain cards from DB', p.doc.querySelectorAll('#captain-grid .official-card').length === 15 && /Alberto|Benita|Carlos|Dolores/.test(text(p, 'captain-grid')) , text(p,'captain-grid').slice(0,120));
  ok('viewer: term dropdown from DB', [...p.$('roster-term').options].map(o => o.value).join() === '2023-2026,2018-2023', [...p.$('roster-term').options].map(o => o.value).join());
  ok('viewer: public announcements only (3 incl. my new)', p.doc.querySelectorAll('#announcement-grid article').length === 3, p.doc.querySelectorAll('#announcement-grid article').length);
  ok('viewer: no "Sample" badge visible', ![...p.doc.querySelectorAll('#announcement-grid .badge')].some(b => !b.hidden));
  ok('viewer: attachment link on public notice', !!p.doc.querySelector('#announcement-grid a[href*="public/updates"]'));
  ok('viewer: rankings has 15 rows, ranked ones first', p.doc.querySelectorAll('#rankings-rows tr').length === 15);
  p.$('roster-barangay').value = 'Binanuaan'; p.$('roster-barangay').dispatchEvent(new p.win.Event('change')); await sleep(700);
  ok('viewer: Binanuaan council shown', p.doc.querySelectorAll('#roster-officials .official-card').length === 10 && !/Name to be added/.test(text(p, 'roster-officials').split('Barangay Secretary')[0]), text(p, 'roster-selection'));
  ok('viewer: SK section filled from DB', /SK Chairperson/.test(text(p, 'roster-sk-officials')) && !/Name to be added/.test(text(p, 'roster-sk-officials').slice(0, 200)));
  p.close();

  /* ---------- login page ---------- */
  p = await open('login.html', new (require('jsdom').CookieJar)(), { expectReady: false }); await sleep(300);
  p.$('username').value = 'superadmin'; p.$('password').value = 'wrong'; submit(p, p.$('sign-in')); 
  ok('login page: bad password message', await wait(() => /Invalid username or password/.test(text(p, 'login-status'))), text(p, 'login-status'));
  ok('login page: no default password leaked', !/password: password/i.test(p.doc.body.textContent) );
  p.close();

  console.log(`\nFLOW RESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e); process.exit(2); });
