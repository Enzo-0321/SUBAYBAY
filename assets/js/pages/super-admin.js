/* SUBAYBAY - Super Admin (DILG) pages. Every table and number comes from the API. */
(function () {
  "use strict";
  const { api, $, esc, date, dateTime, inputDT, toast, alertModal, confirmModal, modal, closeButtons, fillSelect, unique,
          tableRenderer, delegate, pager, pill, statusPill, timingPill, fileLink, points, percent,
          FREQUENCIES, freqLabel, SB } = Object.assign({}, window.SB, { SB: window.SB });

  const POSITIONS = ["Barangay Captain", "Barangay Kagawad", "Barangay Secretary", "Barangay Treasurer",
                     "SK Chairperson", "SK Kagawad", "SK Secretary", "SK Treasurer"];
  const termLabel = (t) => String(t).replace("-", "–");
  const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  const debounced = (fn, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const preview = (text, n = 90) => (text.length > n ? text.slice(0, n - 1) + "…" : text);

  /* ============================== DASHBOARD ============================== */
  SB.page("super-admin:dashboard", async () => {
    const d = await api("dashboard");
    const k = d.kpis;

    $("alert-pending-count").textContent = k.pendingReview;
    $("pending-alert-banner").hidden = k.pendingReview === 0;
    $("kpi-active-activities").textContent = k.activeActivities;
    $("kpi-pending-review").textContent = k.pendingReview;
    $("kpi-confirmed-year").textContent = k.confirmed;
    $("kpi-late-year").textContent = k.late;
    $("kpi-unsubmitted").textContent = k.unsubmitted;
    $("kpi-confirmed-label").textContent = `Confirmed in ${d.year}`;
    $("kpi-late-label").textContent = `Late in ${d.year}`;

    const values = [k.activeActivities, k.pendingReview, k.confirmed, k.late, k.unsubmitted];
    const top = Math.max(1, ...values);
    document.querySelectorAll(".kpi-bar-fill").forEach((bar, i) => { bar.style.width = `${Math.round((values[i] / top) * 100)}%`; });
    const tag = $("kpi-active-tag");
    tag.textContent = k.activeActivities ? "In progress" : "Idle cycle";
    tag.className = `kpi-tag ${k.activeActivities ? "pill-green" : "pill-gray"}`;

    $("badge-pending-count").textContent = `${k.pendingReview} pending municipal verification`;
    const onTime = d.pending.filter((s) => s.timing === "on_time").length;
    $("timing-summary-text").innerHTML = `• ${onTime} On time &nbsp; • ${d.pending.length - onTime} Late`;

    const renderPending = tableRenderer("pending-submissions-tbody", (s) => `
      <td><strong>${esc(s.barangay)}</strong></td>
      <td>${esc(s.activity)}</td>
      <td class="muted-cell">${esc(s.period)}</td>
      <td class="muted-cell">${dateTime(s.submittedAt)}</td>
      <td>${timingPill(s.timing)}</td>
      <td style="text-align:right;white-space:nowrap;"><a class="btn-navy" href="submissions.html" style="text-decoration:none;">Review</a></td>`,
      "No submissions are waiting for review.");
    pager("pending-submissions-tbody", renderPending, { size: 10, noun: "pending submissions" }).set(d.pending);

    const box = $("announcements-container");
    const emptyState = box.innerHTML;
    if (d.updates.length) {
      box.innerHTML = d.updates.map((u) => `
        <div class="update-feed-item" style="padding:12px 0;border-bottom:1px solid #E2E8F0;">
          <div class="update-feed-title" style="font-weight:600;color:#0F172A;">${esc(u.title)}</div>
          <div class="update-feed-meta" style="font-size:12px;color:#64748B;margin:2px 0 4px;">${date(u.publishedAt)}</div>
          <div class="update-feed-body" style="font-size:13px;color:#475569;">${esc(preview(u.body, 160))}</div>
        </div>`).join("");
    } else {
      box.innerHTML = emptyState;
    }
  });

  /* ============================== ACTIVITIES ============================= */
  SB.page("super-admin:activities", async () => {
    const barangays = await api("barangays");
    let activities = [];
    let visible = [];
    let editingStatus = "open";
    const form = $("activity-form");

    const attachment = $("field-activity-file");
    const previewLink = $("activity-file-preview");
    const textPreview = $("activity-text-preview");
    const previewPanel = $("activity-preview-content");
    const excerpt = previewPanel.querySelector("pre");
    let previewRequest = 0;
    textPreview.addEventListener("click", async () => {
      const file = attachment.files[0];
      if (!file) return;
      const ticket = ++previewRequest;
      previewPanel.hidden = !previewPanel.hidden;
      textPreview.setAttribute("aria-expanded", String(!previewPanel.hidden));
      if (previewPanel.hidden) return;
      excerpt.textContent = "Reading document…";
      const data = new FormData();
      data.append("attachment", file);
      try {
        const result = await api("activities/preview", "POST", data);
        if (ticket === previewRequest) excerpt.textContent = result.text;
      } catch {
        if (ticket === previewRequest) excerpt.textContent = "Preview unavailable. Download the file to check it.";
      }
    });
    let savedFile = null;
    let removed = false;
    let previewUrl = null;
    function clearPreview() {
      ++previewRequest;
      textPreview.hidden = previewPanel.hidden = true;
      textPreview.setAttribute("aria-expanded", "false");
      excerpt.textContent = "";
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      previewLink.removeAttribute("href");
    }
    function displayAttachment() {
      clearPreview();
      const file = attachment.files[0];
      const name = file ? file.name : (!removed && savedFile?.attachmentName);
      $("activity-file-row").hidden = !name;
      $("activity-file-name").textContent = name || "";
      if (!name) return;
      const ext = name.split(".").pop().toLowerCase();
      textPreview.hidden = !file || !["docx", "xlsx"].includes(ext);
      const mime = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" }[ext];
      previewLink.textContent = mime ? "Preview" : (ext.startsWith("doc") ? "Download for Word" : "Download for Excel");
      previewLink.removeAttribute("download");
      if (file) {
        // Avoid opening arbitrary user-supplied MIME types in the site's origin.
        previewUrl = URL.createObjectURL(file.slice(0, file.size, mime || "application/octet-stream"));
        previewLink.href = previewUrl;
        if (!mime) previewLink.download = file.name;
      } else {
        previewLink.href = SB.API + "?r=activities/" + savedFile.id + "/attachment&inline=1";
      }
    }
    attachment.addEventListener("change", () => {
      const file = attachment.files[0];
      if (file && (!/\.(pdf|docx?|xlsx?|jpe?g|png)$/i.test(file.name) || !file.size || file.size > 5 * 1024 * 1024)) {
        attachment.value = "";
        toast("Choose a nonempty PDF, Word, Excel, JPG or PNG file up to 5 MB.", "error");
      }
      displayAttachment();
    });
    $("activity-file-remove").addEventListener("click", () => {
      // Removing an unsaved replacement restores the original file.
      if (!attachment.files.length) removed = true;
      attachment.value = "";
      displayAttachment();
      attachment.focus();
    });
    for (const id of ["btn-close-activity-modal", "btn-cancel-activity-modal"]) {
      $(id).addEventListener("click", clearPreview);
    }

    // Native date and time inputs provide one appropriate picker each.
    function setActivityDateTime(field, value) {
      const [datePart = "", timePart = ""] = inputDT(value).split("T");
      $(`${field}-date`).value = datePart;
      $(`${field}-time`).value = timePart;
    }
    function readActivityDateTime(field) {
      return `${$(`${field}-date`).value}T${$(`${field}-time`).value}`;
    }
    fillSelect("field-frequency", FREQUENCIES);
    function syncRecurrenceEnd() {
      const recurring = $("field-frequency").value !== "NORMAL";
      $("recurrence-end-group").hidden = !recurring;
      const end = $("field-recurrence-end");
      end.required = recurring; end.disabled = !recurring;
      end.min = $("field-deadline-date").value;
    }
    $("field-frequency").addEventListener("change", syncRecurrenceEnd);
    $("field-deadline-date").addEventListener("change", syncRecurrenceEnd);

    const render = tableRenderer("activities-tbody", (a) => `
      <td><div class="activity-title">${esc(a.title)}</div><div class="ann-preview-text">${esc(preview(a.description))}</div></td>
      <td class="muted-cell">${esc(freqLabel(a.frequency))}${a.recurrenceEndDate ? `<div class="card-sub">Ends ${esc(a.recurrenceEndDate)}</div>` : ""}</td>
      <td class="muted-cell">${esc(a.period)}</td>
      <td class="muted-cell">${dateTime(a.deadline)}</td>
      <td class="muted-cell">${dateTime(a.cutoff)}</td>
      <td class="muted-cell">${a.assigned} assigned<br><small>${a.submitted} submitted</small></td>
      <td>${pill(a.ended ? "Closed" : "Open", a.ended ? "gray" : "green")}</td>
      <td class="actions-cell-td">
        <div class="sa-action-group">
          <button type="button" class="btn-outline-sm" data-act="edit" data-id="${a.id}">Edit</button>
          <button type="button" class="btn-outline-sm" data-act="delete" data-id="${a.id}">Delete</button>
        </div>
      </td>`, "No activities yet. Click “New Activity” to create one.");
    const pg = pager("activities-tbody", render, { size: 10, noun: "activities" });

    function apply() {
      const q = $("activity-search-input").value.trim().toLowerCase();
      const st = $("activity-status-filter").value;
      visible = activities.filter((a) =>
        (st === "all" || (st === "closed") === a.ended) &&
        (!q || `${a.title} ${a.description} ${a.period}`.toLowerCase().includes(q)));
      pg.set(visible);
    }

    function kpis() {
      const assignedIds = new Set(activities.flatMap((a) => a.barangayIds));
      const assigned = activities.reduce((n, a) => n + a.assigned, 0);
      const submitted = activities.reduce((n, a) => n + a.submitted, 0);
      $("act-kpi-total").textContent = activities.length;
      $("act-kpi-closed").textContent = activities.filter((a) => a.ended).length;
      $("act-kpi-lgus-n").textContent = assignedIds.size;
      $("act-kpi-lgus-total").textContent = barangays.length;
      $("act-kpi-rate").textContent = assigned ? `${Math.round((100 * submitted) / assigned)}%` : "0%";
    }

    async function load() {
      activities = await api("activities");
      kpis();
      apply();
    }

    const checklist = $("barangayChecklist");
    checklist.innerHTML = barangays.map((b) => `
      <label class="barangay-option"><input type="checkbox" name="target_barangays" value="${b.id}" checked /><span>${esc(b.name)}</span></label>`).join("");
    const boxes = () => [...checklist.querySelectorAll("input")];
    function updatePicker() {
      const chosen = boxes().filter((b) => b.checked);
      $("barangayCountBadge").textContent = `${chosen.length} / ${barangays.length} selected`;
      $("barangaySelectedSummary").textContent = chosen.length === barangays.length
        ? `Assigned to: All ${barangays.length} barangays`
        : chosen.length ? `Assigned to (${chosen.length}): ${chosen.map((b) => b.nextElementSibling.textContent).join(", ")}` : "Assigned to: None";
      if (chosen.length) $("barangayErrorMsg").hidden = true;
    }
    function setChosen(ids) {
      const set = new Set(ids);
      boxes().forEach((b) => { b.checked = set.has(Number(b.value)); });
      updatePicker();
    }
    checklist.addEventListener("change", updatePicker);
    $("selectAllBarangays").addEventListener("click", () => setChosen(barangays.map((b) => b.id)));
    $("clearAllBarangays").addEventListener("click", () => setChosen([]));

    function openForm(a) {
      form.reset();
      savedFile = a;
      removed = false;
      displayAttachment();
      $("field-activity-id").value = a ? a.id : "";
      $("activity-modal-title").textContent = a ? "Edit Reporting Activity" : "New Reporting Activity";
      $("barangayErrorMsg").hidden = true;
      if (a) {
        $("field-activity-name").value = a.title;
        $("field-activity-desc").value = a.description;
        $("field-frequency").value = FREQUENCIES.some((f) => f.value === a.frequency) ? a.frequency : "MONTHLY";
        $("field-period").value = a.period;
        setActivityDateTime("field-deadline", a.deadline);
        setActivityDateTime("field-cutoff", a.cutoff);
        $("field-recurrence-end").value = a.recurrenceEndDate || "";
        editingStatus = a.status || "open";
        setChosen(a.barangayIds);
      } else {
        editingStatus = "open";
        const now = new Date();
        const at = (days) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(17, 0, 0, 0); return SB.toLocalInput(d); };
        $("field-frequency").value = "MONTHLY";
        $("field-period").value = now.toLocaleString("en-US", { month: "long", year: "numeric" });
        setActivityDateTime("field-deadline", at(7));
        setActivityDateTime("field-cutoff", at(14));
        setChosen(barangays.map((b) => b.id));
      }
      syncRecurrenceEnd(); modal("activity-modal", true);
    }

    $("btn-open-new-activity").addEventListener("click", () => openForm(null));
    closeButtons("activity-modal", "btn-close-activity-modal", "btn-cancel-activity-modal");
    SB.onChange(["activity-search-input", "activity-status-filter"], debounced(apply, 100));

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const ids = boxes().filter((b) => b.checked).map((b) => Number(b.value));
      if (!ids.length) { $("barangayErrorMsg").hidden = false; return; }
      const id = $("field-activity-id").value;
      const body = {
        title: $("field-activity-name").value.trim(),
        description: $("field-activity-desc").value.trim(),
        frequency: $("field-frequency").value,
        period: $("field-period").value.trim(),
        deadline: readActivityDateTime("field-deadline"),
        cutoff: readActivityDateTime("field-cutoff"),
        recurrenceEndDate: $("field-frequency").value === "NORMAL" ? null : $("field-recurrence-end").value,
        status: id ? editingStatus : "open",
        barangayIds: ids
      };
      const ok = id
        ? await confirmModal({
            title: "Apply Changes",
            message: `Are you sure you want to apply changes to “${body.title}”?`,
            confirmText: "Apply Changes",
            cancelText: "Cancel"
          })
        : await confirmModal({
            title: "Create Reporting Activity",
            message: `Are you sure you want to create this activity “${body.title}” for ${ids.length} barangay(s)?`,
            confirmText: "Okay",
            cancelText: "Edit"
          });
      if (!ok) return;
      const save = form.querySelector('button[type="submit"]');
      if (save.disabled) return;
      const file = attachment.files[0];
      let payload = body;
      if (file) {
        payload = new FormData();
        for (const [key, value] of Object.entries(body)) {
          if (key === "barangayIds") value.forEach(bid => payload.append("barangayIds[]", bid));
          else if (value != null) payload.append(key, value);
        }
        payload.append("attachment", file);
      } else if (removed) body.removeAttachment = true;
      save.disabled = true;
      try {
        await api(id ? `activities/${id}` : "activities", id ? "PUT" : "POST", payload);
      } finally {
        save.disabled = false;
      }
      clearPreview();
      modal("activity-modal", false);
      toast(id ? "Activity saved." : "Activity created.", "success");
      load();
    });

    delegate("activities-tbody", "button[data-act]", async (btn) => {
      const a = activities.find((x) => x.id === Number(btn.dataset.id));
      if (!a) return;
      if (btn.dataset.act === "edit") return openForm(a);
      const ok = await confirmModal({
        title: "Delete Activity",
        message: `Are you sure you want to delete “${a.title}” (${a.period}) and all ${a.submitted} submission(s) under it? This cannot be undone.`,
        confirmText: "Delete",
        cancelText: "Cancel",
        danger: true
      });
      if (!ok) return;
      await api(`activities/${a.id}`, "DELETE");
      toast("Activity deleted.", "success");
      load();
    });

    await load();
  });

  /* ============================== SUBMISSIONS ============================ */
  SB.page("super-admin:submissions", async () => {
    const barangays = await api("barangays");
    fillSelect("sub-brgy-filter", barangays.map((b) => ({ value: b.name, label: `Barangay: ${b.name}` })), "Barangay: All");
    const filterStatus = { pending: "pending_dilg", confirmed: "confirmed", denied: "denied" };
    let rows = [];

    const render = tableRenderer("submissions-tbody", (s) => `
      <td><strong>${esc(s.barangay)}</strong></td>
      <td>${esc(s.activity)}</td>
      <td class="muted-cell">${esc(s.period)}</td>
      <td class="muted-cell">${dateTime(s.submittedAt)}<br>${timingPill(s.timing)}</td>
      <td>${fileLink(s)}</td>
      <td>${statusPill(s.status, s.status === "pending_dilg" ? "Pending" : s.status === "confirmed" ? "Confirmed" : "Denied")}</td>
      <td class="remarks-text">${esc(s.dilgRemarks || "—")}</td>
      <td style="text-align:right;white-space:nowrap;">${s.status === "pending_dilg"
        ? `<button type="button" class="btn-navy btn-review-sub" data-id="${s.id}">Review</button>`
        : `<button type="button" class="btn-reviewed-disabled" disabled>Reviewed</button>`}</td>`,
      "No submissions to show.");
    const pg = pager("submissions-tbody", render, { size: 10, noun: "submissions" });

    function apply() {
      const q = $("sub-search-input").value.trim().toLowerCase();
      const st = $("sub-status-filter").value;
      const b = $("sub-brgy-filter").value;
      pg.set(rows.filter((s) =>
        (st === "all" || s.status === filterStatus[st]) &&
        (b === "all" || s.barangay === b) &&
        (!q || `${s.barangay} ${s.activity} ${s.fileName}`.toLowerCase().includes(q))));
    }
    async function load() { rows = await api("submissions"); apply(); }

    SB.onChange(["sub-search-input", "sub-status-filter", "sub-brgy-filter"], debounced(apply, 100));
    $("btn-reset-submissions").addEventListener("click", () => {
      $("sub-search-input").value = ""; $("sub-status-filter").value = "all"; $("sub-brgy-filter").value = "all"; apply();
    });

    delegate("submissions-tbody", "button.btn-review-sub", (btn) => {
      const s = rows.find((x) => x.id === Number(btn.dataset.id));
      $("rev-submission-id").value = s.id;
      $("rev-brgy").textContent = s.barangay;
      $("rev-period").textContent = `${s.activity} — ${s.period}`;
      $("rev-submitted").textContent = `${dateTime(s.submittedAt)} (${s.timing === "late" ? "Late" : "On time"})`;
      $("rev-points").textContent = s.timing === "late" ? "0.5 pt (late)" : "1.0 pt";
      $("rev-file-name").textContent = s.fileName;
      $("rev-file-link").href = SB.fileHref(s.id, true);
      $("rev-remarks").value = "";
      modal("submission-review-modal", true);
    });
    closeButtons("submission-review-modal", "btn-close-review-modal", "btn-cancel-review-modal");
    $("submission-decision-form").addEventListener("submit", (e) => e.preventDefault());

    async function decide(decision) {
      const remarks = $("rev-remarks").value.trim();
      if (decision === "return" && !remarks) return toast("Please enter the reason for denying this report.", "error");
      await api(`submissions/${$("rev-submission-id").value}/review`, "PUT", { decision, remarks });
      modal("submission-review-modal", false);
      toast(decision === "approve" ? "Report confirmed." : "Report denied and returned to the barangay.", "success");
      load();
    }
    $("btn-confirm-submission").addEventListener("click", () => decide("approve"));
    $("btn-deny-submission").addEventListener("click", () => decide("return"));
    await load();
  });

  /* ================================ ROSTER =============================== */
  SB.page("super-admin:roster", async () => {
    const [officials, barangays] = await Promise.all([api("officials"), api("barangays")]);
    fillSelect("roster-brgy-filter", barangays.map((b) => ({ value: b.id, label: b.name })), "All barangays");
    fillSelect("roster-term-filter", unique(officials.map((o) => o.term)).sort().reverse().map((t) => ({ value: t, label: termLabel(t) })), "All terms");
    fillSelect("roster-pos-filter", POSITIONS, "All positions");
    fillSelect("roster-sort-filter", [{ value: "barangay", label: "Barangay A–Z" }, { value: "name", label: "Official Name A–Z" }, { value: "rank", label: "Kagawad Rank (1–7)" }]);

    const render = tableRenderer("roster-tbody", (o) => `
      <td><div class="official-cell">${o.hasPhoto ? `<button type="button" class="official-avatar roster-photo-button" data-photo-id="${o.id}" aria-label="View portrait of ${esc(o.name)}"><img src="${SB.officialPhotoHref(o.id)}" alt="" /></button>` : `<span class="official-avatar">${esc(initials(o.name))}</span>`}<span class="official-name">${esc(o.name)}</span></div></td>
      <td>${esc(o.barangay)}</td>
      <td>${esc(o.position)}</td>
      <td class="muted-cell">${esc(o.committee || "—")}</td>
      <td class="muted-cell">${o.rank ?? "—"}</td>
      <td class="muted-cell">${esc(termLabel(o.term))}</td>`, "No officials match these filters.");
    const pg = pager("roster-tbody", render, { size: 10, noun: "officials" });
    const posOrder = (p) => POSITIONS.indexOf(p);
    closeButtons("roster-photo-modal", "btn-close-roster-photo");
    delegate("roster-tbody", "button[data-photo-id]", btn => {
      const official = officials.find(o => Number(o.id) === Number(btn.dataset.photoId));
      if (!official || !official.hasPhoto) return;
      $("roster-photo-full").src = SB.officialPhotoHref(official.id);
      $("roster-photo-full").alt = `Portrait of ${official.name}`;
      $("roster-photo-name").textContent = official.name;
      $("roster-photo-position").textContent = official.position;
      modal("roster-photo-modal", true);
    });

    function apply() {
      const b = $("roster-brgy-filter").value, t = $("roster-term-filter").value, p = $("roster-pos-filter").value;
      const sort = $("roster-sort-filter").value;
      const list = officials.filter((o) =>
        (b === "all" || o.barangayId === Number(b)) && (t === "all" || o.term === t) && (p === "all" || o.position === p));
      list.sort((x, y) => {
        if (sort === "name") return x.name.localeCompare(y.name);
        if (sort === "rank") {
          const kx = x.position === "Barangay Kagawad" ? 0 : 1, ky = y.position === "Barangay Kagawad" ? 0 : 1;
          return kx - ky || (x.rank ?? 99) - (y.rank ?? 99) || x.barangay.localeCompare(y.barangay);
        }
        return x.barangay.localeCompare(y.barangay) || y.term.localeCompare(x.term) || posOrder(x.position) - posOrder(y.position) || (x.rank ?? 0) - (y.rank ?? 0);
      });
      pg.set(list);
    }
    SB.onChange(["roster-brgy-filter", "roster-term-filter", "roster-pos-filter", "roster-sort-filter"], apply);
    apply();
  });

  /* =============================== RANKINGS ============================== */
  SB.page("super-admin:rankings", async () => {
    const activities = await api("activities");
    fillSelect("rank-activity-filter", unique(activities.map((a) => a.title)).sort(), "All activities");
    fillSelect("rank-type-filter", FREQUENCIES, "All Event Types");
    $("rank-activity-filter").value = "all";
    $("rank-type-filter").value = "all";
    if ($("rank-date-from")) $("rank-date-from").value = "";
    if ($("rank-date-to")) $("rank-date-to").value = "";

    const render = tableRenderer("rankings-tbody", (r) => `
      <td class="rank-num">${r.rank ?? "—"}</td>
      <td><strong>${esc(r.name)}</strong></td>
      <td class="stat-ontime" style="text-align:center;">${r.onTime}</td>
      <td class="stat-late" style="text-align:center;">${r.late}</td>
      <td class="stat-missing" style="text-align:center;">${r.missing}${r.denied ? `<br><small>+${r.denied} denied</small>` : ""}</td>
      <td class="points-earned" style="text-align:center;">${points(r.points)}</td>
      <td style="text-align:center;">${points(r.possible)}</td>
      <td style="text-align:center;"><span class="compliance-pct">${percent(r.compliance)}</span></td>`,
      "No ranking data yet.");
    const pg = pager("rankings-tbody", render, { size: 10, noun: "barangays" });

    async function load() {
      const q = new URLSearchParams();
      const t = $("rank-activity-filter").value;
      const f = $("rank-type-filter").value;
      const df = $("rank-date-from")?.value || "";
      const dt = $("rank-date-to")?.value || "";
      if (t !== "all") q.set("title", t);
      if (f !== "all") q.set("frequency", f);
      if (df) q.set("dateFrom", df);
      if (dt) q.set("dateTo", dt);
      pg.set(await api(`rankings${q.toString() ? "?" + q : ""}`));
    }
    SB.onChange(["rank-activity-filter", "rank-type-filter", "rank-date-from", "rank-date-to"], load);
    await load();
  });

  /* ================================ REPORTS ============================== */
  SB.page("super-admin:reports", async () => {
    const barangays = await api("barangays");
    fillSelect("rep-type-select", [
      { value: "summary", label: "Submission Summary" },
      { value: "ranking", label: "Compliance Ranking Sheet" },
      { value: "delinquent", label: "Late & Delinquent Log" }
    ], null, "Select report type");
    fillSelect("rep-freq-select", FREQUENCIES, "All Event Types", "Select event type");
    fillSelect("rep-brgy-select", barangays.map((b) => ({ value: b.id, label: b.name })), "All barangays", "Select barangay");

    const REQUIRED_IDS = ["rep-type-select", "rep-freq-select", "rep-date-from", "rep-date-to", "rep-brgy-select"];
    const label = (id) => { const s = $(id); return s.selectedOptions[0]?.textContent || ""; };

    let currentColumns = [];
    const sheets = $("official-report-sheets");
    function officialSheet(sheet, from, to) {
      const heading = { MONTHLY: "Monthly", WEEKLY: "Weekly", YEARLY: "Yearly", NORMAL: "Activity" }[sheet.frequency] || "Activity";
      return `<article class="official-report-sheet">
        <header class="official-report-letterhead">
          <img src="../assets/img/dilg-logo.png" alt="DILG seal">
          <div>Republic of the Philippines<br><strong>DEPARTMENT OF THE INTERIOR AND LOCAL GOVERNMENT</strong><br>Municipal Operations Office<br>Talisay, Camarines Norte</div>
          <img src="../assets/img/bgpilipinas.jpg" alt="Bagong Pilipinas">
        </header>
        <h2>${heading === "Activity" ? "" : heading + " "}Activity Report Submission Summary</h2>
        <h3>${esc(sheet.title)}</h3>
        <p><strong>Reporting Period:</strong> ${esc(from)} - ${esc(to)}</p>
        <p class="official-report-intro">This report summarizes the submission and compliance status of ${sheet.rows.length === 15 ? "the 15 barangays" : "the selected barangay(s)"} for the selected activity during ${esc(sheet.period)} (deadline: ${esc(sheet.deadline.slice(0,10))}).</p>
        <table><thead><tr>${["No.", "Barangay", "Submission Date", "Status", "Score", "Remarks"].map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
        <tbody>${sheet.rows.map((r,i) => `<tr><td><strong>${i+1}</strong></td><td>${esc(r.barangay)}</td><td>${esc(r.submittedAt ? r.submittedAt.slice(0,10) : "-")}</td><td>${esc(r.status)}</td><td>${r.score === null ? "-" : Number(r.score).toFixed(1)}</td><td>${esc(r.remarks || "-")}</td></tr>`).join("")}</tbody></table>
        <footer class="official-scoring-guide"><strong>SCORING GUIDE</strong><br><b>1.0</b> - Correct/Confirmed Submission: Submitted correctly and on time.<br><b>0.5</b> - Late Submission: Confirmed report submitted after the deadline.<br><b>0</b> - No Submission after cut-off or denied report.<br><b>-</b> Pending, not yet scored, or not assigned.</footer>
        <button type="button" class="btn-outline-sm print-single-sheet">Print / Save this report as PDF</button>
      </article>`;
    }
    sheets.addEventListener("click", event => {
      const button = event.target.closest(".print-single-sheet");
      if (!button) return;
      const sheet = button.closest(".official-report-sheet");
      sheet.classList.add("print-selected");
      sheets.classList.add("print-one");
      try { window.print(); } finally {
        sheets.classList.remove("print-one");
        sheet.classList.remove("print-selected");
      }
    });
    const renderRows = (rows) => {
      const cols = currentColumns.length ? currentColumns : [
        { key: "barangay", label: "Barangay" },
        { key: "activity", label: "Activity" },
        { key: "onTime", label: "On-Time", align: "center" },
        { key: "late", label: "Late", align: "center" },
        { key: "missing", label: "Missing", align: "center" }
      ];
      tableRenderer("reports-tbody", (row) => cols.map((c) => {
        const v = row[c.key];
        const text = c.format === "datetime" ? (v ? dateTime(v) : "—") : (v ?? "—");
        return `<td class="${c.class || ""}"${c.align ? ` style="text-align:${c.align};"` : ""}>${esc(text)}</td>`;
      }).join(""), "No records match this report.")(rows);
    };
    const pg = pager("reports-tbody", renderRows, { size: 10, noun: "records" });

    $("rep-output-meta").textContent = "Complete the report setup above and click Generate Report.";
    $("reports-tbody").innerHTML = `<tr><td colspan="5" style="text-align:center;color:#64748B;padding:28px 12px;">Complete the report setup above and click Generate Report.</td></tr>`;

    async function generate() {
      const incomplete = REQUIRED_IDS.some((id) => !$(id) || $(id).value === "");
      if (incomplete) {
        alertModal("Please complete the report setup before generating the report.", "Incomplete Report Setup");
        return;
      }

      const q = new URLSearchParams({ type: $("rep-type-select").value });
      const from = $("rep-date-from").value, to = $("rep-date-to").value;
      if (from > to) return alertModal("Start date must be on or before the end date.", "Invalid Date Range");
      q.set("dateFrom", from); q.set("dateTo", to);
      [["rep-freq-select", "frequency"], ["rep-brgy-select", "barangayId"]]
        .forEach(([id, key]) => { if ($(id).value !== "all") q.set(key, $(id).value); });
      const report = await api(`reports?${q}`);

      const official = Array.isArray(report.sheets);
      sheets.hidden = !official;
      sheets.innerHTML = official ? (report.sheets.map(sheet => officialSheet(sheet, from, to)).join("") || "<p>No activities match this report period.</p>") : "";
      for (const el of document.querySelectorAll("#report-preview-card .sa-table-scroll, #report-preview-card .sa-table-hint, #report-preview-card .pagination-bar")) el.hidden = official;
      currentColumns = report.columns;
      $("rep-output-title").textContent = report.title;
      $("rep-output-meta").textContent = [label("rep-freq-select"), `${from} to ${to}`, label("rep-brgy-select")].join(" · ")
        + ` · Generated ${new Date().toLocaleString("en-US", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}`;
      $("reports-thead").innerHTML = `<tr>${report.columns.map((c) => `<th${c.align ? ` style="text-align:${c.align};"` : ""}>${esc(c.label)}</th>`).join("")}</tr>`;
      pg.set(report.rows);
    }

    $("btn-generate-report").addEventListener("click", generate);
    $("btn-print-report").addEventListener("click", () => window.print());
    $("btn-download-pdf").addEventListener("click", () => {
      toast("In the print window, choose “Save as PDF” as the destination.");
      window.print();
    });
  });

  /* ================================ UPDATES ============================== */
  SB.page("super-admin:updates", async () => {
    const barangays = await api("barangays");
    let updates = [];
    let current = null;
    $("all-brgy-count").textContent = barangays.length;

    $("brgy-recipient-list").innerHTML = barangays.map((b) =>
      `<label class="check-label"><input type="checkbox" class="brgy-rec-check" value="${b.id}"> ${esc(b.name)}</label>`).join("");
    const recBoxes = () => [...document.querySelectorAll(".brgy-rec-check")];

    const audience = (u) => {
      const parts = [];
      if (u.forBarangays) parts.push(u.targeted ? `${u.recipients.length} barangay${u.recipients.length === 1 ? "" : "s"}` : "All barangays");
      if (u.forPublic) parts.push("Public");
      return parts.join(" + ");
    };

    const render = tableRenderer("updates-tbody", (u) => `
      <td class="updates-title-cell"><div class="activity-title">${esc(u.title)}</div><div class="ann-preview-text">${esc(preview(u.body, 100))}</div>
          ${u.attachmentName ? `<div class="muted-hint">📎 ${esc(u.attachmentName)}</div>` : ""}</td>
      <td class="muted-cell">${esc(audience(u))}</td>
      <td>${pill(u.status === "published" ? "Published" : "Draft", u.status === "published" ? "green" : "gray")}</td>
      <td class="muted-cell">${u.publishedAt ? date(u.publishedAt) : "—"}</td>
      <td class="updates-action-td">
        <div class="updates-action-cell">
          <button type="button" class="text-link-action text-link-navy" data-act="edit" data-id="${u.id}">Edit</button>
          <button type="button" class="text-link-action text-link-crimson" data-act="delete" data-id="${u.id}">Delete</button>
        </div>
      </td>`, "No announcements yet. Click “New Announcement” to write one.");
    const pg = pager("updates-tbody", render, { size: 10, noun: "announcements" });

    function apply() {
      const q = $("ann-search-input").value.trim().toLowerCase();
      const st = $("ann-status-filter").value;
      pg.set(updates.filter((u) => (st === "all" || u.status === st) && (!q || `${u.title} ${u.body}`.toLowerCase().includes(q))));
    }
    async function load() { updates = await api("updates"); apply(); }
    SB.onChange(["ann-search-input", "ann-status-filter"], debounced(apply, 100));

    function syncForm() {
      const forB = $("aud-barangay").checked;
      $("recipients-section").style.display = forB ? "" : "none";
      const specific = forB && $("scope-specific").checked;
      $("specific-brgy-box").hidden = !specific;
      $("specific-brgy-box").style.display = specific ? "block" : "none";
      const n = recBoxes().filter((b) => b.checked).length;
      $("selected-brgy-count").textContent = `${n} barangay${n === 1 ? "" : "s"} selected.`;
    }
    $("announcement-form").addEventListener("change", syncForm);
    $("brgy-recipient-search").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      recBoxes().forEach((b) => { b.closest("label").style.display = b.closest("label").textContent.toLowerCase().includes(q) ? "" : "none"; });
    });

    function fileLabel() {
      const chosen = $("ann-file-input").files[0];
      const wrap = $("ann-remove-wrap");
      $("ann-file-label").textContent = chosen ? chosen.name : (current?.attachmentName ? `Current: ${current.attachmentName}` : "No file chosen");
      if (wrap) wrap.style.display = current?.attachmentName && !chosen ? "block" : "none";
    }
    if (!$("ann-remove-wrap")) {
      $("ann-file-label").insertAdjacentHTML("afterend",
        `<label id="ann-remove-wrap" style="display:none;font-size:12px;color:#B91C1C;margin-top:6px;"><input type="checkbox" id="ann-remove-att"> Remove current attachment</label>`);
    }
    $("ann-file-input").addEventListener("change", fileLabel);

    function openForm(u) {
      current = u || null;
      $("announcement-form").reset();
      $("ann-id").value = u ? u.id : "";
      $("ann-modal-title").textContent = u ? "Edit Announcement" : "New Announcement";
      $("ann-title").value = u ? u.title : "";
      $("ann-message").value = u ? u.body : "";
      $("aud-barangay").checked = u ? u.forBarangays : true;
      $("aud-public").checked = u ? u.forPublic : false;
      const specific = u ? u.targeted : false;
      $("scope-specific").checked = specific;
      $("scope-all").checked = !specific;
      recBoxes().forEach((b) => { b.checked = !!u && u.recipients.includes(Number(b.value)); });
      $("brgy-recipient-search").value = "";
      recBoxes().forEach((b) => { b.closest("label").style.display = ""; });
      const remove = $("ann-remove-att"); if (remove) remove.checked = false;
      fileLabel();
      syncForm();
      modal("announcement-modal", true);
    }

    async function save(status) {
      const forB = $("aud-barangay").checked, forP = $("aud-public").checked;
      if (!forB && !forP) return toast("Choose at least one audience.", "error");
      const specific = forB && $("scope-specific").checked;
      const picked = recBoxes().filter((b) => b.checked).map((b) => b.value);
      if (specific && !picked.length) return toast("Select at least one barangay, or choose “All barangays”.", "error");
      const f = new FormData();
      f.append("title", $("ann-title").value.trim());
      f.append("body", $("ann-message").value.trim());
      f.append("forBarangays", forB ? "1" : "0");
      f.append("forPublic", forP ? "1" : "0");
      f.append("recipients", specific ? picked.join(",") : "");
      f.append("status", status);
      const file = $("ann-file-input").files[0];
      if (file) f.append("file", file);
      if ($("ann-remove-att")?.checked) f.append("removeAttachment", "1");
      const id = $("ann-id").value;
      const result = await api(id ? `updates/${id}` : "updates", id ? "PUT" : "POST", f);
      modal("announcement-modal", false);
      toast(result.message, "success");
      load();
    }

    $("btn-open-new-ann").addEventListener("click", () => openForm(null));
    closeButtons("announcement-modal", "btn-close-ann-modal", "btn-cancel-ann-modal");
    $("announcement-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!$("announcement-form").reportValidity()) return;
      const isEdit = Boolean($("ann-id").value);
      const title = $("ann-title").value.trim();
      const ok = await confirmModal({
        title: isEdit ? "Update & Publish Announcement" : "Publish Announcement",
        message: isEdit
          ? `Are you sure you want to apply changes and publish “${title}”?`
          : `Are you sure you want to create and publish the announcement “${title}”?`,
        confirmText: "Confirm",
        cancelText: "Cancel"
      });
      if (!ok) return;
      save("published");
    });
    $("btn-save-draft").addEventListener("click", async (e) => {
      e.preventDefault();
      if (!$("announcement-form").reportValidity()) return;
      const title = $("ann-title").value.trim();
      const ok = await confirmModal({
        title: "Save Draft",
        message: `Are you sure you want to save “${title}” as a draft?`,
        confirmText: "Save Draft",
        cancelText: "Cancel"
      });
      if (!ok) return;
      save("draft");
    });
    delegate("updates-tbody", "button[data-act]", async (btn) => {
      const u = updates.find((x) => x.id === Number(btn.dataset.id));
      if (btn.dataset.act === "edit") return openForm(u);
      const ok = await confirmModal({
        title: "Delete Announcement",
        message: `Are you sure you want to delete the announcement “${u.title}”? This cannot be undone.`,
        confirmText: "Delete",
        cancelText: "Cancel",
        danger: true
      });
      if (!ok) return;
      await api(`updates/${u.id}`, "DELETE");
      toast("Announcement deleted.", "success");
      load();
    });
    await load();
  });

  /* ================================ ACCOUNT ============================== */
  SB.page("super-admin:account", async (me) => {
    document.querySelectorAll("#account-sub-tabs .underline-tab").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        document.querySelectorAll("#account-sub-tabs .underline-tab").forEach((b) => b.classList.toggle("active", b === tabBtn));
        ["pane-barangay-accounts", "pane-my-profile"].forEach((id) => { $(id).style.display = id === tabBtn.dataset.pane ? "block" : "none"; });
      });
    });

    $("sa-full-name").value = me.name;
    $("sa-email").value = me.email || "";
    $("sa-office").value = "DILG Municipal Office — Talisay, Camarines Norte";
    $("superadmin-profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const ok = await confirmModal({
        title: "Save Profile Changes",
        message: "Are you sure you want to save these changes to your Super Admin profile?",
        confirmText: "Save Changes",
        cancelText: "Cancel"
      });
      if (!ok) return;
      await api("profile", "PUT", { name: $("sa-full-name").value.trim(), email: $("sa-email").value.trim() });
      document.querySelector(".user-name").textContent = $("sa-full-name").value.trim();
      toast("Profile saved.", "success");
    });
    $("superadmin-password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if ($("sa-new-pass").value !== $("sa-confirm-pass").value) return toast("The new passwords do not match.", "error");
      const ok = await confirmModal({
        title: "Update Password",
        message: "Are you sure you want to update your Super Admin password?",
        confirmText: "Update Password",
        cancelText: "Cancel"
      });
      if (!ok) return;
      await api("password", "PUT", { currentPassword: $("sa-cur-pass").value, newPassword: $("sa-new-pass").value });
      e.target.reset();
      toast("Password updated.", "success");
    });

    const barangays = await api("barangays");
    fillSelect("acc-brgy-filter", barangays.map((b) => b.name), "All barangays");
    let accounts = [];
    let selected = null;

    const render = tableRenderer("accounts-tbody", (a) => `
      <td><strong>${esc(a.barangay)}</strong></td>
      <td>${esc(a.roleLabel)}</td>
      <td class="muted-cell">${esc(a.username)}</td>
      <td>${pill(a.status === "active" ? "Active" : "Inactive", a.status === "active" ? "green" : "gray")}</td>
      <td class="acc-action-td">
        <div class="acc-action-group">
          <button type="button" class="btn-navy btn-view-acc" data-act="view" data-id="${a.id}">View</button>
          <button type="button" class="${a.status === "active" ? "btn-deactivate-soft" : "btn-activate-soft"}" data-act="toggle" data-id="${a.id}">${a.status === "active" ? "Deactivate" : "Activate"}</button>
          <button type="button" class="btn-delete-account" data-act="delete" data-id="${a.id}">Delete</button>
        </div>
      </td>`, "No accounts match these filters.");
    const pg = pager("accounts-tbody", render, { size: 10, noun: "accounts" });

    function apply() {
      const q = $("acc-search-input").value.trim().toLowerCase();
      const b = $("acc-brgy-filter").value, r = $("acc-role-filter").value, s = $("acc-status-filter").value;
      const roleMap = { "Barangay Captain": "captain", "Barangay Secretary": "secretary" };
      pg.set(accounts.filter((a) =>
        (b === "all" || a.barangay === b) &&
        (r === "all" || a.role === (roleMap[r] || r)) &&
        (s === "all" || a.status === s.toLowerCase()) &&
        (!q || `${a.barangay} ${a.username} ${a.roleLabel}`.toLowerCase().includes(q))));
    }
    let requests = [];
    async function loadRequests() {
      const data = await api("account-requests");
      requests = data.requests;
      $("account-requests-card").hidden = !requests.length;
      $("account-requests-list").innerHTML = requests.map(r => `<div class="account-request-row"><div><strong>${esc(r.full_name)}</strong><div class="card-sub">${esc(r.barangay)} · ${r.role === "captain" ? "Barangay Captain" : "Barangay Secretary"}</div></div><div class="acc-action-group"><button type="button" class="btn-navy" data-request="create" data-id="${r.id}">Review &amp; Create</button><button type="button" class="btn-rose" data-request="decline" data-id="${r.id}">Decline</button></div></div>`).join("");
    }
    async function load() { accounts = await api("accounts"); apply(); await loadRequests(); }
    SB.onChange(["acc-search-input", "acc-brgy-filter", "acc-role-filter", "acc-status-filter"], debounced(apply, 100));

    fillSelect("acc-create-barangay", barangays.map(b => ({value:b.id,label:b.name})), null, "Select barangay");
    function occupiedPosition() {
      return accounts.some(a => Number(a.barangayId) === Number($("acc-create-barangay").value) && a.role === $("acc-create-role").value);
    }
    function validatePosition() {
      const occupied = occupiedPosition();
      $("acc-create-warning").hidden = !occupied;
      $("acc-create-warning").textContent = occupied ? "An account already exists for this barangay and position. Select another unassigned position." : "";
      $("btn-save-create-account").disabled = occupied;
      return !occupied;
    }
    function openCreate(request = null) {
      $("account-create-form").reset();
      if (request) {
        $("acc-create-barangay").value = request.barangay_id;
        $("acc-create-role").value = request.role;
        $("acc-create-name").value = request.full_name;
      }
      validatePosition(); modal("account-create-modal", true);
    }
    $("btn-create-account").addEventListener("click", () => openCreate());
    closeButtons("account-create-modal", "btn-close-create-account", "btn-cancel-create-account");
    SB.onChange(["acc-create-barangay", "acc-create-role"], validatePosition);
    delegate("account-requests-list", "button[data-request]", async btn => {
      const req = requests.find(r => Number(r.id) === Number(btn.dataset.id));
      if (!req) return;
      if (btn.dataset.request === "create") return openCreate(req);
      if (!await confirmModal({title:"Decline Account Request",message:`Decline the request for ${req.full_name}?`,confirmText:"Decline",danger:true})) return;
      const result = await api(`account-requests/${req.id}/decline`, "PUT"); toast(result.message,"success"); await loadRequests();
    });
    $("account-create-form").addEventListener("submit", async e => {
      e.preventDefault();
      if (!validatePosition()) return;
      const body = {barangayId:Number($("acc-create-barangay").value),role:$("acc-create-role").value,name:$("acc-create-name").value.trim(),username:$("acc-create-username").value.trim(),newPassword:$("acc-create-password").value};
      if (!await confirmModal({title:"Create Barangay Account",message:`Create the ${body.role} account for ${body.name}?`,confirmText:"Create Account"})) return;
      const save = $("btn-save-create-account"); save.disabled = true;
      try {
        const result = await api("accounts", "POST", body);
        modal("account-create-modal", false); e.target.reset(); toast(result.message,"success"); await load();
      } finally { save.disabled = false; }
    });

    function resultBox() {
      let box = $("acc-reset-result");
      if (!box) {
        $("account-reset-form").insertAdjacentHTML("afterend", `<div id="acc-reset-result" style="display:none;margin:12px 20px 18px;padding:12px 14px;border-radius:8px;background:#ECFDF5;border:1px solid #A7F3D0;font-size:13px;color:#065F46;"></div>`);
        box = $("acc-reset-result");
      }
      return box;
    }

    delegate("accounts-tbody", "button[data-act]", async (btn) => {
      const a = accounts.find((x) => x.id === Number(btn.dataset.id));
      if (!a) return;
      if (btn.dataset.act === "view") {
        selected = a;
        $("acc-detail-id").value = a.id;
        $("acc-detail-brgy").textContent = a.barangay;
        $("acc-detail-role").textContent = a.roleLabel;
        $("acc-detail-user").textContent = a.username;
        $("acc-detail-status").textContent = a.status === "active" ? "Active" : "Inactive";
        $("acc-detail-name").textContent = a.name;
        $("acc-temp-password").value = "";
        resultBox().style.display = "none";
        return modal("account-view-modal", true);
      }
      if (btn.dataset.act === "delete") {
        if (!await confirmModal({title:"Permanently Delete Account",message:`Permanently delete ${a.username}? This cannot be undone. Historical barangay reports are retained, but the account cannot sign in again.`,confirmText:"Delete Permanently",danger:true})) return;
        const result = await api(`accounts/${a.id}`, "DELETE"); toast(result.message,"success"); await load(); return;
      }
      const next = a.status === "active" ? "inactive" : "active";
      if (!await confirmModal({title:next === "inactive" ? "Deactivate Account" : "Activate Account",message:next === "inactive" ? `Deactivate ${a.username}? They will no longer be able to sign in, but the account and report records will be retained.` : `Restore sign-in access for ${a.username}?`,confirmText:next === "inactive" ? "Deactivate" : "Activate",danger:next === "inactive"})) return;
      await api(`accounts/${a.id}/status`, "PUT", { status: next });
      toast(`${a.username} is now ${next}.`, "success");
      load();
    });
    closeButtons("account-view-modal", "btn-close-acc-modal", "btn-cancel-acc-modal");

    $("account-reset-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!selected || !await confirmModal({title:"Confirm Password Change",message:`Reset the password for ${selected.username}? The old password will stop working.`,confirmText:"Reset Password",danger:true})) return;
      const result = await api(`accounts/${selected.id}/reset-password`, "POST", { newPassword: $("acc-temp-password").value.trim() });
      const box = resultBox();
      box.style.display = "block";
      box.innerHTML = `New password for <strong>${esc(selected.username)}</strong>:<br>
        <code style="font-size:16px;font-weight:700;user-select:all;">${esc(result.temporaryPassword)}</code><br>
        <small>Write it down now and share it privately with the account holder. Only the Super Admin can reset it again.</small>`;
      $("acc-temp-password").value = "";
    });
    await load();
  });
})();
