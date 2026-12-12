/* Sign-in for the login page and the public viewer's sign-in popup.
   Talks to the PHP API; works from any folder (XAMPP sub-folder or a site root). */
const SubaybayAuth = (() => {
  const BASE = document.currentScript.src.replace(/assets\/js\/auth\.js.*$/, '');
  const API = BASE + 'api/index.php';

  async function login(username, password) {
    try {
      const response = await fetch(`${API}?r=login`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'SubayBay' },
        body: JSON.stringify({ username: (username || '').trim(), password })
      });
      let data = {};
      try { data = await response.json(); } catch { /* not JSON */ }
      if (!response.ok || !data.role) {
        return { ok: false, message: data.message || 'Sign-in failed. Please try again.' };
      }
      const dashboard = `${BASE}${data.role}/dashboard.html`;
      return { ok: true, user: { ...data, home: dashboard } };
    } catch {
      return { ok: false, message: 'Cannot reach the server. Check that Apache and MySQL are running.' };
    }
  }

  return { login };
})();
