/* SUBAYBAY - Barangay Captain pages. Every table and number comes from the API. */
(function () {
  "use strict";
  const { api, $, esc, date, dateTime, toast, confirmModal, modal, closeButtons, fillSelect, unique,
          tableRenderer, delegate, pager, pill, statusPill, fileLink, points, percent,
          FREQUENCIES, freqLabel, SB } = Object.assign({}, window.SB, { SB: window.SB });

  const POSITIONS = ["Barangay Captain", "Barangay Kagawad", "Barangay Secretary", "Barangay Treasurer",
                     "SK Chairperson", "SK Kagawad", "SK Secretary", "SK Treasurer"];
  const termLabel = (t) => String(t).replace("-", "–");
  const preview = (text, n = 140) => (text.length > n ? text.slice(0, n - 1) + "…" : text);
  const debounced = (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

  const scopeLabel = (u, me) => (u.targeted ? me.barangay : "All Barangays");

  /* ============================== DASHBOARD ============================== */
  SB.page("captain:dashboard", async (me) => {
    const d = await api("dashboard");
    $("cap-kpi-awaiting").textContent = d.kpis.awaiting;
    $("cap-kpi-pending-dilg").textContent = d.kpis.pendingDilg;
    $("cap-kpi-confirmed").textContent = d.kpis.confirmed;

    const renderAwaiting = tableRenderer("cap-dashboard-awaiting-tbody", (s) => `
      <td><strong>${esc(s.activity)}</strong></td>
      <td>${esc(s.period)}</td>
      <td>${dateTime(s.deadline)}</td>
      <td>${dateTime(s.sentAt)}</td>
      <td style="text-align:right;white-space:nowrap;"><a href="approvals.html" class="cap-btn-crimson" style="text-decoration:none;">Review</a></td>`,
      "No reports are waiting for your approval.");
    pager("cap-dashboard-awaiting-tbody", renderAwaiting, { size: 10, noun: "reports" }).set(d.awaiting);

    const renderRecent = tableRenderer("cap-dashboard-activity-tbody", (s) => `
      <td><strong>${esc(s.activity)}</strong></td>
      <td>${esc(s.period)}</td>
      <td>${statusPill(s.status, s.statusLabel)}</td>
      <td>${dateTime(s.updatedAt)}</td>`, "No report activity yet.");
    pager("cap-dashboard-activity-tbody", renderRecent, { size: 10, noun: "records" }).set(d.recent);

    $("cap-dashboard-updates-list").innerHTML = d.updates.length
      ? d.updates.map((u) => `
        <div class="cap-update-item">
          <div class="cap-update-meta">
            <span class="${u.targeted ? "cap-scope-brgy" : "cap-scope-all"}">${esc(scopeLabel(u, me))}</span>
            <span class="cap-update-date">${date(u.publishedAt)}</span>
          </div>
          <div class="cap-update-title">${esc(u.title)}</div>
          <div class="cap-update-body">${esc(preview(u.body))}</div>
        </div>`).join("")
      : `<p class="muted-hint" style="padding:12px 0;">No announcements yet.</p>`;
  });

  /* ============================= REQUIREMENTS ============================ */
  SB.page("captain:requirements", async () => {
    const reqs = await api("requirements");
    fillSelect("cap-req-type-filter", FREQUENCIES, "All Event Types");
    fillSelect("cap-req-status-filter", [
      { value: "due", label: "Due Soon" }, { value: "open", label: "Open" },
      { value: "submitted", label: "Submitted" }, { value: "revision", label: "Needs Revision" },
      { value: "overdue", label: "Overdue" }], "All Statuses");

    const render = tableRenderer("cap-requirements-tbody", (r) => `
      <td><strong>${esc(r.title)}</strong><div class="muted-hint">${esc(preview(r.description, 80))}</div></td>
      <td>${esc(freqLabel(r.frequency))}</td>
      <td>${esc(r.period)}</td>
      <td>${dateTime(r.deadline)}</td>
      <td>${dateTime(r.cutoff)}</td>
      <td>${statusPill(r.group, r.dueSoon ? `${r.statusLabel} · Due soon` : r.statusLabel)}</td>
      <td style="text-align:right;white-space:nowrap;"><button type="button" class="cap-btn-outline" data-id="${r.activityId}">View Details</button></td>`,
      "No requirements are assigned to your barangay yet.");
    const pg = pager("cap-requirements-tbody", render, { size: 10, noun: "requirements" });

    function apply() {
      const q = $("cap-req-search").value.trim().toLowerCase();
      const type = $("cap-req-type-filter").value, st = $("cap-req-status-filter").value;
      const match = {
        all: () => true, due: (r) => r.dueSoon, open: (r) => r.group === "pending", submitted: (r) => ["captain", "submitted"].includes(r.group),
        revision: (r) => r.group === "revision", overdue: (r) => r.group === "overdue"
      };
      pg.set(reqs.filter((r) => (type === "all" || r.frequency === type) && match[st](r) &&
        (!q || `${r.title} ${r.period} ${r.description}`.toLowerCase().includes(q))));
    }
    SB.onChange(["cap-req-search", "cap-req-type-filter", "cap-req-status-filter"], debounced(apply));

    delegate("cap-requirements-tbody", "button[data-id]", (btn) => {
      const r = reqs.find((x) => x.activityId === Number(btn.dataset.id));
      $("cap-req-modal-type").textContent = freqLabel(r.frequency);
      $("cap-req-modal-title").textContent = r.title;
      $("cap-req-modal-period").textContent = r.period;
      $("cap-req-modal-status").innerHTML = statusPill(r.group, r.statusLabel);
      $("cap-req-modal-deadline").textContent = dateTime(r.deadline);
      $("cap-req-modal-cutoff").textContent = dateTime(r.cutoff);
      $("cap-req-modal-desc").textContent = r.description;
      const prep = {
        pending: "The Barangay Secretary has not submitted this report yet.",
        overdue: "The cut-off passed without a submission.",
        captain: `Submitted by the Barangay Secretary on ${dateTime(r.sentAt)}. Waiting for your approval.`,
        revision: `Returned for revision${r.captainRemarks || r.dilgRemarks ? `: ${r.captainRemarks || r.dilgRemarks}` : "."}`,
        submitted: `Approved and sent to DILG. Current status: ${r.statusLabel}.`
      };
      $("cap-req-modal-prep").textContent = prep[r.group];
      const action = $("cap-req-modal-action");
      action.hidden = r.group !== "captain";
      action.href = "approvals.html";
      modal("cap-req-modal", true);
    });
    closeButtons("cap-req-modal", "cap-req-modal-close", "cap-req-modal-cancel");
    apply();
  });

  /* ============================== APPROVALS ============================== */
  SB.page("captain:approvals", async () => {
    let rows = [];
    let open = null;

    const render = tableRenderer("cap-approvals-tbody", (s) => `
      <td><strong>${esc(s.activity)}</strong></td>
      <td>${esc(s.period)}</td>
      <td>${dateTime(s.deadline)}</td>
      <td>${dateTime(s.sentAt)}</td>
      <td style="text-align:right;white-space:nowrap;"><button type="button" class="cap-btn-crimson" data-id="${s.id}">Review</button></td>`,
      "Nothing is waiting for your approval. 🎉");
    const pg = pager("cap-approvals-tbody", render, { size: 10, noun: "reports" });

    async function load() {
      rows = (await api("submissions")).filter((s) => s.status === "pending_captain");
      $("cap-approvals-pending-badge").textContent = `${rows.length} pending`;
      pg.set(rows);
    }

    delegate("cap-approvals-tbody", "button[data-id]", (btn) => {
      open = rows.find((x) => x.id === Number(btn.dataset.id));
      $("cap-review-modal-meta").textContent = `${open.period}`;
      $("cap-review-modal-title").textContent = open.activity;
      $("cap-review-prepared-by").textContent = open.submittedBy || "Barangay Secretary";
      $("cap-review-deadline").textContent = dateTime(open.deadline);
      $("cap-review-period").textContent = open.period;
      $("cap-review-attachment").innerHTML = fileLink(open);
      $("cap-review-summary").textContent = open.notes || "No notes were added by the Secretary.";
      $("cap-review-remarks").value = "";
      $("cap-review-error").hidden = true;
      modal("cap-review-modal", true);
    });
    closeButtons("cap-review-modal", "cap-review-modal-close", "cap-review-cancel-btn");

    async function decide(decision) {
      const remarks = $("cap-review-remarks").value.trim();
      if (decision === "return" && !remarks) { $("cap-review-error").hidden = false; return; }
      if (decision === "approve") {
        const ok = await confirmModal({
          title: "Submit to Super Admin",
          message: `Are you sure you want to approve and submit “${open.activity}” to the Super Admin (DILG Municipal Office)?`,
          confirmText: "Continue",
          cancelText: "Cancel"
        });
        if (!ok) return;
      }
      await api(`submissions/${open.id}/review`, "PUT", { decision, remarks });
      modal("cap-review-modal", false);
      toast(decision === "approve" ? "Approved and transmitted to the DILG Municipal Office." : "Report returned to the Secretary for revision.", "success");
      load();
    }
    $("cap-review-approve-btn").addEventListener("click", () => decide("approve"));
    $("cap-review-return-btn").addEventListener("click", () => decide("return"));
    await load();
  });

  /* =============================== TRACKING ============================== */
  SB.page("captain:tracking", async () => {
    const rows = await api("submissions");
    fillSelect("cap-track-status-filter", Object.entries({
      pending_captain: "For Captain Review", returned: "Returned for Revision", pending_dilg: "Pending DILG Review",
      confirmed: "Confirmed by DILG", denied: "Denied by DILG" }).map(([value, label]) => ({ value, label })), "All Statuses");

    const render = tableRenderer("cap-tracking-tbody", (s) => `
      <td><strong>${esc(s.activity)}</strong></td>
      <td>${esc(s.period)}</td>
      <td>${statusPill(s.status, s.statusLabel)}</td>
      <td>${dateTime(s.updatedAt)}</td>
      <td style="text-align:right;white-space:nowrap;"><button type="button" class="cap-btn-outline" data-id="${s.id}">View Timeline</button></td>`,
      "No reports have been submitted yet.");
    const pg = pager("cap-tracking-tbody", render, { size: 10, noun: "reports" });

    function apply() {
      const q = $("cap-track-search").value.trim().toLowerCase();
      const st = $("cap-track-status-filter").value;
      pg.set(rows.filter((s) => (st === "all" || s.status === st) && (!q || `${s.activity} ${s.period}`.toLowerCase().includes(q))));
    }
    SB.onChange(["cap-track-search", "cap-track-status-filter"], debounced(apply));

    delegate("cap-tracking-tbody", "button[data-id]", async (btn) => {
      const s = await api(`submissions/${btn.dataset.id}`);
      $("cap-timeline-modal-period").textContent = s.period;
      $("cap-timeline-modal-title").textContent = s.activity;
      $("cap-timeline-modal-badge").innerHTML = statusPill(s.status, s.statusLabel);
      const steps = s.events.map((e) => `
        <div class="cap-timeline-step ${/returned|denied/.test(e.type) ? "is-alert" : ""}">
          <div class="cap-timeline-step-head"><strong>${esc(e.label)}</strong><span>${dateTime(e.at)}</span></div>
          <p>${esc(e.remarks || (e.actor ? `By ${e.actor}` : ""))}</p>
        </div>`);
      const waiting = { pending_captain: "Waiting for the Barangay Captain's review", pending_dilg: "Waiting for DILG Municipal Office review",
                        returned: "Waiting for the Secretary to send a revised report", denied: "Waiting for the Secretary to send a corrected report" }[s.status];
      if (waiting) steps.push(`<div class="cap-timeline-step"><div class="cap-timeline-step-head"><strong>${waiting}</strong><span>In progress</span></div><p></p></div>`);
      $("cap-timeline-steps").innerHTML = steps.join("");
      modal("cap-timeline-modal", true);
    });
    closeButtons("cap-timeline-modal", "cap-timeline-modal-close", "cap-timeline-modal-cancel");
    apply();
  });

  /* ================================ ROSTER =============================== */
  SB.page("captain:roster", async () => {
    const all = await api("officials");
    const latest = unique(all.map((o) => o.term)).sort().reverse()[0];
    fillSelect("cap-roster-term-filter", unique(all.map(o => o.term)).sort().reverse().map(t => ({value:t,label:termLabel(t)})), "All Terms");
    $("cap-roster-term-filter").value = latest || "all";
    SB.bindStaffPortrait("cap-roster-tbody", () => all);
    fillSelect("cap-roster-pos-filter", POSITIONS, "All Positions");

    const render = tableRenderer("cap-roster-tbody", (o) => `
      <td><div class="staff-official-cell">${SB.staffOfficialAvatar(o)}<span class="official-name">${esc(o.name)}</span></div></td>
      <td>${esc(o.position)}</td>
      <td>${esc(o.committee || "—")}</td>
      <td>${o.rank ?? "—"}</td>
      <td>${esc(termLabel(o.term))}</td>`, "The Barangay Secretary has not added any officials yet.");
    const pg = pager("cap-roster-tbody", render, { size: 10, noun: "officials" });

    function apply() {
      const q = $("cap-roster-search").value.trim().toLowerCase();
      const p = $("cap-roster-pos-filter").value;
      const t = $("cap-roster-term-filter").value;
      pg.set(all.filter((o) => (t === "all" || o.term === t) && (p === "all" || o.position === p) && (!q || `${o.name} ${o.position} ${o.committee || ""}`.toLowerCase().includes(q))));
    }
    SB.onChange(["cap-roster-search", "cap-roster-pos-filter", "cap-roster-term-filter"], debounced(apply));
    apply();
  });

  /* ============================== COMPLIANCE ============================= */
  SB.page("captain:compliance", async () => {
    const render = tableRenderer("cap-compliance-tbody", (r) => `
      <td><strong>${esc(r.activity)}</strong></td>
      <td>${esc(r.period)}</td>
      <td>${esc(r.resultLabel)}</td>
      <td class="text-right">${points(r.earned)}</td>
      <td class="text-right">${points(r.possible)}</td>`, "No requirements match these filters.");
    const pg = pager("cap-compliance-tbody", render, { size: 10, noun: "records" });

    await SB.initStaffCompliance("cap", pg);
  });

  /* ================================ UPDATES ============================== */
  SB.page("captain:updates", async (me) => {
    const updates = await api("updates");
    fillSelect("cap-updates-audience-filter", [{ value: "all-brgy", label: "All Barangays" }, { value: "mine", label: me.barangay }], "All Audiences");
    fillSelect("cap-updates-sort-filter", [{ value: "newest", label: "Newest First" }, { value: "oldest", label: "Oldest First" }]);

    const render = (items) => {
      $("cap-updates-list").innerHTML = items.length ? items.map((u) => `
        <article class="cap-update-row">
          <div class="cap-update-main">
            <div class="cap-update-meta">
              <span class="cap-audience-pill ${u.targeted ? "cap-audience-pill--brgy" : "cap-audience-pill--all"}">${esc(scopeLabel(u, me))}</span>
              <span class="cap-update-date">${date(u.publishedAt)}</span>
              ${u.attachmentName ? `<span class="cap-attachment-pill">📎 Attachment</span>` : ""}
            </div>
            <h3 class="cap-update-title">${esc(u.title)}</h3>
            <p class="cap-update-excerpt">${esc(preview(u.body, 180))}</p>
          </div>
          <div><button type="button" class="cap-btn-crimson" data-update-id="${u.id}">Read More</button></div>
        </article>`).join("")
        : `<p class="muted-hint" style="padding:24px;text-align:center;">No announcements match your filters.</p>`;
    };
    const pg = pager("cap-updates-list", render, { size: 10, noun: "announcements" });

    function apply() {
      const q = $("cap-updates-search").value.trim().toLowerCase();
      const aud = $("cap-updates-audience-filter").value;
      const list = updates.filter((u) =>
        (aud === "all" || (aud === "mine") === u.targeted) && (!q || `${u.title} ${u.body}`.toLowerCase().includes(q)));
      if ($("cap-updates-sort-filter").value === "oldest") list.reverse();
      pg.set(list);
    }
    SB.onChange(["cap-updates-search", "cap-updates-audience-filter", "cap-updates-sort-filter"], debounced(apply));

    delegate("cap-updates-list", "[data-update-id]", (btn) => {
      const u = updates.find((x) => x.id === Number(btn.dataset.updateId));
      $("cap-update-modal-meta").textContent = `${scopeLabel(u, me)} • ${date(u.publishedAt)}`;
      $("cap-update-modal-title").textContent = u.title;
      $("cap-update-modal-issuer").textContent = u.issuedBy;
      $("cap-update-modal-body").textContent = u.body;
      $("cap-update-modal-attachment-wrap").hidden = !u.attachmentName;
      $("cap-update-modal-attachment-name").innerHTML = u.attachmentName
        ? `<a href="${SB.updateFileHref(u.id)}" target="_blank" rel="noopener">${esc(u.attachmentName)}</a>` : "";
      modal("cap-update-modal", true);
    });
    closeButtons("cap-update-modal", "cap-update-modal-close", "cap-update-modal-cancel");
    apply();
  });

  /* ================================ ACCOUNT ============================== */
  SB.page("captain:account", async (me) => {
    $("cap-acc-display-name").textContent = me.name;
    $("cap-acc-barangay").textContent = me.barangay;
    $("cap-acc-role").textContent = "Barangay Captain";
    $("cap-acc-username").textContent = me.username;
    $("cap-acc-status").textContent = me.status === "active" ? "Active" : "Inactive";
  });

})();
