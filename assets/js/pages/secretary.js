/* SUBAYBAY - Barangay Secretary pages. Every table and number comes from the API. */
(function () {
  "use strict";
  const { api, $, esc, date, dateTime, toast, confirmModal, modal, closeButtons, fillSelect, unique,
          tableRenderer, delegate, pager, statusPill, timingPill, fileLink, points, percent,
          FREQUENCIES, freqLabel, SB } = Object.assign({}, window.SB, { SB: window.SB });

  const POSITIONS = ["Barangay Captain", "Barangay Kagawad", "Barangay Secretary", "Barangay Treasurer",
                     "SK Chairperson", "SK Kagawad", "SK Secretary", "SK Treasurer"];
  const termLabel = (t) => String(t).replace("-", "–");
  const preview = (text, n = 140) => (text.length > n ? text.slice(0, n - 1) + "…" : text);
  const debounced = (fn, ms = 120) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const setText = (id, text) => { const el = $(id); if (el.tagName === "INPUT") el.value = text; else el.textContent = text; };

  async function sendReport({ activityId, fileInput, notesInput, modalId, onDone }) {
    const file = $(fileInput).files[0];
    if (!file) return toast("Please attach your report file.", "error");
    const f = new FormData();
    f.append("activityId", activityId);
    f.append("notes", $(notesInput).value.trim());
    f.append("file", file);
    const result = await api("submissions", "POST", f);
    modal(modalId, false);
    toast(result.message, "success");
    onDone();
  }

  /* ============================== DASHBOARD ============================== */
  SB.page("secretary:dashboard", async () => {
    const d = await api("dashboard");
    $("sec-kpi-pending").textContent = d.kpis.pending;
    $("sec-kpi-submitted").textContent = d.kpis.submitted;
    $("sec-kpi-overdue").textContent = d.kpis.overdue;

    const render = tableRenderer("sec-dashboard-req-tbody", (r) => `
      <td><strong>${esc(r.title)}</strong></td>
      <td>${esc(r.period)}</td>
      <td>${dateTime(r.deadline)}</td>
      <td>${statusPill(r.group, r.willBeLate ? `${r.statusLabel} · Late` : r.statusLabel)}</td>
      <td class="sec-dash-action-cell">
        <a href="requirements.html?submit=${r.activityId}" class="btn-crimson sec-dash-submit-btn">${r.status ? "Resubmit" : "Submit Report"}</a>
      </td>`,
      "You have nothing to submit right now. 🎉");
    const pg = pager("sec-dashboard-req-tbody", render, { size: 10, noun: "requirements" });
    pg.set(d.requirements);

    $("sec-dashboard-updates-list").innerHTML = d.updates.length
      ? d.updates.map((u) => `
        <div class="update-feed-item">
          <div class="update-feed-meta">
            <span class="${u.targeted ? "scope-pill-crimson" : "scope-pill-blue"}">${u.targeted ? esc(SB.me.barangay) : "All Barangays"}</span>
            <span class="update-feed-date">${date(u.publishedAt)}</span>
          </div>
          <div class="update-feed-title">${esc(u.title)}</div>
          <div class="update-feed-body">${esc(preview(u.body))}</div>
        </div>`).join("")
      : `<p class="muted-hint" style="padding:12px 0;">No announcements yet.</p>`;
  });

  /* ============================= REQUIREMENTS ============================ */
  SB.page("secretary:requirements", async () => {
    let reqs = [];
    const GROUPS = [
      { value: "pending", label: "Pending" }, { value: "revision", label: "For Revision" },
      { value: "captain", label: "For Captain Review" }, { value: "submitted", label: "Submitted" },
      { value: "overdue", label: "Overdue" }];

    const render = tableRenderer("sec-requirements-tbody", (r) => `
      <td><strong>${esc(r.title)}</strong></td>
      <td>${esc(freqLabel(r.frequency))}</td>
      <td>${esc(r.period)}</td>
      <td>${dateTime(r.deadline)}</td>
      <td>${dateTime(r.cutoff)}</td>
      <td>${statusPill(r.group, r.statusLabel)}</td>
      <td class="sec-actions-td">
        <div class="sec-action-group">
          <button type="button" class="btn-outline" data-act="view" data-id="${r.activityId}">View</button>
          ${r.canSubmit
            ? `<button type="button" class="sec-btn-submit" data-act="submit" data-id="${r.activityId}">${r.status ? "Resubmit" : "Submit Report"}</button>`
            : r.group === "overdue" ? `<span class="status-closed-text">Submission closed</span>` : ""}
        </div>
      </td>`, "No requirements are assigned to your barangay yet.");
    const pg = pager("sec-requirements-tbody", render, { size: 10, noun: "requirements" });

    function apply() {
      const q = $("sec-req-search").value.trim().toLowerCase();
      const t = $("sec-req-type-filter").value, p = $("sec-req-period-filter").value, s = $("sec-req-status-filter").value;
      pg.set(reqs.filter((r) => (t === "all" || r.frequency === t) && (p === "all" || r.period === p) && (s === "all" || r.group === s) &&
        (!q || `${r.title} ${r.period}`.toLowerCase().includes(q))));
    }
    async function load() {
      reqs = await api("requirements");
      reqs.sort((a, b) => a.deadline.localeCompare(b.deadline));
      fillSelect("sec-req-type-filter", FREQUENCIES, "All Event Types");
      fillSelect("sec-req-period-filter", unique(reqs.map((r) => r.period)), "All Reporting Periods");
      fillSelect("sec-req-status-filter", GROUPS, "All Statuses");
      apply();
    }
    SB.onChange(["sec-req-search", "sec-req-type-filter", "sec-req-period-filter", "sec-req-status-filter"], debounced(apply));

    function openSubmit(r) {
      $("sec-submit-form").reset();
      $("sec-modal-req-id").value = r.activityId;
      $("sec-modal-title").textContent = r.status ? "Resubmit Report" : "Submit Report";
      setText("sec-modal-activity", r.title);
      setText("sec-modal-period", r.period);
      setText("sec-modal-deadline", dateTime(r.deadline));
      setText("sec-modal-cutoff", dateTime(r.cutoff));
      $("sec-late-warning-box").style.display = r.willBeLate ? "block" : "none";
      const remarks = r.captainRemarks || r.dilgRemarks;
      $("sec-captain-note-box").style.display = remarks ? "block" : "none";
      $("sec-captain-note-text").textContent = remarks || "";
      modal("sec-submit-modal", true);
    }

    delegate("sec-requirements-tbody", "button[data-act]", (btn) => {
      const r = reqs.find((x) => x.activityId === Number(btn.dataset.id));
      if (btn.dataset.act === "submit") return openSubmit(r);
      setText("sec-det-title", r.title);
      setText("sec-det-type", freqLabel(r.frequency));
      setText("sec-det-period", r.period);
      setText("sec-det-deadline", dateTime(r.deadline));
      setText("sec-det-cutoff", dateTime(r.cutoff));
      $("sec-det-status").innerHTML = statusPill(r.group, r.statusLabel);
      $("sec-det-file").innerHTML = r.fileName && r.submissionId ? fileLink({ id: r.submissionId, fileName: r.fileName }) : "—";
      modal("sec-details-modal", true);
    });
    closeButtons("sec-details-modal", "btn-close-det-modal", "btn-close-det-footer");
    closeButtons("sec-submit-modal", "btn-close-sec-modal", "btn-cancel-sec-modal");

    $("sec-submit-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = $("sec-modal-activity").textContent || "this report";
      const ok = await confirmModal({
        title: "Submit Report to Captain",
        message: `Are you sure you want to submit “${title}” to the Barangay Captain for review?`,
        confirmText: "Submit",
        cancelText: "Cancel"
      });
      if (!ok) return;
      sendReport({ activityId: $("sec-modal-req-id").value, fileInput: "sec-report-file", notesInput: "sec-report-notes", modalId: "sec-submit-modal", onDone: load });
    });

    await load();
    const wanted = Number(new URLSearchParams(location.search).get("submit"));
    const target = reqs.find((r) => r.activityId === wanted && r.canSubmit);
    if (target) openSubmit(target);
  });

  /* ================================ HISTORY ============================== */
  SB.page("secretary:history", async () => {
    let rows = [];
    const STATUS_OPTS = [
      { value: "pending_captain", label: "For Captain Review" },
      { value: "returned", label: "Returned for Revision" },
      { value: "pending_dilg", label: "Pending DILG Review" },
      { value: "confirmed", label: "Confirmed by DILG" },
      { value: "denied", label: "Denied by DILG" }
    ];
    const render = tableRenderer("sec-history-tbody", (s) => `
      <td><strong>${esc(s.activity)}</strong></td>
      <td>${esc(s.period)}</td>
      <td>${dateTime(s.submittedAt)}</td>
      <td>${timingPill(s.timing)}</td>
      <td>${statusPill(s.status, s.statusLabel)}</td>
      <td class="remarks-text">${esc(s.dilgRemarks || s.captainRemarks || "—")}</td>
      <td class="sec-actions-td">
        <div class="sec-action-group">
          <button type="button" class="btn-outline" data-act="view" data-id="${s.id}">View</button>
          ${["returned", "denied"].includes(s.status) ? `<button type="button" class="sec-btn-submit" data-act="resubmit" data-id="${s.id}">Resubmit</button>` : ""}
        </div>
      </td>`, "You have not submitted any reports yet.");
    const pg = pager("sec-history-tbody", render, { size: 10, noun: "submissions" });

    function apply() {
      const q = $("sec-hist-search").value.trim().toLowerCase();
      const t = $("sec-hist-type-filter").value, p = $("sec-hist-period-filter").value, s = $("sec-hist-status-filter").value;
      pg.set(rows.filter((r) => (t === "all" || r.frequency === t) && (p === "all" || r.period === p) && (s === "all" || r.status === s) &&
        (!q || `${r.activity} ${r.period}`.toLowerCase().includes(q))));
    }
    async function load() {
      rows = await api("submissions");
      fillSelect("sec-hist-type-filter", FREQUENCIES, "All Event Types");
      fillSelect("sec-hist-period-filter", unique(rows.map((r) => r.period)), "All Reporting Periods");
      fillSelect("sec-hist-status-filter", STATUS_OPTS, "All Statuses");
      apply();
    }
    SB.onChange(["sec-hist-search", "sec-hist-type-filter", "sec-hist-period-filter", "sec-hist-status-filter"], debounced(apply));

    delegate("sec-history-tbody", "button[data-act]", (btn) => {
      const s = rows.find((x) => x.id === Number(btn.dataset.id));
      if (btn.dataset.act === "resubmit") {
        $("sec-resubmit-form").reset();
        $("sec-resub-id").value = s.activityId;
        setText("sec-resub-activity", s.activity);
        setText("sec-resub-period", s.period);
        $("sec-resub-remarks").textContent = s.dilgRemarks || s.captainRemarks || "No remarks were given.";
        return modal("sec-resubmit-modal", true);
      }
      setText("hist-det-activity", s.activity);
      setText("hist-det-type", freqLabel(s.frequency));
      setText("hist-det-period", s.period);
      setText("hist-det-date", dateTime(s.submittedAt));
      $("hist-det-timing").innerHTML = timingPill(s.timing);
      $("hist-det-status").innerHTML = statusPill(s.status, s.statusLabel);
      $("hist-det-file").innerHTML = fileLink(s);
      setText("hist-det-remarks", s.dilgRemarks || s.captainRemarks || "—");
      modal("sec-hist-modal", true);
    });
    closeButtons("sec-hist-modal", "btn-close-hist-modal", "btn-close-hist-footer");
    closeButtons("sec-resubmit-modal", "btn-close-resub-modal", "btn-cancel-resub-modal");
    $("sec-resubmit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      sendReport({ activityId: $("sec-resub-id").value, fileInput: "sec-resub-file", notesInput: "sec-resub-notes", modalId: "sec-resubmit-modal", onDone: load });
    });
    await load();
  });

  /* ================================ ROSTER =============================== */
  SB.page("secretary:roster", async () => {
    let officials = [];
    let editingOfficial = null;
    SB.bindStaffPortrait("sec-roster-tbody", () => officials);
    const render = tableRenderer("sec-roster-tbody", (o) => `
      <td><div class="staff-official-cell">${SB.staffOfficialAvatar(o)}<span class="official-name">${esc(o.name)}</span></div></td>
      <td>${esc(o.position)}</td>
      <td>${esc(o.committee || "—")}</td>
      <td>${o.rank ?? "—"}</td>
      <td>${esc(termLabel(o.term))}</td>
      <td class="sec-actions-td">
        <div class="sec-action-group">
          <button type="button" class="sec-btn-edit-outline" data-act="edit" data-id="${o.id}">Edit</button>
          <button type="button" class="sec-btn-remove-danger" data-act="delete" data-id="${o.id}">Remove</button>
        </div>
      </td>`, "No officials yet. Click “Add Official” to start your roster.");
    const pg = pager("sec-roster-tbody", render, { size: 10, noun: "officials" });

    function apply() {
      const q = $("sec-roster-search").value.trim().toLowerCase();
      const t = $("sec-roster-term-filter").value, p = $("sec-roster-pos-filter").value;
      pg.set(officials.filter((o) => (t === "all" || o.term === t) && (p === "all" || o.position === p) &&
        (!q || `${o.name} ${o.position} ${o.committee || ""}`.toLowerCase().includes(q))));
    }
    async function load() {
      officials = await api("officials");
      fillSelect("sec-roster-term-filter", unique(officials.map((o) => o.term)).sort().reverse().map((t) => ({ value: t, label: termLabel(t) })), "All Terms");
      fillSelect("sec-roster-pos-filter", POSITIONS, "All Positions");
      apply();
    }
    SB.onChange(["sec-roster-search", "sec-roster-term-filter", "sec-roster-pos-filter"], debounced(apply));

    const form = $("sec-official-form");
    function syncPhotoPreview() {
      const previewBox = $("sec-off-photo-preview");
      const removeWrap = $("sec-off-remove-photo-wrap");
      const removeChk = $("sec-off-remove-photo");
      const file = $("sec-off-photo")?.files?.[0];
      const nameVal = $("sec-off-name")?.value.trim() || "";
      if (!previewBox) return;

      if (file) {
        if (removeWrap) removeWrap.style.display = "none";
        if (removeChk) removeChk.checked = false;
        const url = URL.createObjectURL(file);
        previewBox.innerHTML = `<img src="${url}" alt="" style="width:100%;height:100%;object-fit:cover;">`;
        return;
      }
      if (editingOfficial?.hasPhoto && !removeChk?.checked) {
        if (removeWrap) removeWrap.style.display = "block";
        previewBox.innerHTML = `<img src="${SB.officialPhotoHref(editingOfficial.id)}" alt="" style="width:100%;height:100%;object-fit:cover;">`;
        return;
      }
      if (removeWrap) removeWrap.style.display = editingOfficial?.hasPhoto ? "block" : "none";
      previewBox.textContent = nameVal ? initials(nameVal) : "—";
    }
    $("sec-off-photo")?.addEventListener("change", syncPhotoPreview);
    $("sec-off-remove-photo")?.addEventListener("change", syncPhotoPreview);
    $("sec-off-name")?.addEventListener("input", syncPhotoPreview);

    function openForm(o) {
      editingOfficial = o || null;
      form.reset();
      $("sec-off-id").value = o ? o.id : "";
      $("sec-off-modal-title").textContent = o ? "Edit Official" : "Add Official";
      if ($("sec-off-remove-photo")) $("sec-off-remove-photo").checked = false;
      if (o) {
        $("sec-off-name").value = o.name; $("sec-off-position").value = o.position;
        $("sec-off-rank").value = o.rank ?? ""; $("sec-off-committee").value = o.committee || "";
        $("sec-off-phone").value = o.phone || ""; $("sec-off-email").value = o.email || "";
        if (![...$("sec-off-term").options].some((x) => x.value === o.term)) $("sec-off-term").add(new Option(termLabel(o.term), o.term));
        $("sec-off-term").value = o.term;
      }
      syncPhotoPreview();
      modal("sec-official-modal", true);
    }
    $("btn-open-add-official").addEventListener("click", () => openForm(null));
    closeButtons("sec-official-modal", "btn-close-off-modal", "btn-cancel-off-modal");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("sec-off-id").value;
      const name = $("sec-off-name").value.trim();
      const ok = id
        ? await confirmModal({
            title: "Apply Changes",
            message: `Are you sure you want to apply changes to ${name}'s roster record?`,
            confirmText: "Apply Changes",
            cancelText: "Cancel"
          })
        : await confirmModal({
            title: "Add Official",
            message: `Are you sure you want to add ${name} to the barangay roster?`,
            confirmText: "Continue",
            cancelText: "Cancel"
          });
      if (!ok) return;
      const f = new FormData();
      f.append("name", name);
      f.append("position", $("sec-off-position").value);
      f.append("rank", $("sec-off-rank").value);
      f.append("committee", $("sec-off-committee").value.trim());
      f.append("phone", $("sec-off-phone").value.trim());
      f.append("email", $("sec-off-email").value.trim());
      f.append("term", $("sec-off-term").value);
      const photoFile = $("sec-off-photo")?.files?.[0];
      if (photoFile) f.append("photo", photoFile);
      if ($("sec-off-remove-photo")?.checked) f.append("removePhoto", "1");

      const result = await api(id ? `officials/${id}` : "officials", id ? "PUT" : "POST", f);
      const savedTerm = $("sec-off-term").value;
      modal("sec-official-modal", false);
      toast(id ? "Official saved." : "Official added.", "success");
      await load();
      $("sec-roster-term-filter").value = savedTerm;
      $("sec-roster-pos-filter").value = "all";
      $("sec-roster-search").value = "";
      apply(); pg.showItem(id || result.id);
    });
    delegate("sec-roster-tbody", "button[data-act]", async (btn) => {
      const o = officials.find((x) => x.id === Number(btn.dataset.id));
      if (btn.dataset.act === "edit") return openForm(o);
      const ok = await confirmModal({
        title: "Remove Official",
        message: `Are you sure you want to remove ${o.name} (${o.position}, ${termLabel(o.term)}) from the roster?`,
        confirmText: "Remove",
        cancelText: "Cancel",
        danger: true
      });
      if (!ok) return;
      await api(`officials/${o.id}`, "DELETE");
      toast("Official removed.", "success");
      load();
    });
    await load();
  });

  /* ============================== COMPLIANCE ============================= */
  SB.page("secretary:compliance", async () => {
    const render = tableRenderer("sec-comp-tbody", (r) => `
      <td><strong>${esc(r.activity)}</strong></td>
      <td>${esc(r.period)}</td>
      <td>${esc(r.resultLabel)}</td>
      <td style="text-align:right;">${points(r.earned)}</td>
      <td style="text-align:right;">${points(r.possible)}</td>`, "No requirements match these filters.");
    const pg = pager("sec-comp-tbody", render, { size: 10, noun: "records" });

    await SB.initStaffCompliance("sec", pg);
  });

  /* ================================ UPDATES ============================== */
  SB.page("secretary:updates", async (me) => {
    const updates = await api("updates");
    fillSelect("sec-upd-audience-filter", [{ value: "all-brgy", label: "All Barangays" }, { value: "mine", label: me.barangay }], "All Audiences");
    fillSelect("sec-upd-sort-filter", [{ value: "newest", label: "Newest First" }, { value: "oldest", label: "Oldest First" }]);
    const aud = (u) => (u.targeted ? me.barangay : "All Barangays");

    const render = (items) => {
      $("sec-updates-list").innerHTML = items.length ? items.map((u) => `
        <article class="sec-update-item">
          <div class="sec-update-main">
            <div class="sec-update-header-row">
              <span class="sec-update-title">${esc(u.title)}</span>
              <span class="${u.targeted ? "sec-badge-audience-brgy" : "sec-badge-audience-all"}">${esc(aud(u))}</span>
              ${u.attachmentName ? `<span class="sec-badge-attachment">📎 Attachment</span>` : ""}
            </div>
            <p class="sec-update-excerpt">${esc(preview(u.body, 180))}</p>
            <div class="sec-update-date">${date(u.publishedAt)}</div>
          </div>
          <button type="button" class="sec-btn-read-more" data-id="${u.id}">Read More</button>
        </article>`).join("")
        : `<p class="muted-hint" style="padding:24px;text-align:center;">No announcements match your filters.</p>`;
    };
    const pg = pager("sec-updates-list", render, { size: 10, noun: "announcements" });

    function apply() {
      const q = $("sec-upd-search").value.trim().toLowerCase();
      const a = $("sec-upd-audience-filter").value;
      const list = updates.filter((u) => (a === "all" || (a === "mine") === u.targeted) && (!q || `${u.title} ${u.body}`.toLowerCase().includes(q)));
      if ($("sec-upd-sort-filter").value === "oldest") list.reverse();
      pg.set(list);
    }
    SB.onChange(["sec-upd-search", "sec-upd-audience-filter", "sec-upd-sort-filter"], debounced(apply));

    delegate("sec-updates-list", "button[data-id]", (btn) => {
      const u = updates.find((x) => x.id === Number(btn.dataset.id));
      setText("upd-modal-title", u.title);
      setText("upd-modal-audience", aud(u));
      setText("upd-modal-date", date(u.publishedAt));
      setText("upd-modal-body", u.body);
      $("upd-modal-attachment-wrap").hidden = !u.attachmentName;
      const link = $("upd-modal-attachment-link");
      link.textContent = u.attachmentName || "";
      link.href = u.attachmentName ? SB.updateFileHref(u.id) : "#";
      link.target = "_blank"; link.rel = "noopener";
      modal("sec-update-modal", true);
    });
    closeButtons("sec-update-modal", "btn-close-upd-modal", "btn-close-upd-footer");
    apply();
  });

  /* ================================ ACCOUNT ============================== */
  SB.page("secretary:account", async (me) => {
    setText("sec-acc-display-name", me.name);
    setText("sec-acc-barangay", me.barangay);
    setText("sec-acc-role", "Barangay Secretary");
    setText("sec-acc-username", me.username);
    setText("sec-acc-status", me.status === "active" ? "Active" : "Inactive");

  });
})();
