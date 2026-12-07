// js/contacts.js
// Owner dashboard: shows each CONFIRMED booking with the customer's name and phone number.
// Customers share their number per booking (bookingContacts/{bookingId}), and the
// Firestore rules let the owner read it only after the booking is confirmed.
//
// Load it on owner/index.html only:
//   <script type="module" src="../js/contacts.js"></script>

import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  doc, getDoc, collection, query, where, onSnapshot
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// Statuses that count as "confirmed by the owner"
const CONFIRMED = ["confirmed", "accepted", "approved"];

const text = v => (typeof v === "string" || typeof v === "number") ? String(v) : "";
const cleanPhone = v => String(v || "").replace(/[^\d+]/g, "");

function bookingTitle(b) {
  return text(b.spotName) || text(b.stationName) || text(b.chargerName) ||
    text(b.spot) || text(b.title) || "Charging spot";
}

function bookingWhen(b) {
  const date = text(b.date) || text(b.bookingDate);
  const time = text(b.timeSlot) || text(b.slot) || text(b.time) ||
    (text(b.startTime) ? text(b.startTime) + (text(b.endTime) ? " – " + text(b.endTime) : "") : "");
  return [date, time].filter(Boolean).join(" · ");
}

function sortKey(b) {
  if (b.createdAt && b.createdAt.seconds) return b.createdAt.seconds;
  const t = Date.parse(text(b.date));
  return isNaN(t) ? 0 : t / 1000;
}

/* ---------- Styles (same green palette as the site) ---------- */
const css = `
.evcsCtRow{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding:14px 0;border-bottom:1px solid #e4ebe6}
.evcsCtRow:last-child{border-bottom:0}
.evcsCtRow b{display:block;font-size:16px;color:#172b25}
.evcsCtRow span{display:block;font-size:14px;color:#718078}
.evcsCtCall{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:12px;background:#087a58;color:#fff;font-size:15px;font-weight:700;text-decoration:none}
.evcsCtCall:hover{background:#073e34}
.evcsCtCall:focus-visible{outline:2px solid #f5b400;outline-offset:2px}
.evcsCtNone{max-width:240px;color:#718078;font-size:14px;text-align:right}
.evcsCtNote{margin:0;padding:12px 0;color:#718078;font-size:14px;text-align:center}
`;
const styleEl = document.createElement("style");
styleEl.textContent = css;
document.head.appendChild(styleEl);

const PHONE_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>';

/* ---------- Section on the dashboard (built here, so the page needs no edits) ---------- */
function ensureSection() {
  let section = document.getElementById("customerContacts");
  if (section) return section;

  section = document.createElement("section");
  section.id = "customerContacts";
  section.style.display = "none";
  section.innerHTML = `
    <div class="sectionHead">
      <div>
        <h2>Customer contacts</h2>
        <p>Phone numbers of customers whose bookings you have confirmed</p>
      </div>
    </div>
    <div class="panel"><div id="customerContactsList"></div></div>`;

  // Place it right after the booking requests panel; fall back to the end of the page
  const bookingsPanel = document.getElementById("bookingList");
  const anchor = bookingsPanel ? bookingsPanel.closest(".panel") : null;
  if (anchor) anchor.insertAdjacentElement("afterend", section);
  else (document.querySelector("main") || document.body).appendChild(section);
  return section;
}

function showNote(list, message) {
  list.replaceChildren();
  const p = document.createElement("p");
  p.className = "evcsCtNote";
  p.textContent = message;
  list.appendChild(p);
}

let renderToken = 0;

async function render(list, bookings) {
  const token = ++renderToken;
  const confirmed = bookings
    .filter(b => CONFIRMED.includes(String(b.status || "").toLowerCase()))
    .sort((a, b) => sortKey(b) - sortKey(a));

  if (!confirmed.length) {
    showNote(list, "No confirmed bookings yet. Customer phone numbers appear here after you confirm a booking.");
    return;
  }

  const rows = await Promise.all(confirmed.map(async b => {
    let contact = null;
    try {
      const snap = await getDoc(doc(db, "bookingContacts", b.id));
      if (snap.exists()) contact = snap.data();
    } catch (err) {
      // No contact record yet (the customer has not added a number), or not readable
    }
    return { b, contact };
  }));

  if (token !== renderToken) return; // a newer update arrived while loading
  list.replaceChildren();

  rows.forEach(({ b, contact }) => {
    const row = document.createElement("div");
    row.className = "evcsCtRow";

    const info = document.createElement("div");
    const name = document.createElement("b");
    name.textContent = (contact && text(contact.customerName)) || text(b.customerName) || "Customer";
    const what = document.createElement("span");
    what.textContent = bookingTitle(b);
    const when = document.createElement("span");
    when.textContent = bookingWhen(b) || "Time not available";
    info.append(name, what, when);

    const phone = contact ? text(contact.customerPhone) : "";
    let action;
    if (phone) {
      action = document.createElement("a");
      action.className = "evcsCtCall";
      action.href = "tel:" + cleanPhone(phone);
      action.setAttribute("aria-label", "Call " + phone);
      action.innerHTML = PHONE_ICON;
      action.append(phone);
    } else {
      action = document.createElement("div");
      action.className = "evcsCtNone";
      action.textContent = "This customer has not added a phone number yet.";
    }

    row.append(info, action);
    list.appendChild(row);
  });
}

/* ---------- Watch this owner's bookings while logged in ---------- */
let unsubscribe = null;

onAuthStateChanged(auth, user => {
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  const section = ensureSection();
  const list = section.querySelector("#customerContactsList");

  if (!user) {
    section.style.display = "none";
    list.replaceChildren();
    return;
  }

  section.style.display = "";
  showNote(list, "Loading…");
  unsubscribe = onSnapshot(
    query(collection(db, "bookings"), where("providerId", "==", user.uid)),
    snap => render(list, snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    err => {
      console.error("Customer contacts error:", err);
      showNote(list, "Could not load customer contacts. Please reload the page.");
    }
  );
});
