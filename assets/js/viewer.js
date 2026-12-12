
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
  const response = await fetch(`${API_URL}?r=${path}${query ? "&" + query : ""}`, { credentials: "same-origin" });
  if (!response.ok) throw new Error("Request failed: " + response.status);
  return response.json();
}
const barangayPositions = [
  ["captain", "Barangay Captain"],
  ...Array.from({ length: 7 }, (_, i) => [`kagawad${i + 1}`, `Barangay Kagawad ${i + 1}`]),
  ["secretary", "Barangay Secretary"],
  ["treasurer", "Barangay Treasurer"]
];
const skPositions = [
  ["skChairman", "SK Chairman"],
  ...Array.from({ length: 7 }, (_, i) => [`skKagawad${i + 1}`, `SK Kagawad ${i + 1}`]),
  ["skSecretary", "SK Secretary"],
  ["skTreasurer", "SK Treasurer"]
];
let barangayNames = [];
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


function renderOfficialGrid(list, entries) {
  const cards = document.createDocumentFragment();

  for (const { label, details, role, barangay } of entries) {
    const item = document.createElement("li");
    const card = document.createElement("button");
    const portrait = document.createElement("span");
    const title = document.createElement("strong");
    const name = document.createElement("span");
    const contact = document.createElement("span");
    const phone = document.createElement("span");
    const email = document.createElement("span");
    const profileName = details[role] || "Name to be added";
    const profilePhone = details[role + "Phone"] || "To be added";
    const profileEmail = details[role + "Email"] || "To be added";
    const photoPath = details[role + "Photo"];

    card.type = "button";
    if (barangay) {
      card.value = barangay;
    } else {
      card.setAttribute("aria-haspopup", "dialog");
      card.addEventListener("click", () => {
        byId("profile-portrait").replaceChildren(portrait.cloneNode(true));
        byId("profile-name").textContent = profileName;
        byId("profile-role").textContent = label;
        byId("profile-phone").textContent = profilePhone;
        byId("profile-email").textContent = profileEmail;
        officialProfile.showModal();
      });
    }
    card.className = "official-card";
    portrait.className = "official-portrait";
    portrait.setAttribute("aria-hidden", "true");
    if (photoPath) {
      const photo = document.createElement("img");
      photo.src = photoPath;
      photo.alt = "";
      portrait.append(photo);
    }
    title.textContent = label;
    name.className = "official-name";
    name.textContent = profileName;
    contact.className = "official-contact";
    phone.textContent = "Contact number: " + profilePhone;
    email.textContent = "Email: " + profileEmail;
    contact.append(phone, email);
    card.append(portrait, title, name, contact);
    item.append(card);
    cards.append(item);
  }

  for (const card of list.children) scrollObserver?.unobserve(card);
  list.replaceChildren(cards);
  for (const card of list.children) observeReveal(card);
}

const POSITION_KEYS = {
  "Barangay Captain": () => "captain", "Barangay Secretary": () => "secretary", "Barangay Treasurer": () => "treasurer",
  "Barangay Kagawad": (o) => "kagawad" + o.rank, "SK Chairperson": () => "skChairman",
  "SK Kagawad": (o) => "skKagawad" + o.rank, "SK Secretary": () => "skSecretary", "SK Treasurer": () => "skTreasurer"
};
function detailsFrom(officials) {
  const details = {};
  for (const o of officials) {
    const key = POSITION_KEYS[o.position]?.(o);
    if (!key) continue;
    details[key] = o.name;
    if (o.phone) details[key + "Phone"] = o.phone;
    if (o.email) details[key + "Email"] = o.email;
    if (o.hasPhoto) details[key + "Photo"] = API_URL + "?r=public/officials/" + o.id + "/photo";
  }
  return details;
}

