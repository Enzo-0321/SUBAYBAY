(() => {
  const { page, esc, toast } = window.SB;
  const paths = {
    card: "M3 5h18v14H3z M7 10h2v2H7z M6 15h4 M14 10h4 M14 14h3",
    home: "M2 10 12 2l10 8 M4 9v12h16V9 M10 21V12h4v9",
    users: "M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7 M18 14q4 1 4 7",
    user: "M5 21v-1a7 6 0 0 1 14 0v1z M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
    info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v5 M12 7v.5",
    office: "M2 22h20 M5 22V3h14v19 M9 7h.5 M14 7h.5 M9 11h.5 M14 11h.5 M9 15h.5 M14 15h.5 M12 19v3",
    scope: "M3 8V4h4 M17 4h4v4 M3 16v4h4 M17 20h4v-4 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
    pin: "M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    copy: "M9 9h12v12H9z M6 15H3V3h12v3",
    check: "M22 11v1a10 10 0 1 1-6-9 M8 11l4 4L22 4",
    lock: "M4 10h16v11H4z M7 10V7a5 5 0 0 1 10 0v3",
    alert: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 7v6 M12 16v.5"
  };
  const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  function render(me) {
    const captain = me.role === "captain";
    const role = captain ? "Barangay Captain" : "Barangay Secretary";
    const prefix = captain ? "cap" : "sec";
    const active = me.status === "active";
    const status = active ? "Active" : "Inactive";
    const capabilities = [
      captain ? "View report requirements" : "View and submit requirements",
      captain ? "Approve barangay reports" : "Review submission history",
      "Track submission compliance",
      captain ? "Access Barangay Roster records" : "Manage Barangay Roster records"
    ];
    const field = (key, value) => `<span id="${prefix}-acc-${key}">${esc(value)}</span>`;
    const rows = [
      ["card", "Display Name", field("display-name", me.name)],
      ["home", "Assigned Barangay", icon("pin") + field("barangay", me.barangay)],
      ["users", "Role", field("role", role)],
      ["user", "Username", field("username", me.username) + `<button type="button" aria-label="Copy username" title="Copy username">${icon("copy")}</button>`],
      ["info", "Account Status", `<span class="account-state">${field("status", status)}</span>`],
      ["office", "Office Jurisdiction", "DILG Municipal Office - Talisay, CN"],
      ["scope", "Assigned Scope", "Barangay Report Monitoring"]
    ];
    const root = document.getElementById("staff-account");
    root.classList.toggle("inactive", !active);
    root.innerHTML = `
      <section class="account-summary">
        <img alt="" class="account-seal" width="58" height="58" hidden>
        <div class="account-identity">
          <h2>${esc(me.name)} <span class="account-state">●&nbsp; ${status}</span></h2>
          <p>Official ${role} Account • Barangay ${esc(me.barangay)}, Talisay, Camarines Norte • DILG Talisay Municipal Office</p>
        </div>
        <div class="account-tags"><span>Role: ${role}</span><span>ID: ${esc(me.username)}</span></div>
      </section>
      <section class="account-details">
        <h2>Account Details</h2>
        <p>Official ${role} credentials assigned by DILG Talisay.</p>
        <dl>${rows.map(([key,label,value]) => `<div><dt>${icon(key)}${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      </section>
      <aside class="account-help">
        <h2>${icon("alert")}Need help signing in?</h2>
        <p>${role} accounts cannot reset passwords on their own. If you forget your password or get locked out, contact the DILG Municipal Office (Talisay, Camarines Norte) so the Super Admin can reset your password.</p>
        <a href="../viewer/viewer.html#office-contact" target="_blank" rel="noopener">Contact DILG Support Office</a>
      </aside>
      <section class="account-access">
        <h2>System Access &amp; Roles</h2>
        <p>Authorized account capabilities</p>
        <ul>${capabilities.map(text => `<li>${icon("check")}${text}</li>`).join("")}</ul>
        <span>${icon("lock")}Managed by DILG Super Admin</span>
      </section>`;
    const seal = document.querySelector(".sidebar [data-barangay-logo]");
    if (seal?.getAttribute("src")) {
      const image = root.querySelector("img");
      image.onload = () => { image.hidden = false; };
      image.src = seal.src;
      image.alt = seal.alt;
    }
    root.querySelector("button").onclick = async () => {
      try {
        await navigator.clipboard.writeText(me.username);
        toast("Username copied.", "success");
      } catch {
        window.getSelection().selectAllChildren(document.getElementById(prefix + "-acc-username"));
        toast("Username selected. Use Copy to copy it.", "info");
      }
    };
  }
  page("captain:account", render);
  page("secretary:account", render);
})();
