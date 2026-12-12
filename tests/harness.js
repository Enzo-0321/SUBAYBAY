const { JSDOM, CookieJar, VirtualConsole } = require('jsdom');
// Base address of the installed site, e.g. http://localhost/subaybay  (no trailing slash)
const ROOT = (process.env.SUBAYBAY_URL || 'http://localhost/subaybay').replace(/\/$/, '');
const ORIGIN = ROOT;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const errors = [];

async function nodeFormData(fd, win) {
  const out = new FormData();
  for (const [k, v] of fd.entries()) {
    if (typeof v === 'string') { out.append(k, v); continue; }
    const buf = await new Promise((res, rej) => { const fr = new win.FileReader(); fr.onload = () => res(Buffer.from(fr.result)); fr.onerror = rej; fr.readAsArrayBuffer(v); });
    out.append(k, new Blob([buf]), v.name);
  }
  return out;
}

function makeFetch(win, jar) {
  return async (url, opts = {}) => {
    const abs = new URL(url, win.location.href).href;
    const headers = new Headers(opts.headers || {});
    const cookie = jar.getCookieStringSync(abs);
    if (cookie) headers.set('cookie', cookie);
    let body = opts.body;
    if (body && body.constructor && body.constructor.name === 'FormData') body = await nodeFormData(body, win);
    const res = await fetch(abs, { ...opts, headers, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) jar.setCookieSync(c, abs);
    return res;
  };
}

async function open(path, jar, { settle = true, expectReady = true } = {}) {
  const vc = new VirtualConsole();
  const pageErrors = [];
  vc.on('jsdomError', (e) => { if (!/Not implemented: (navigation|HTMLDialogElement|window.print|HTMLFormElement)/i.test(e.message)) pageErrors.push('jsdomError: ' + (e.detail?.message || e.message)); });
  vc.on('error', (...a) => pageErrors.push('console.error: ' + a.join(' ')));
  const dom = await JSDOM.fromURL(ROOT + '/' + path, {
    runScripts: 'dangerously', resources: 'usable', cookieJar: jar, virtualConsole: vc, pretendToBeVisual: true,
    beforeParse(win) {
      win.fetch = makeFetch(win, jar);
      win.matchMedia = win.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      win.confirm = () => true; win.alert = () => {}; win.print = () => { win.__printed = true; };
      win.scrollTo = () => {};
      if (!win.HTMLDialogElement?.prototype.showModal) { /* viewer uses <dialog> */
        win.HTMLElement.prototype.showModal = function () { this.open = true; };
        win.HTMLElement.prototype.close = function () { this.open = false; };
      }
    }
  });
  const win = dom.window;
  if (expectReady) {
    for (let i = 0; i < 100 && !win.document.body.dataset.ready; i++) await sleep(50);
    if (!win.document.body.dataset.ready) pageErrors.push('page never became ready');
    if (win.document.body.dataset.ready === 'error') pageErrors.push('page init threw');
  }
  if (settle) await sleep(80);
  return { win, doc: win.document, errors: pageErrors, $: (id) => win.document.getElementById(id), close: () => win.close() };
}

async function login(username, password = 'ChangeMe@2026') {
  const jar = new CookieJar();
  const res = await fetch(ORIGIN + '/api/index.php?r=login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SubayBay' }, body: JSON.stringify({ username, password }) });
  for (const c of res.headers.getSetCookie()) jar.setCookieSync(c, ROOT + '/api/index.php');
  if (!res.ok) throw new Error('login failed ' + username + ' ' + res.status);
  return jar;
}
const rows = (page, id) => [...page.$(id).querySelectorAll('tr')].filter(r => !r.querySelector('td[colspan]'));
const text = (page, id) => (page.$(id)?.textContent || '').replace(/\s+/g, ' ').trim();
module.exports = { open, login, sleep, rows, text, ORIGIN, JSDOM, CookieJar };
