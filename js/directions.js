// js/directions.js
// Customer page: adds a "Get directions" button to each booking in the "My Bookings" window.
// The button opens Google Maps with a route from the customer's current location to the
// owner's charging spot. Bookings that are cancelled, declined or completed get no button.
//
// Load it on customer/index.html only:
//   <script type="module" src="../js/directions.js"></script>

import { db } from "./firebase.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

const text = v => (typeof v === "string" || typeof v === "number") ? String(v) : "";
const normName = s => String(s || "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim();
const FINISHED = ["cancelled", "canceled", "declined", "rejected", "completed"];
const STATUS_LINE = /^\s*status\s*:/i;

/* ---------- Owners' spots (live), looked up by the spot name shown on the booking ---------- */
let owners = new Map();

onSnapshot(collection(db, "providers"), snap => {
  owners = new Map();
  snap.docs.forEach(d => {
    const p = d.data();
    if (p.role !== "provider") return;
    const ownerName = text(p.name);
    const title = text(p.spotName) || (ownerName ? ownerName + "'s charging spot" : "");
    if (!title) return;
    const key = normName(title);
    if (owners.has(key)) return; // if two spots share a name, the first one is used
    owners.set(key, {
      title,
      address: text(p.address) || text(p.area),
      lat: Number(p.lat),
      lng: Number(p.lng)
    });
  });
  refresh();
}, err => console.error("Directions could not load owners:", err));

/* ---------- Styles (same green palette as the site) ---------- */
const css = `
.evcsDirWrap{margin:12px 0 4px}
.evcsDirBtn{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border:1px solid #087a58;border-radius:12px;background:#fff;color:#087a58;font-family:inherit;font-size:15px;font-weight:700;text-decoration:none}
.evcsDirBtn:hover{background:#087a58;color:#fff}
.evcsDirBtn:focus-visible{outline:2px solid #f5b400;outline-offset:2px}
.evcsDirNote{margin:0;color:#718078;font-size:14px}
`;
const styleEl = document.createElement("style");
styleEl.textContent = css;
document.head.appendChild(styleEl);

const ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';

/* ---------- Reading the "My Bookings" window ---------- */
// A "Status: ..." line that is not itself inside another element starting with "Status:"
function isStatusStart(el) {
  if (!STATUS_LINE.test(el.textContent)) return false;
  const parent = el.parentElement;
  return !(parent && STATUS_LINE.test(parent.textContent));
}

function hasStatus(box) {
  return [...box.querySelectorAll("*")].some(isStatusStart);
}

// The spot name is the line just above the "Date:" line of the same booking
function titleFor(statusEl) {
  let el = statusEl.previousElementSibling;
  while (el) {
    if (/^\s*date\s*:/i.test(el.textContent)) {
      return el.previousElementSibling ? el.previousElementSibling.textContent.trim() : "";
    }
    if (STATUS_LINE.test(el.textContent)) break; // reached the previous booking
    el = el.previousElementSibling;
  }
  const heading = statusEl.parentElement && statusEl.parentElement.querySelector("h1, h2, h3, h4, h5, strong, b");
  return heading ? heading.textContent.trim() : "";
}

function attach(statusEl) {
  statusEl.dataset.evcsDir = "1";
  const status = statusEl.textContent.replace(STATUS_LINE, "").trim().toLowerCase();
  if (FINISHED.some(s => status.includes(s))) return;

  const owner = owners.get(normName(titleFor(statusEl)));
  const hasPoint = owner && Number.isFinite(owner.lat) && Number.isFinite(owner.lng);
  const destination = owner ? (hasPoint ? owner.lat + "," + owner.lng : owner.address) : "";

  const wrap = document.createElement("div");
  wrap.className = "evcsDirWrap";

  if (destination) {
    const link = document.createElement("a");
    link.className = "evcsDirBtn";
    link.href = "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" +
      encodeURIComponent(destination);
    link.target = "_blank";
    link.rel = "noopener";
    link.innerHTML = ARROW + "<span>Get directions</span>";
    wrap.appendChild(link);
  } else {
    const note = document.createElement("p");
    note.className = "evcsDirNote";
    note.textContent = "Directions are not available because the owner has not saved an address.";
    wrap.appendChild(note);
  }
  statusEl.insertAdjacentElement("afterend", wrap);
}

function scan() {
  const heading = [...document.querySelectorAll("h1, h2, h3, h4")]
    .find(h => /^\s*my bookings\s*$/i.test(h.textContent));
  if (!heading) return;

  let box = heading.parentElement;
  while (box && !hasStatus(box)) box = box.parentElement;
  if (!box) return;

  [...box.querySelectorAll("*")]
    .filter(el => isStatusStart(el) && !el.dataset.evcsDir)
    .forEach(attach);
}

// Redo everything, for example after the owners' data arrives
function refresh() {
  document.querySelectorAll(".evcsDirWrap").forEach(el => el.remove());
  document.querySelectorAll("[data-evcs-dir]").forEach(el => delete el.dataset.evcsDir);
  scan();
}

/* ---------- Watch for the window being opened or redrawn ---------- */
let timer = null;
new MutationObserver(() => {
  clearTimeout(timer);
  timer = setTimeout(scan, 120);
}).observe(document.body, { childList: true, subtree: true });

scan();