let rosterRequest = 0;
async function renderRoster() {
  const barangay = rosterBarangay.value;
  const term = rosterTerm.value;
  const termLabel = rosterTerm.selectedOptions[0]?.textContent ?? "";
  const ticket = ++rosterRequest;
  captainGrid.hidden = Boolean(barangay);
  rosterOfficials.hidden = !barangay;
  rosterSk.hidden = !barangay;

  let data;
  try {
    data = await publicApi("public/roster?" + new URLSearchParams({ term, ...(barangay ? { barangayId: barangayIdByName.get(barangay) } : {}) }));
  } catch {
    rosterSelection.textContent = "The roster could not be loaded. Please try again later.";
    return;
  }
  if (ticket !== rosterRequest) return;      // a newer selection replaced this one

  if (!barangay) {
    rosterSelection.textContent = "Barangay Captains · " + termLabel;
    const byBarangay = new Map(data.officials.map((o) => [o.barangay, detailsFrom([o])]));
    renderOfficialGrid(captainGrid, barangayNames.map((name) => ({
      label: name, details: byBarangay.get(name) ?? {}, role: "captain", barangay: name
    })));
    return;
  }

  const details = detailsFrom(data.officials);
  rosterSelection.textContent = barangay + " Barangay Officials · " + termLabel;
  renderOfficialGrid(rosterOfficials, barangayPositions.map(([role, label]) => ({ label, details, role })));
  renderOfficialGrid(rosterSkOfficials, skPositions.map(([role, label]) => ({ label, details, role })));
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
// The first render happens in loadPublicData() once the barangay and term lists arrive.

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
    card.querySelector(".badge").hidden = !announcement.sample;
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

const rankingsByMonth = {};   // cache of public/rankings responses, keyed by YYYY-MM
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
rankingsMonth.value = ongoingRankingMonth;

async function renderRankings() {
  const period = rankingsMonth.value;
  if (!rankingsByMonth[period]) {
    try { rankingsByMonth[period] = (await publicApi("public/rankings?month=" + period)).rankings; }
    catch { rankingsByMonth[period] = []; }
  }
  if (period !== rankingsMonth.value) return;   // the visitor already picked another month
  const rankings = rankingsByMonth[period];
  const ranksByBarangay = new Map(rankings.map(({ barangay, rank }) => [barangay, rank]));
  const results = barangayNames.map((barangay) => ({
    barangay,
    rank: ranksByBarangay.get(barangay) ?? null
  })).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity)
    || a.barangay.localeCompare(b.barangay, "fil"));

  rankingsPeriod.textContent = rankingsMonth.selectedOptions[0].textContent;
  rankingsStatus.hidden = results.some(({ rank }) => rank !== null);
  rankingRows.replaceChildren();

  for (const { rank, barangay } of results) {
    const row = rankingRows.insertRow();
    const rankCell = row.insertCell();
    if (rank !== null) rankCell.textContent = rank;
    row.insertCell().textContent = barangay;
  }
}

rankingsMonth.addEventListener("change", renderRankings);

/* ---- load everything the page shows from the database, then draw it ---- */
async function loadPublicData() {
  try {
    const [barangays, roster, updates] = await Promise.all([
      publicApi("barangays"), publicApi("public/roster"), publicApi("public/updates")
    ]);
    barangayNames = barangays.map((b) => b.name).sort((a, b) => a.localeCompare(b, "fil"));
    barangays.forEach((b) => barangayIdByName.set(b.name, b.id));

    document.querySelectorAll(".barangay-strip").forEach((list) => {
      list.replaceChildren(...barangayNames.map((name) => Object.assign(document.createElement("li"), { textContent: name })));
    });
    for (const name of barangayNames) rosterBarangay.add(new Option(name, name));

    rosterTerm.replaceChildren(...roster.terms.map((t, i) =>
      new Option(t.replace("-", "–") + (i === 0 ? " (current term)" : ""), t)));

    publishedAnnouncements = updates.map((u) => ({
      date: u.publishedAt.slice(0, 10),
      title: u.title,
      summary: u.body.length > 140 ? u.body.slice(0, 139) + "…" : u.body,
      body: u.body,
      sample: false,
      attachmentName: u.attachmentName,
      attachmentUrl: u.attachmentName ? API_URL + "?r=public/updates/" + u.id + "/file&inline=1" : null
    }));
    fillAnnouncementMonths();
  } catch (error) {
    console.error(error);
    announcementStatus.textContent = "Announcements could not be loaded. Please try again later.";
  }
  renderRoster();
  renderAnnouncements();
  renderRankings();
}
loadPublicData();

document.querySelectorAll(".photo-track").forEach((track) => {
  const copy = track.firstElementChild.cloneNode(true);
  copy.classList.add("photo-copy");
  track.append(copy);
  track.classList.add("looping");
});

byId("openSigninModal").addEventListener("click", () => setMenu(false));
