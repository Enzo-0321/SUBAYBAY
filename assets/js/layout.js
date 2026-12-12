/* Builds the sidebar for the signed-in staff portals.
   The user card starts empty and is filled by core.js from the server (api: me). */
document.addEventListener("DOMContentLoaded", () => {
  const layoutHost = document.getElementById("app-shell");
  if (!layoutHost) return;

  const role = document.body.dataset.role;   // "super-admin" | "captain" | "secretary"
  const activeTab = document.body.dataset.tab;

  const menus = {
    "super-admin": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "activities", label: "Activities", href: "activities.html" },
      { key: "submissions", label: "Submissions", href: "submissions.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "rankings", label: "Rankings", href: "rankings.html" },
      { key: "reports", label: "Reports", href: "reports.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ],
    "captain": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "requirements", label: "Requirements", href: "requirements.html" },
      { key: "approvals", label: "Report Approvals", href: "approvals.html" },
      { key: "tracking", label: "Report Tracking", href: "tracking.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "compliance", label: "Compliance", href: "compliance.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ],
    "secretary": [
      { key: "dashboard", label: "Dashboard", href: "dashboard.html" },
      { key: "requirements", label: "Requirements", href: "requirements.html" },
      { key: "history", label: "Submission History", href: "history.html" },
      { key: "roster", label: "Barangay Roster", href: "roster.html" },
      { key: "compliance", label: "Compliance", href: "compliance.html" },
      { key: "updates", label: "Updates", href: "updates.html" },
      { key: "account", label: "Account", href: "account.html" }
    ]
  };

  const isBarangayStaff = role === "captain" || role === "secretary";
  const navItems = menus[role] || [];
  const sidebar = document.createElement("aside");
  sidebar.className = "sidebar";
  sidebar.innerHTML = `
    <div class="sidebar-brand">
      ${isBarangayStaff
        ? '<img class="brand-logo" alt="" data-barangay-logo hidden />'
        : '<img src="../assets/img/dilg-logo.png" alt="DILG Seal" class="brand-logo" />'}
      <div class="brand-title">SUBAYBAY</div>
      <div class="brand-sub">DILG MUNICIPAL OFFICE - TALISAY, CN</div>
      <div class="brand-desc">Barangay Report Monitoring</div>
    </div>
    <nav class="sidebar-nav">
      ${navItems.map(item => `
        <a href="${item.href}" class="sidebar-link ${item.key === activeTab ? "active" : ""}">${item.label}</a>
      `).join("")}
    </nav>
    <div class="sidebar-footer">
      <div class="user-card">
        <div class="user-avatar" aria-hidden="true">
          <img src="../assets/img/profile_icon.png" alt="" width="34" height="34" />
        </div>
        <div class="user-meta">
          <div class="user-name">Loading…</div>
          <div class="user-email"></div>
          <div class="user-role"></div>
        </div>
      </div>
      <a href="../viewer/viewer.html" class="btn-signout">↪ Sign Out</a>
    </div>
  `;
  layoutHost.prepend(sidebar);

  // Share one responsive navigation drawer across all signed-in portals.
  if (role === "super-admin" || isBarangayStaff) {
    sidebar.id = "sa-navigation";
    sidebar.querySelector(".sidebar-nav").setAttribute("aria-label", isBarangayStaff ? `Barangay ${role} navigation` : "Super Admin navigation");
    sidebar.querySelector(".sidebar-link.active")?.setAttribute("aria-current", "page");
    const main = layoutHost.querySelector(".main-content");
    const mobileBar = document.createElement("div");
    mobileBar.className = "sa-mobile-bar";
    mobileBar.hidden = true;
    mobileBar.innerHTML = `
      <button type="button" class="sa-menu-toggle" aria-label="Open navigation" aria-controls="sa-navigation" aria-expanded="false">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        <span>Menu</span>
      </button>
      <div class="sa-mobile-brand"><strong>SUBAYBAY</strong>${isBarangayStaff ? '<span data-bind="barangay">Barangay Portal</span>' : '<span>DILG Talisay</span>'}</div>
      <img src="../assets/img/dilg-logo.png" alt="DILG Seal" width="38" height="38" ${isBarangayStaff ? 'data-barangay-logo' : ''} />`;
    layoutHost.prepend(mobileBar);

    const backdrop = document.createElement("div");
    backdrop.className = "sa-nav-backdrop";
    backdrop.hidden = true;
    backdrop.setAttribute("aria-hidden", "true");
    layoutHost.insertBefore(backdrop, sidebar);

    const close = document.createElement("button");
    close.type = "button";
    close.className = "sa-menu-close";
    close.hidden = true;
    close.setAttribute("aria-label", "Close navigation");
    close.textContent = "×";
    sidebar.prepend(close);

    const toggle = mobileBar.querySelector(".sa-menu-toggle");
    const compact = window.matchMedia("(max-width: 1024px)");
    function setDrawer(open, restoreFocus = false) {
      open = open && compact.matches;
      mobileBar.hidden = !compact.matches;
      close.hidden = !compact.matches;
      layoutHost.classList.toggle("sa-nav-open", open);
      document.body.classList.toggle("sa-drawer-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      backdrop.hidden = !open;
      sidebar.inert = compact.matches && !open;
      main.inert = open;
      mobileBar.inert = open;
      if (open) close.focus();
      else if (restoreFocus && compact.matches) toggle.focus();
    }

    toggle.addEventListener("click", () => setDrawer(true));
    close.addEventListener("click", () => setDrawer(false, true));
    backdrop.addEventListener("click", () => setDrawer(false, true));
    compact.addEventListener("change", () => setDrawer(false));
    sidebar.addEventListener("keydown", event => {
      if (!layoutHost.classList.contains("sa-nav-open")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawer(false, true);
      } else if (event.key === "Tab") {
        const items = [...sidebar.querySelectorAll("button, a[href]")];
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    });
    setDrawer(false);
  }
});
