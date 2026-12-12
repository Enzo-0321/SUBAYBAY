/* =====================================================================
   SUBAYBAY core (all staff portals)
   - talks to the PHP API   (window.SB.api)
   - session guard, sidebar user card, clock, sign-out
   - small UI helpers: tables, pager, modals, toasts, selects, dates
   Nothing in here stores data in the browser: everything comes from MySQL.
   ===================================================================== */
(function () {
  "use strict";

  const BASE = document.currentScript.src.replace(/assets\/js\/core\.js.*$/, "");
  const API = BASE + "api/index.php";
  const role = document.body.dataset.role;
  const tab = document.body.dataset.tab;
  const $ = (id) => document.getElementById(id);
  let lastServerActivity = Date.now(), idleTimer = null, sessionCheck = null, signingOut = false;
  const setAuthState = value => { document.body.dataset.authState = value; };
  setAuthState("checking");

  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  /* ------------------ Standardized Event Type / Frequency ----------- */
  const FREQUENCIES = [
    { value: "MONTHLY", label: "Monthly" },
    { value: "WEEKLY", label: "Weekly" },
    { value: "YEARLY", label: "Yearly" },
    { value: "NORMAL", label: "Normal" }
  ];

  const freqLabel = (f) => {
    const key = String(f || "").toUpperCase();
    const match = FREQUENCIES.find((x) => x.value === key);
    if (match) return match.label;
    return f ? String(f).charAt(0).toUpperCase() + String(f).slice(1).toLowerCase() : "—";
  };

  /* ------------------------------ API ------------------------------ */

  async function api(route, method = "GET", body, opts = {}) {
    const [path, query] = route.split("?");
    const url = `${API}?r=${path}${query ? "&" + query : ""}`;
    const headers = { "X-Requested-With": "SubayBay" };
    let payload;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined && body !== null) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    let verb = method;
    if (method === "PUT" || method === "DELETE") {
      headers["X-HTTP-Method-Override"] = method;
      verb = "POST";
    }

    let res;
    try {
      res = await fetch(url, { method: verb, headers, body: payload, credentials: "same-origin", cache: "no-store" });
    } catch (error) {
      if (!opts.silent) toast("Cannot reach the server. Check your connection and try again.", "error");
      error.handled = true;
      throw error;
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { message: "The server sent an unexpected response." }; }

    if (res.status === 401) {
      setAuthState("checking");
      location.replace(BASE + "login.html");
      const error = new Error("Signed out"); error.handled = true; throw error;
    }
    if (res.status === 403 && data.code === "password_change_required" && role === "super-admin") {
      forcePasswordChange();
      throw new Error(data.message);
    }
    if (!res.ok) {
      if (!opts.silent) toast(data.message || "Request failed.", "error");
      const error = new Error(data.message || "Request failed.");
      error.status = res.status;
      error.handled = true;
      throw error;
    }
    lastServerActivity = Date.now();
    scheduleIdleCheck();
    return data;
  }

  function scheduleIdleCheck() {
    clearTimeout(idleTimer);
    if (!window.SB?.me || signingOut) return;
    const seconds = Number(window.SB.me.sessionIdleSeconds) || 7200;
    idleTimer = setTimeout(() => revalidateSession(), Math.max(1000, seconds * 1000 + 2100 - (Date.now() - lastServerActivity)));
  }

  // Hold cached DOM out of view until the restored page is confirmed to belong to the active session.
  function revalidateSession() {
    if (signingOut || !window.SB?.me) return Promise.resolve();
    if (sessionCheck) return sessionCheck;
    setAuthState("checking");
    sessionCheck = (async () => {
      try {
        const me = await api("me", "GET", undefined, {silent:true});
        if (me.role !== role) { location.replace(`${BASE}${me.role}/dashboard.html`); return; }
        if (Number(me.id) !== Number(window.SB.me.id) || me.barangayId !== window.SB.me.barangayId || me.mustChangePassword !== window.SB.me.mustChangePassword) {
          location.reload(); return;
        }
        window.SB.me = me;
        if (!document.hidden) setAuthState("verified");
      } catch { setAuthState("blocked"); }
      finally { sessionCheck = null; }
    })();
    return sessionCheck;
  }

  window.addEventListener("pagehide", () => setAuthState("checking"));
  window.addEventListener("pageshow", event => { if (event.persisted) revalidateSession(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) setAuthState("checking");
    else if (window.SB?.me) revalidateSession();
  });
  window.addEventListener("storage", event => { if (event.key === "subaybay-session-changed") revalidateSession(); });

  const fileHref = (submissionId, inline) =>
    `${API}?r=submissions/${submissionId}/file${inline ? "&inline=1" : ""}`;
  const updateFileHref = (updateId, isPublic) =>
    `${API}?r=${isPublic ? "public/" : ""}updates/${updateId}/file&inline=1`;
  const officialPhotoHref = (officialId, isPublic, version) =>
    `${API}?r=${isPublic ? "public/" : ""}officials/${officialId}/photo${version ? `&v=${encodeURIComponent(version)}` : ""}`;

  function showActivityInstructions(r) {
    $("activity-instructions").textContent = r.description || "";
    const file = $("activity-template-link");
    file.hidden = !r.attachmentName;
    file.textContent = r.attachmentName ? "Activity attachment: " + r.attachmentName : "";
    if (r.attachmentName) file.href = API + "?r=activities/" + r.activityId + "/attachment&inline=1";
    else file.removeAttribute("href");
  }

  function staffOfficialAvatar(o) {
    if (!o.hasPhoto) return `<span class="staff-official-avatar">${esc(o.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase())}</span>`;
    return `<button type="button" class="staff-official-avatar staff-photo-button" data-photo-id="${o.id}" aria-label="View portrait of ${esc(o.name)}"><img width="38" height="38" src="${officialPhotoHref(o.id, false, o.photoVersion)}" alt="" /></button>`;
  }

  function bindStaffPortrait(tbodyId, getOfficials) {
    closeButtons("staff-photo-modal", "staff-photo-close");
    delegate(tbodyId, "button[data-photo-id]", button => {
      const o = getOfficials().find(row => Number(row.id) === Number(button.dataset.photoId));
      if (!o || !o.hasPhoto) return;
      $("staff-photo-full").src = officialPhotoHref(o.id, false, o.photoVersion);
      $("staff-photo-full").alt = `Portrait of ${o.name}`;
      $("staff-photo-name").textContent = o.name;
      $("staff-photo-position").textContent = o.position;
      modal("staff-photo-modal", true);
    });
  }

  // A date window is selected first. Event and activity filters are enabled only once it is valid.
  async function initStaffCompliance(prefix, pg) {
    const el = suffix => $(`${prefix}-comp-${suffix}`);
    const reqs = await api("requirements");
    fillSelect(`${prefix}-comp-activity-filter`, unique(reqs.map(r => r.title)).sort(), "All Activities");
    fillSelect(`${prefix}-comp-type-filter`, FREQUENCIES, "All Event Types");
    const fields = { year: ["year"], month: ["month"], week: ["from", "to"], date: ["date"] };
    const stateKeys = ["period-filter","year","month","from","to","date","type-filter"];
    // Store only date/filter choices in this browser history entry, never account data or report records.
    const saved = history.state?.staffCompliance;
    if (saved) stateKeys.forEach(key => { if (typeof saved[key] === "string") el(key).value = saved[key]; });
    function rememberFilters() {
      try { history.replaceState({...history.state, staffCompliance:Object.fromEntries(stateKeys.map(key => [key, el(key).value]))}, ""); } catch { /* browser may disallow history writes */ }
    }
    let generation = 0;
    function windowDates() {
      const scope = el("period-filter").value;
      const value = key => el(key).value;
      if (scope === "year" && /^\d{4}$/.test(value("year")) && +value("year") >= 1900) return [value("year")+"-01-01", value("year")+"-12-31"];
      if (scope === "month" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value("month"))) {
        const [year, month] = value("month").split("-").map(Number);
        const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return [value("month")+"-01", value("month")+"-"+last];
      }
      if (scope === "week" && value("from") && value("to") && value("from") <= value("to")) return [value("from"), value("to")];
      if (scope === "date" && value("date")) return [value("date"), value("date")];
      return null;
    }
    function syncScope() {
      const active = fields[el("period-filter").value] || [];
      Object.values(fields).flat().forEach(key => {
        el(`${key}-group`).hidden = !active.includes(key);
        el(key).disabled = !active.includes(key);
      });
    }
    function clearResults() {
      ["rate", "earned", "possible"].forEach(key => el(key).textContent = "-");
      pg.set([]);
    }
    async function load() {
      const serial = ++generation, range = windowDates();
      rememberFilters();
      el("type-filter").disabled = !range; el("activity-filter").disabled = !range;
      const invalid = el("period-filter").value === "week" && el("from").value && el("to").value && el("from").value > el("to").value;
      if (!range) { clearResults(); el("date-summary").textContent = invalid ? "Ending date must be on or after the starting date." : "Select a reporting period and date to view compliance results."; return; }
      const q = new URLSearchParams({dateFrom:range[0],dateTo:range[1]});
      if (el("type-filter").value !== "all") q.set("frequency", el("type-filter").value);
      if (el("activity-filter").value !== "all") q.set("title", el("activity-filter").value);
      el("date-summary").textContent = `Reporting deadlines: ${range[0]} to ${range[1]}`;
      const data = await api(`compliance?${q}`);
      if (serial !== generation) return;
      el("rate").textContent = percent(data.rate); el("earned").textContent = points(data.earned); el("possible").textContent = points(data.possible); pg.set(data.rows);
    }
    el("period-filter").addEventListener("change", () => { syncScope(); el("type-filter").value = ({year:"YEARLY",month:"MONTHLY",week:"WEEKLY",date:"NORMAL"})[el("period-filter").value] || "all"; load(); });
    ["year","month","from","to","date","type-filter","activity-filter"].forEach(key => el(key).addEventListener("change", load));
    syncScope(); await load();
  }

  /* ------------------------------ dates ----------------------------- */

  const parse = (s) => (s ? new Date(String(s).replace(" ", "T")) : null);
  const date = (s) => (s ? parse(s).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" }) : "—");
  const dateTime = (s) => (s
    ? parse(s).toLocaleString("en-US", { year: "numeric", month: "short", day: "2-digit", hour: "numeric", minute: "2-digit" })
    : "—");
  const inputDT = (s) => (s ? String(s).slice(0, 16).replace(" ", "T") : "");
  const toLocalInput = (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const points = (n) => Number(n).toFixed(1);
  const percent = (n) => (n === null || n === undefined ? "—" : `${Number(n).toFixed(n % 1 ? 1 : 0)}%`);

  /* --------------------------- tiny UI helpers ---------------------- */

  function toast(message, type = "info") {
    let host = $("sb-toasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "sb-toasts";
      host.style.cssText = "position:fixed;top:16px;right:16px;z-index:100000;display:flex;flex-direction:column;gap:8px;max-width:360px;";
      document.body.appendChild(host);
    }
    const bg = type === "error" ? "#B91C1C" : type === "success" ? "#15803D" : "#1E293B";
    const item = document.createElement("div");
    item.setAttribute("role", type === "error" ? "alert" : "status");
    item.style.cssText = `background:${bg};color:#fff;padding:11px 14px;border-radius:8px;font-size:13px;line-height:1.4;box-shadow:0 6px 18px rgba(15,23,42,.25);`;
    item.textContent = message;
    host.appendChild(item);
    setTimeout(() => item.remove(), type === "error" ? 7000 : 4000);
  }

  /** Simple popup dialog with a message and OK button. */
  function alertModal(message, title = "Notice") {
    let box = $("sb-alert-modal");
    if (!box) {
      box = document.createElement("div");
      box.id = "sb-alert-modal";
      box.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:100002;display:none;align-items:center;justify-content:center;padding:16px;";
      box.innerHTML = `
        <div role="alertdialog" aria-modal="true" aria-labelledby="sb-alert-title" style="background:#fff;border-radius:12px;padding:24px;width:100%;max-width:420px;box-shadow:0 20px 40px rgba(15,23,42,.22);font-family:inherit;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <h3 id="sb-alert-title" style="margin:0;font-size:16px;font-weight:700;color:#0F172A;"></h3>
            <button type="button" id="sb-alert-close" aria-label="Close" style="background:none;border:none;font-size:20px;line-height:1;color:#64748B;cursor:pointer;padding:2px 6px;">&times;</button>
          </div>
          <p id="sb-alert-msg" style="margin:0 0 20px;font-size:14px;color:#334155;line-height:1.55;"></p>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" id="sb-alert-ok" style="height:36px;padding:0 18px;border:none;border-radius:8px;background:#D31B33;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">OK</button>
          </div>
        </div>`;
      document.body.appendChild(box);
      const hide = () => modal("sb-alert-modal", false);
      $("sb-alert-ok").addEventListener("click", hide);
      $("sb-alert-close").addEventListener("click", hide);
      box.addEventListener("click", (e) => { if (e.target === box) hide(); });
    }
    $("sb-alert-title").textContent = title;
    $("sb-alert-msg").textContent = message;
    modal("sb-alert-modal", true);
    $("sb-alert-ok").focus();
  }


  /** Reusable confirmation dialog matching the SUBAYBAY modal theme. Returns Promise<boolean>. */
  function confirmModal({
    title = "Confirm Action",
    message = "Are you sure you want to continue?",
    confirmText = "Confirm",
    cancelText = "Cancel",
    danger = false
  } = {}) {
    return new Promise((resolve) => {
      let box = $("sb-confirm-modal");
      if (!box) {
        box = document.createElement("div");
        box.id = "sb-confirm-modal";
        box.style.cssText = "position:fixed;inset:0;background:rgba(11,19,36,.72);backdrop-filter:blur(4px);z-index:100003;display:none;align-items:center;justify-content:center;padding:16px;";
        box.innerHTML = `
          <div role="alertdialog" aria-modal="true" aria-labelledby="sb-confirm-title" style="background:#fff;border-radius:14px;width:100%;max-width:440px;overflow:hidden;box-shadow:0 24px 60px rgba(11,19,36,.32);font-family:inherit;border:1px solid #E2E8F0;">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:18px 22px;background:linear-gradient(130deg,#0F172A,#1E3554);border-bottom:3px solid #D31B33;color:#fff;">
              <h3 id="sb-confirm-title" style="margin:0;font-size:16px;font-weight:700;color:#fff;"></h3>
              <button type="button" id="sb-confirm-close" aria-label="Close" style="width:32px;height:32px;display:grid;place-items:center;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);border-radius:50%;font-size:18px;line-height:1;color:#fff;cursor:pointer;">&times;</button>
            </div>
            <div style="padding:20px 22px;">
              <p id="sb-confirm-msg" style="margin:0;font-size:14px;color:#334155;line-height:1.55;"></p>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;padding:14px 22px;background:#F8FAFC;border-top:1px solid #E2E8F0;">
              <button type="button" id="sb-confirm-cancel" style="height:36px;padding:0 16px;border:none;border-radius:8px;background:#D31B33;color:#fff;font-size:13px;font-weight:600;cursor:pointer;"></button>
              <button type="button" id="sb-confirm-ok" style="height:36px;padding:0 18px;border:none;border-radius:8px;background:#1D4ED8;color:#fff;font-size:13px;font-weight:600;cursor:pointer;"></button>
            </div>
          </div>`;
        document.body.appendChild(box);
      }

      $("sb-confirm-title").textContent = title;
      $("sb-confirm-msg").textContent = message;
      $("sb-confirm-ok").textContent = confirmText;
      $("sb-confirm-cancel").textContent = cancelText;
      
      const okBtn = $("sb-confirm-ok");
      const cancelBtn = $("sb-confirm-cancel");
      const closeBtn = $("sb-confirm-close");
      if (danger) {
        okBtn.style.background = "#D31B33";
        cancelBtn.style.background = "#F1F5F9";
        cancelBtn.style.color = "#334155";
      } else {
        okBtn.style.background = "#1D4ED8";
        cancelBtn.style.background = "#D31B33";
        cancelBtn.style.color = "#FFFFFF";
      }

      const finish = (val) => {
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        closeBtn.removeEventListener("click", onCancel);
        box.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey);
        modal("sb-confirm-modal", false);
        resolve(val);
      };
      const onOk = () => finish(true);
      const onCancel = () => finish(false);
      const onBackdrop = (e) => { if (e.target === box) finish(false); };
      const onKey = (e) => { if (e.key === "Escape") finish(false); };

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      closeBtn.addEventListener("click", onCancel);
      box.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey);

      modal("sb-confirm-modal", true);
      okBtn.focus();
    });
  }

  const openModals = [];
  function modal(id, visible) {
    const el = $(id);
    if (!el) return;
    el.hidden = !visible;
    el.classList.toggle("open", visible);
    el.style.display = visible ? "flex" : "none";
    const at = openModals.indexOf(id);
    if (visible && at === -1) openModals.push(id);
    if (!visible && at !== -1) openModals.splice(at, 1);
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openModals.length) modal(openModals[openModals.length - 1], false);
  });
  function closeButtons(modalId, ...buttonIds) {
    buttonIds.forEach((b) => $(b)?.addEventListener("click", () => modal(modalId, false)));
  }

  function fillSelect(id, items, allLabel, placeholderLabel) {
    const select = $(id);
    if (!select) return;
    const previous = select.value;
    const options = [];
    if (placeholderLabel) options.push(`<option value="">${esc(placeholderLabel)}</option>`);
    if (allLabel) options.push(`<option value="all">${esc(allLabel)}</option>`);
    items.forEach((item) => {
      const v = typeof item === "object" ? item.value : item;
      const l = typeof item === "object" ? item.label : item;
      options.push(`<option value="${esc(v)}">${esc(l)}</option>`);
    });
    select.innerHTML = options.join("");
    if (placeholderLabel) {
      select.value = "";
    } else if ([...select.options].some((o) => o.value === previous)) {
      select.value = previous;
    }
  }

  const unique = (list) => [...new Set(list.filter((x) => x !== null && x !== undefined && x !== ""))];

  function tableRenderer(tbodyId, rowFn, emptyMessage = "No records found.") {
    const tbody = $(tbodyId);
    const cols = tbody.closest("table")?.querySelectorAll("thead th").length || 1;
    return (rows) => {
      tbody.innerHTML = rows.length
        ? rows.map((r) => `<tr>${rowFn(r)}</tr>`).join("")
        : `<tr><td colspan="${cols}" style="text-align:center;color:#64748B;padding:28px 12px;">${esc(emptyMessage)}</td></tr>`;
    };
  }

  function delegate(containerId, selector, handler) {
    const box = $(containerId);
    if (!box) return;
    box.addEventListener("click", (e) => {
      const hit = e.target.closest(selector);
      if (hit && box.contains(hit)) handler(hit, e);
    });
  }

  /* ------------------------------- pager ---------------------------- */

  const PAGER_CLASSES = {
    "super-admin": { nav: "page-btn", num: "page-btn" },
    captain: { nav: "cap-page-btn", num: "cap-page-num" },
    secretary: { nav: "sec-page-btn", num: "sec-page-btn" }
  };

  /**
   * Client-side paging for a list that the API already returned.
   * Strictly caps display at a maximum of 10 records per page.
   * Hides Previous / page number / Next controls when total records <= 10.
   * Centers pagination controls below the table when total records > 10.
   */
  function pager(anchorId, render, { size = 10, noun = "results" } = {}) {
    const pageSize = Math.min(10, Math.max(1, Number(size) || 10));
    const anchor = $(anchorId);
    const section = anchor.closest("section") || anchor.parentElement.parentElement;
    const info = section.querySelector('[id$="showing-text"], [id$="count-info"]');
    const controls = section.querySelector('[class*="pagination-controls"], [class$="-pagination"], [id$="-pagination"]');
    const cls = PAGER_CLASSES[role] || PAGER_CLASSES["super-admin"];
    let items = [];
    let page = 1;

    function draw() {
      const total = items.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.min(Math.max(1, page), pages);
      const from = total ? (page - 1) * pageSize + 1 : 0;
      const to = Math.min(total, page * pageSize);
      render(items.slice((page - 1) * pageSize, page * pageSize));

      if (info) {
        info.textContent = total ? `Showing ${from}–${to} of ${total} ${noun}` : `No ${noun} found`;
      }
      if (!controls) return;

      if (total <= pageSize) {
        controls.innerHTML = "";
        controls.style.display = "none";
        return;
      }

      controls.style.display = "flex";
      const start = Math.max(1, Math.min(page - 2, pages - 4));
      const numbers = [];
      for (let n = start; n <= Math.min(pages, start + 4); n++) {
        numbers.push(`<button type="button" class="${cls.num} ${n === page ? "active" : ""}" data-page="${n}">${n}</button>`);
      }
      controls.innerHTML =
        `<button type="button" class="${cls.nav}" data-page="${page - 1}" ${page === 1 ? "disabled" : ""}>Previous</button>` +
        numbers.join("") +
        `<button type="button" class="${cls.nav}" data-page="${page + 1}" ${page === pages ? "disabled" : ""}>Next</button>`;
    }

    controls?.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-page]");
      if (!b || b.disabled) return;
      page = Number(b.dataset.page);
      draw();
    });

    return {
      set(list) { items = Array.isArray(list) ? list : []; page = 1; draw(); },
      showItem(id) { const i = items.findIndex(item => Number(item.id) === Number(id)); if (i >= 0) { page = Math.floor(i / pageSize) + 1; draw(); } },
      refresh() { draw(); }
    };
  }

  /* ------------------------------ badges ---------------------------- */

  const STATUS_TONE = {
    pending_captain: "amber", returned: "amber", pending_dilg: "gray", confirmed: "green", denied: "red",
    pending: "amber", revision: "amber", captain: "amber", submitted: "gray", overdue: "red"
  };
  const pill = (label, tone) => `<span class="pill pill-${tone}">${esc(label)}</span>`;
  const statusPill = (key, label) => pill(label, STATUS_TONE[key] || "gray");
  const timingPill = (timing) => timing
    ? `<span class="timing-sub-pill timing-sub-${timing === "late" ? "late" : "ontime"}">${timing === "late" ? "Late" : "On time"}</span>`
    : "";
  const fileLink = (sub) => (sub.fileName
    ? `<a class="file-link-chip" href="${fileHref(sub.id ?? sub.submissionId, true)}" target="_blank" rel="noopener">${esc(sub.fileName)}</a>`
    : "—");

  /* -------------------- forced password change (production) --------- */

  let passwordPromptOpen = false;
  function forcePasswordChange() {
    if (passwordPromptOpen) return;
    passwordPromptOpen = true;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.75);z-index:100001;display:flex;align-items:center;justify-content:center;padding:16px;";
    box.innerHTML = `
      <form id="sb-force-pw" style="background:#fff;border-radius:12px;padding:26px;width:100%;max-width:400px;font-family:inherit;">
        <h3 style="margin:0 0 6px;font-size:18px;color:#0F172A;">Choose a new password</h3>
        <p style="margin:0 0 16px;font-size:13px;color:#475569;line-height:1.5;">You are using a temporary password. Set your own password to continue.
          Use at least 8 characters with a letter and a number.</p>
        <label style="font-size:12px;font-weight:600;color:#334155;">Temporary (current) password</label>
        <input id="sb-pw-cur" type="password" required autocomplete="current-password" style="width:100%;box-sizing:border-box;margin:4px 0 12px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <label style="font-size:12px;font-weight:600;color:#334155;">New password</label>
        <input id="sb-pw-new" type="password" required minlength="8" autocomplete="new-password" style="width:100%;box-sizing:border-box;margin:4px 0 12px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <label style="font-size:12px;font-weight:600;color:#334155;">Confirm new password</label>
        <input id="sb-pw-confirm" type="password" required minlength="8" autocomplete="new-password" style="width:100%;box-sizing:border-box;margin:4px 0 16px;padding:9px 10px;border:1px solid #CBD5E1;border-radius:6px;">
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button type="button" id="sb-pw-out" class="btn-outline">Sign out</button>
          <button type="submit" class="btn-crimson">Save password</button>
        </div>
      </form>`;
    document.body.appendChild(box);
    $("sb-pw-cur").focus();
    $("sb-pw-out").addEventListener("click", signOut);
    $("sb-force-pw").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("sb-pw-new").value !== $("sb-pw-confirm").value) return toast("The new passwords do not match.", "error");
      try {
        await api("password", "PUT", { currentPassword: $("sb-pw-cur").value, newPassword: $("sb-pw-new").value });
        toast("Password changed.", "success");
        location.reload();
      } catch { /* api() already showed the reason */ }
    });
  }

  async function signOut(event) {
    event?.preventDefault();
    const ok = await confirmModal({
      title: "Sign Out",
      message: "Are you sure you want to sign out?",
      confirmText: "Sign Out",
      cancelText: "Cancel"
    });
    if (!ok) return;
    signingOut = true;
    try {
      await api("logout", "POST", undefined, { silent: true });
      clearTimeout(idleTimer); setAuthState("checking");
      try { localStorage.setItem("subaybay-session-changed", String(Date.now())); } catch { /* storage may be blocked */ }
      location.replace(BASE + "viewer/viewer.html");
    } catch {
      signingOut = false; scheduleIdleCheck();
      toast("Sign out failed. Please check your connection and try again.", "error");
    }
  }

  /* ------------------------------ boot ------------------------------ */

  const SB = {
    BASE, API, api, $, esc, role, tab, me: null, pages: {},
    FREQUENCIES, freqLabel,
    date, dateTime, inputDT, toLocalInput, points, percent, parse,
    toast, alertModal, confirmModal, modal, closeButtons, fillSelect, unique, tableRenderer, delegate, pager,
    pill, statusPill, timingPill, fileLink, fileHref, updateFileHref, showActivityInstructions, officialPhotoHref, staffOfficialAvatar, bindStaffPortrait, initStaffCompliance,
    page(key, fn) { SB.pages[key] = fn; },
    onChange(ids, fn) {
      ids.forEach((id) => {
        const el = $(id);
        el?.addEventListener(el.tagName === "INPUT" ? "input" : "change", fn);
      });
    }
  };
  window.SB = SB;

  window.addEventListener("unhandledrejection", (event) => {
    if (event.reason && event.reason.handled) event.preventDefault();
  });

  function tickClock() {
    const text = new Date().toLocaleString("en-US", {
      timeZone: "Asia/Manila", weekday: "long", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
    });
    document.querySelectorAll(".live-date").forEach((el) => { el.textContent = text; });
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".btn-signout")) signOut(e);
  });

  document.addEventListener("DOMContentLoaded", async () => {
    tickClock();
    setInterval(tickClock, 30000);

    let me;
    try { me = await api("me"); } catch { setAuthState("blocked"); return; }
    SB.me = me;

    if (me.role !== role) {
      location.replace(`${BASE}${me.role}/dashboard.html`);
      return;
    }
    scheduleIdleCheck();
    setAuthState("verified");
    const card = {
      ".user-name": me.name,
      ".user-email": me.username,
      ".user-role": me.role === "super-admin" ? "DILG Municipal Head" : `Brgy. ${me.barangay}`
    };
    Object.entries(card).forEach(([sel, text]) => { const el = document.querySelector(sel); if (el) el.textContent = text; });
    document.querySelectorAll('[data-bind="barangay"]').forEach((el) => { el.textContent = me.barangay || ""; });

    const barangayLogos = document.querySelectorAll("[data-barangay-logo]");
    if (barangayLogos.length && me.barangay) {
      const logoFiles = new Map([
        ["Binanuaan", "binanuaan_logo.png"],
        ["Caawigan", "caawigan_logo.jpg"],
        ["Cahabaan", "cahabaan_logo.png"],
        ["Calintaan", "calintaan_logo.png"],
        ["Del Carmen", "delcarmen_logo.png"],
        ["Gabon", "gabon_logo.png"],
        ["Itomang", "itomang_logo.png"],
        ["Poblacion", "poblacion_logo.jpg"],
        ["San Francisco", "sanfrancisco_logo.png"],
        ["San Isidro", "sanisidro_logo.png"],
        ["San Jose", "sanjose_logo.png"],
        ["San Nicolas", "sannicola_logo.png"],
        ["Santa Cruz", "stacruz_logo.png"],
        ["Santa Elena", "staelena_logo.png"],
        ["Santo Niño", "stonino_logo.png"],
        ["Santo Nino", "stonino_logo.png"]
      ]);
      const filename = logoFiles.get(me.barangay.trim().normalize("NFC"));
      if (filename) barangayLogos.forEach(barangayLogo => {
        barangayLogo.alt = `${me.barangay} Barangay Logo`;
        barangayLogo.addEventListener("load", () => { barangayLogo.hidden = false; }, { once: true });
        barangayLogo.src = `${BASE}assets/img/barangay-logos/${filename}`;
      });
    }

    if (me.mustChangePassword && me.role === "super-admin") { forcePasswordChange(); return; }

    const init = SB.pages[`${role}:${tab}`];
    let state = "1";
    if (init) {
      try { await init(me); } catch (error) { console.error(error); state = "error"; }
    }
    document.body.dataset.ready = state;
  });
})();
