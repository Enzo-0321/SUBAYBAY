
"use strict";

const byId = (id) => document.getElementById(id);

const menu = document.querySelector(".menu");
const header = document.querySelector(".site-header");
const navigation = byId("site-nav");
const navLinks = [...navigation.querySelectorAll("a[href^='#']")];
const sections = navLinks.map((link) => byId(link.hash.slice(1)));

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  navigation.classList.toggle("open", open);
}

function updateNavigation() {
  const headerBottom = header.getBoundingClientRect().bottom;
  header.classList.toggle("past-hero", sections[0].getBoundingClientRect().bottom <= headerBottom);
  const nearBottom = window.scrollY > 0
    && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const active = nearBottom ? sections.at(-1)
    : sections.findLast((section) => section.getBoundingClientRect().top <= headerBottom + 24) ?? sections[0];

  navLinks.forEach((link) => {
    if (link.hash === "#" + active.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") === "false"));
navigation.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || menu.getAttribute("aria-expanded") !== "true") return;
  setMenu(false);
  const section = byId(link.hash.slice(1));
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
window.addEventListener("scroll", updateNavigation, { passive: true });
window.addEventListener("resize", updateNavigation);
updateNavigation();

// All public data comes from the SUBAYBAY PHP API (no sign-in needed for these routes).
const API_URL = document.currentScript.src.replace(/assets\/js\/viewer\.js.*$/, "") + "api/index.php";
async function publicApi(route) {
  const [path, query] = route.split("?");
  const response = await fetch(`${API_URL}?r=${path}${query ? "&" + query : ""}`, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("Request failed: " + response.status);
  return response.json();
}

const barangayIdByName = new Map();
const rosterBarangay = byId("roster-barangay");
const rosterTerm = byId("roster-term");
const rosterSelection = byId("roster-selection");
const captainGrid = byId("captain-grid");
const rosterOfficials = byId("roster-officials");
const rosterSk = byId("roster-sk");
const rosterSkOfficials = byId("roster-sk-officials");
const officialProfile = byId("official-profile");
let scrollObserver;

function observeReveal(target) {
  if (!scrollObserver) return;
  target.classList.add("reveal-pending");
  scrollObserver.observe(target);
}


let openOfficialId;
function populateProfile(o, portrait, label) {
  byId("profile-portrait").replaceChildren(portrait.cloneNode(true));
  byId("profile-name").textContent = o.name;
  byId("profile-role").textContent = [label, o.barangay, o.committee, o.term].filter(Boolean).join(" • ");
  for (const field of ["phone", "email"]) {
    const value = byId("profile-" + field);
    value.parentElement.hidden = !o[field];
    value.textContent = o[field] || "";
  }
  openOfficialId = o.id;
}

function renderOfficialGrid(list, officials, overview = false) {
  const cards = document.createDocumentFragment();
  for (const o of officials) {
    const item = document.createElement("li");
    const card = document.createElement("button");
    card.type = "button";
    card.className = "official-card";
    const portrait = document.createElement("span");
    portrait.className = "official-portrait";
    portrait.setAttribute("aria-hidden", "true");
    if (o.hasPhoto) {
      const photo = document.createElement("img");
      photo.src = API_URL + "?r=public/officials/" + o.id + "/photo&v=" + encodeURIComponent(o.photoVersion);
      photo.alt = "";
      photo.onerror = () => photo.remove();
      portrait.append(photo);
    }
    const label = [o.position, o.rank].filter(Boolean).join(" ");
    if (overview) {
      card.value = o.barangay;
    } else {
      card.setAttribute("aria-haspopup", "dialog");
      card.addEventListener("click", () => {
        populateProfile(o, portrait, label);
        officialProfile.showModal();
      });
      if (officialProfile.open && openOfficialId === o.id) populateProfile(o, portrait, label);
    }
    const title = document.createElement("strong");
    title.textContent = overview ? o.barangay : label;
    const name = document.createElement("span");
    name.className = "official-name";
    name.textContent = o.name;
    card.append(portrait, title, name);
    if (o.phone || o.email) {
      const contact = document.createElement("span");
      contact.className = "official-contact";
      for (const [key, text] of [["phone","Contact number"], ["email","Email"]]) {
        if (!o[key]) continue;
        const line = document.createElement("span");
        line.textContent = text + ": " + o[key];
        contact.append(line);
      }
      card.append(contact);
    }
    item.append(card);
    cards.append(item);
  }
  for (const card of list.children) scrollObserver?.unobserve(card);
  list.replaceChildren(cards);
  for (const card of list.children) observeReveal(card);
}

let rosterRequest = 0;
let lastRoster;
async function renderRoster() {
  const barangay = rosterBarangay.value;
  const term = rosterTerm.value;
  const ticket = ++rosterRequest;
  const params = new URLSearchParams();
  if (term && term !== rosterTerm.options[0]?.value) params.set("term", term);
  if (barangay) params.set("barangayId", barangayIdByName.get(barangay));
  let data;
  try {
    data = await publicApi("public/roster?" + params);
  } catch {
    if (ticket !== rosterRequest) return;
    lastRoster = null;
    captainGrid.hidden = rosterOfficials.hidden = rosterSk.hidden = true;
    rosterSelection.textContent = "The roster could not be loaded. Please try again later.";
    return;
  }
  if (ticket !== rosterRequest) return;
  const snapshot = JSON.stringify([barangay, data]);
  if (snapshot === lastRoster) return;
  lastRoster = snapshot;
  rosterTerm.replaceChildren(...data.terms.map((t,i) =>
    new Option(t + (i === 0 ? " (current term)" : ""), t)));
  rosterTerm.value = data.term;
  const heading = barangay ? barangay + " Barangay Officials" : "Barangay Captains";
  rosterSelection.textContent = [heading, rosterTerm.selectedOptions[0]?.textContent,
    data.officials.length ? "" : "No officials recorded"].filter(Boolean).join(" • ");
  captainGrid.hidden = !!barangay;
  rosterOfficials.hidden = !barangay;
  const sk = data.officials.filter(o => o.position.startsWith("SK "));
  rosterSk.hidden = !barangay || !sk.length;
  if (officialProfile.open && (!barangay || !data.officials.some(o => o.id === openOfficialId))) officialProfile.close();
  if (!barangay) {
    renderOfficialGrid(captainGrid, data.officials.sort((a,b) => a.barangay.localeCompare(b.barangay, "fil")), true);
  } else {
    renderOfficialGrid(rosterOfficials, data.officials.filter(o => !o.position.startsWith("SK ")));
    renderOfficialGrid(rosterSkOfficials, sk);
  }
}

rosterBarangay.addEventListener("change", renderRoster);
rosterTerm.addEventListener("change", renderRoster);
officialProfile.addEventListener("click", (event) => {
  if (event.target === officialProfile) officialProfile.close();
});
captainGrid.addEventListener("click", (event) => {
  const card = event.target.closest("button.official-card");
  if (!card) return;
  rosterBarangay.value = card.value;
  renderRoster();
  rosterBarangay.focus();
});

if ("IntersectionObserver" in window && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
  const revealTargets = document.querySelectorAll([
    ".hero-inner > *",
    "#roster-title", ".roster-intro", ".roster-filters", "#roster-selection", "#roster-sk-title",
    ".official-grid > li",
    ".announcement-heading", ".announcement-grid",
    ".rankings-heading", ".rankings-card", ".footer-inner", ".footer-bottom"
  ].join(", "));
  scrollObserver = new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.remove("reveal-pending");
      target.classList.add("scroll-reveal");
      observer.unobserve(target);
    }
  }, { rootMargin: "0px 0px -24px 0px" });
  revealTargets.forEach(observeReveal);
}

let publishedAnnouncements = [];

const announcementMonth = byId("announcement-month");
const announcementGrid = byId("announcement-grid");
const announcementTemplate = byId("announcement-template");
const announcementStatus = byId("announcement-status");
const monthFormat = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function fillAnnouncementMonths() {
  announcementMonth.length = 1;               // keep the "All months" option
  for (const month of new Set(publishedAnnouncements.map(({ date }) => date.slice(0, 7)))) {
    announcementMonth.add(new Option(monthFormat.format(new Date(month + "-01")), month));
  }
}

function renderAnnouncements() {
  const month = announcementMonth.value;
  const visible = publishedAnnouncements.filter(({ date }) => !month || date.startsWith(month + "-"));
  const cards = document.createDocumentFragment();

  for (const announcement of visible) {
    const card = announcementTemplate.content.cloneNode(true);
    const time = card.querySelector("time");
    time.dateTime = announcement.date;
    time.textContent = dayFormat.format(new Date(announcement.date));
    card.querySelector("h3").textContent = announcement.title;
    card.querySelector(".announcement-summary").textContent = announcement.summary;
    card.querySelector(".announcement-body").textContent = announcement.body;
    if (announcement.attachmentUrl) {
      const link = document.createElement("a");
      link.href = announcement.attachmentUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Attachment: " + announcement.attachmentName;
      card.querySelector(".announcement-body").after(link);
    }
    cards.append(card);
  }

  announcementStatus.textContent = visible.length
    ? visible.length + (visible.length === 1 ? " announcement" : " announcements")
    : "No announcements available for this selection.";
  announcementGrid.replaceChildren(cards);
}

announcementMonth.addEventListener("change", renderAnnouncements);

const rankingsMonth = byId("rankings-month");
const rankingsPeriod = byId("rankings-period");
const rankingRows = byId("rankings-rows");
const rankingsStatus = byId("rankings-status");

const manilaCalendar = new Intl.DateTimeFormat("en-PH", {
  year: "numeric", month: "2-digit", timeZone: "Asia/Manila"
}).formatToParts(new Date());
const year = Number(manilaCalendar.find(({ type }) => type === "year").value);
const month = Number(manilaCalendar.find(({ type }) => type === "month").value);
const recentRankingMonths = Array.from({ length: 12 }, (_, offset) =>
  new Date(Date.UTC(year, month - 1 - offset, 1)).toISOString().slice(0, 7)
);
const ongoingRankingMonth = recentRankingMonths[0];
const rankingMonths = new Set(recentRankingMonths);
for (const period of [...rankingMonths].sort().reverse()) {
  const label = monthFormat.format(new Date(period + "-01"));
  rankingsMonth.add(new Option(period === ongoingRankingMonth ? label + " · Ongoing" : label, period));
}
let rankingRequest = 0;
let lastRankings;
async function renderRankings() {
  const ticket = ++rankingRequest;
  const period = rankingsMonth.value;
  let data;
  try {
    data = await publicApi("public/rankings" + (period ? "?month=" + period : ""));
  } catch {
    if (ticket !== rankingRequest) return;
    lastRankings = null;
    rankingRows.replaceChildren();
    rankingsStatus.hidden = false;
    rankingsStatus.textContent = "Rankings could not be loaded. Please try again later.";
    return;
  }
  if (ticket !== rankingRequest) return;
  const snapshot = JSON.stringify(data);
  if (snapshot === lastRankings) return;
  lastRankings = snapshot;
  rankingsPeriod.textContent = rankingsMonth.selectedOptions[0].textContent;
  rankingsStatus.hidden = data.rankings.some(r => r.rank !== null);
  rankingsStatus.textContent = "No scored reports for this period.";
  rankingRows.replaceChildren();
  for (const r of data.rankings) {
    const row = rankingRows.insertRow();
    row.insertCell().textContent = r.rank ?? "—";
    row.insertCell().textContent = r.barangay;
    row.insertCell().textContent = r.points.toFixed(1) + " / " + r.possible.toFixed(1);
    row.insertCell().textContent = r.compliance === null ? "—" : r.compliance + "%";
  }
}
rankingsMonth.addEventListener("change", renderRankings);

async function loadOffice() {
  const office = await publicApi("public/office");
  const name = byId("office-name");
  name.hidden = !office?.name;
  name.textContent = office?.name || "";
  const email = byId("office-email");
  email.hidden = !office?.email;
  if (office?.email && email.textContent !== office.email) {
    const link = document.createElement("a");
    link.href = "mailto:" + office.email;
    link.textContent = office.email;
    email.replaceChildren(link);
  } else if (!office?.email) email.replaceChildren();
}

async function loadBarangays() {
  const barangays = await publicApi("barangays");
  for (const b of barangays) {
    barangayIdByName.set(b.name, b.id);
    rosterBarangay.add(new Option(b.name, b.name));
  }
  document.querySelectorAll(".barangay-strip").forEach(list => {
    list.replaceChildren(...barangays.map(b => Object.assign(document.createElement("li"), { textContent: b.name })));
  });
}

async function loadAnnouncements() {
  try {
    const updates = await publicApi("public/updates");
    publishedAnnouncements = updates.map(u => ({
      date: u.publishedAt.slice(0, 10),
      title: u.title,
      summary: u.body.length > 140 ? u.body.slice(0, 139) + "…" : u.body,
      body: u.body,
      attachmentName: u.attachmentName,
      attachmentUrl: u.attachmentName ? API_URL + "?r=public/updates/" + u.id + "/file&inline=1" : null
    }));
    fillAnnouncementMonths();
    renderAnnouncements();
  } catch {
    announcementStatus.textContent = "Announcements could not be loaded. Please try again later.";
  }
}

function refreshPublicData() {
  if (document.hidden) return;
  if (!barangayIdByName.size) loadBarangays().catch(console.error);
  loadOffice().catch(console.error);
  renderRoster();
  renderRankings();
}
loadAnnouncements();
refreshPublicData();
setInterval(refreshPublicData, 30000);
document.addEventListener("visibilitychange", refreshPublicData);
window.addEventListener("pageshow", event => { if (event.persisted) refreshPublicData(); });

document.querySelectorAll(".photo-track").forEach((track) => {
  const copy = track.firstElementChild.cloneNode(true);
  copy.classList.add("photo-copy");
  track.append(copy);
  track.classList.add("looping");
});

byId("openSigninModal").addEventListener("click", () => setMenu(false));
