// js/profile.js
// Customer profile menu for EV Charge Spot.
// After login, the header's "My Bookings" and "Logout" buttons are replaced by one
// round profile icon. The profile card shows the customer's details, their active
// bookings (with a Cancel button each), "My bookings" and "Log out".
//
// Load it on customer/index.html only:
//   <script type="module" src="../js/profile.js"></script>

import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  doc, getDoc, updateDoc, collection, query, where, getDocs
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

/* ---------- Styles (same green palette as the site) ---------- */
const css = `
.evcsPfHide{display:none !important}
.evcsPfIcon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;padding:0;border:1px solid #e4ebe6;border-radius:50%;background:#eaf5ee;color:#073e34;cursor:pointer}
.evcsPfIcon:hover{background:#087a58;border-color:#087a58;color:#fff}
.evcsPfIcon.float{position:fixed;top:16px;right:16px;z-index:900;box-shadow:0 4px 14px rgba(7,62,52,.18)}
.evcsPfBack{position:fixed;inset:0;z-index:1000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(7,62,52,.55)}
.evcsPfBack.open{display:flex}
.evcsPf{position:relative;width:420px;max-width:100%;max-height:calc(100vh - 32px);overflow-y:auto;padding:24px;background:#fff;color:#172b25;border-radius:18px;box-shadow:0 20px 50px rgba(7,62,52,.35);font-family:inherit}
.evcsPfX{position:absolute;top:12px;right:12px;width:34px;height:34px;border:0;border-radius:10px;background:#eaf5ee;color:#073e34;font-size:16px;cursor:pointer}
.evcsPfTop{display:flex;align-items:center;gap:14px;margin-bottom:18px;padding-right:36px}
.evcsPfAvatar{flex:none;display:flex;align-items:center;justify-content:center;width:56px;height:56px;border-radius:50%;background:#087a58;color:#fff;font-size:24px;font-weight:700}
.evcsPfTop h3{margin:0;font-size:20px;line-height:1.2;overflow-wrap:anywhere}
.evcsPfTop p{margin:4px 0 0;color:#718078;font-size:14px;overflow-wrap:anywhere}
.evcsPfList{margin:0 0 20px;border:1px solid #e4ebe6;border-radius:12px;background:#f7f9f7}
.evcsPfRow{display:flex;justify-content:space-between;gap:12px;padding:11px 14px;font-size:14px}
.evcsPfRow + .evcsPfRow{border-top:1px solid #e4ebe6}
.evcsPfRow dt{margin:0;color:#718078}
.evcsPfRow dd{margin:0;font-weight:600;text-align:right}
.evcsPfSec{margin:0 0 20px}
.evcsPfSec h4{margin:0 0 8px;font-size:14px;color:#073e34}
.evcsBkList{max-height:210px;overflow-y:auto}
.evcsBk{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid #e4ebe6;border-radius:12px}
.evcsBk + .evcsBk{margin-top:8px}
.evcsBk b{display:block;font-size:14px;overflow-wrap:anywhere}
.evcsBk span{display:block;font-size:13px;color:#718078}
.evcsBk small{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;background:#eaf5ee;color:#073e34;font-size:12px;font-weight:600;text-transform:capitalize}
.evcsBkCancel{flex:none;padding:8px 12px;border:1px solid #b74343;border-radius:10px;background:#fff;color:#b74343;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer}
.evcsBkCancel:hover{background:#fbeeee}
.evcsBkCancel:disabled{opacity:.6;cursor:default}
.evcsBkNote{margin:0;color:#718078;font-size:13px}
.evcsBkCancel.blocked{display:inline-flex;align-items:center;gap:6px;border-color:#e4ebe6;background:#f7f9f7;color:#9aa5a0;cursor:not-allowed}
.evcsBkCancel.blocked:hover{background:#f7f9f7}
.evcsBkCancel .blk{display:inline-flex;color:#b74343}
.evcsBkHint{margin:0 0 8px;color:#718078;font-size:13px}
.evcsBkHint.warn{color:#b74343;font-weight:600}
.evcsPfActions{display:flex;flex-direction:column;gap:10px}
.evcsPfActions button{padding:12px 16px;border-radius:12px;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer}
.evcsPfPrimary{border:0;background:#087a58;color:#fff}
.evcsPfPrimary:hover{background:#073e34}
.evcsPfGhost{border:1px solid #e4ebe6;background:#fff;color:#b74343}
.evcsPfGhost:hover{background:#fbeeee}
.evcsPfBack button:focus-visible,.evcsPfIcon:focus-visible{outline:2px solid #f5b400;outline-offset:2px}
`;
const styleEl = document.createElement("style");
styleEl.textContent = css;
document.head.appendChild(styleEl);

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';

/* ---------- Profile card ---------- */
const back = document.createElement("div");
back.className = "evcsPfBack";
back.innerHTML = `
  <div class="evcsPf" role="dialog" aria-modal="true" aria-labelledby="evcsPfName">
    <button type="button" class="evcsPfX" id="evcsPfClose" aria-label="Close profile">✕</button>
    <div class="evcsPfTop">
      <div class="evcsPfAvatar" id="evcsPfAvatar">C</div>
      <div><h3 id="evcsPfName">Your profile</h3><p id="evcsPfEmail"></p></div>
    </div>
    <dl class="evcsPfList">
      <div class="evcsPfRow"><dt>Account</dt><dd id="evcsPfRole"></dd></div>
      <div class="evcsPfRow"><dt>Member since</dt><dd id="evcsPfSince"></dd></div>
      <div class="evcsPfRow"><dt>Bookings made</dt><dd id="evcsPfCount"></dd></div>
    </dl>
    <div class="evcsPfSec">
      <h4>Active bookings</h4>
      <p class="evcsBkHint" id="evcsBkHint">You can cancel a booking until the owner confirms it.</p>
      <div class="evcsBkList" id="evcsBkList"></div>
    </div>
    <div class="evcsPfActions">
      <button type="button" class="evcsPfPrimary" id="evcsPfBookings">My bookings</button>
      <button type="button" class="evcsPfGhost" id="evcsPfLogout">Log out</button>
    </div>
  </div>`;
document.body.appendChild(back);

const $ = id => back.querySelector("#" + id);

function openProfile() {
  back.classList.add("open");
  fillProfile();
  $("evcsPfBookings").focus();
}
function closeProfile() {
  back.classList.remove("open");
}

back.addEventListener("click", e => { if (e.target === back) closeProfile(); });
$("evcsPfClose").addEventListener("click", closeProfile);
document.addEventListener("keydown", e => { if (e.key === "Escape") closeProfile(); });

/* ---------- Booking helpers ---------- */
// Statuses that can no longer be cancelled
const FINISHED = ["cancelled", "canceled", "declined", "rejected", "completed"];
// Statuses where the owner has confirmed the booking, so the customer can no longer cancel it
const LOCKED = ["confirmed", "accepted", "approved"];
const isLocked = b => LOCKED.includes(String(b.status || "").toLowerCase());

const BLOCKED_MESSAGE = "The owner has confirmed this booking, so it can no longer be cancelled.";
const BLOCK_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>';

const text = v => (typeof v === "string" || typeof v === "number") ? String(v) : "";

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

function showBookingNote(message) {
  const box = $("evcsBkList");
  box.replaceChildren();
  const p = document.createElement("p");
  p.className = "evcsBkNote";
  p.textContent = message;
  box.appendChild(p);
}

async function loadBookings() {
  const user = auth.currentUser;
  if (!user) return;
  showBookingNote("Loading your bookings…");
  $("evcsPfCount").textContent = "Loading…";
  $("evcsBkHint").textContent = "You can cancel a booking until the owner confirms it.";
  $("evcsBkHint").classList.remove("warn");

  try {
    const snap = await getDocs(query(collection(db, "bookings"), where("userId", "==", user.uid)));
    const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    $("evcsPfCount").textContent = String(all.length);

    const active = all
      .filter(b => !FINISHED.includes(String(b.status || "pending").toLowerCase()))
      .sort((a, b) => sortKey(b) - sortKey(a));

    if (!active.length) {
      showBookingNote("You have no active bookings to cancel.");
      return;
    }

    const box = $("evcsBkList");
    box.replaceChildren();
    active.forEach(b => {
      const row = document.createElement("div");
      row.className = "evcsBk";

      const info = document.createElement("div");
      const title = document.createElement("b");
      title.textContent = bookingTitle(b);
      const when = document.createElement("span");
      when.textContent = bookingWhen(b) || "Booking details not available";
      const status = document.createElement("small");
      status.textContent = String(b.status || "pending");
      info.append(title, when, status);

      if (isLocked(b)) {
        // Owner already confirmed: the Cancel button stays visible but is blocked (red block icon)
        const blocked = document.createElement("button");
        blocked.type = "button";
        blocked.className = "evcsBkCancel blocked";
        blocked.setAttribute("aria-disabled", "true");
        blocked.title = BLOCKED_MESSAGE;
        blocked.innerHTML = '<span class="blk">' + BLOCK_ICON + "</span>Cancel";
        blocked.addEventListener("click", () => {
          const hint = $("evcsBkHint");
          hint.textContent = BLOCKED_MESSAGE;
          hint.classList.add("warn");
        });
        row.append(info, blocked);
      } else {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "evcsBkCancel";
        cancel.textContent = "Cancel";
        cancel.addEventListener("click", () => cancelBooking(b, cancel));
        row.append(info, cancel);
      }
      box.appendChild(row);
    });
  } catch (err) {
    console.error("Could not load bookings:", err);
    $("evcsPfCount").textContent = "Not available";
    showBookingNote("Could not load your bookings. Please try again.");
  }
}

async function cancelBooking(b, button) {
  if (!confirm("Cancel this booking? The charger owner will see it as cancelled.")) return;
  button.disabled = true;
  button.textContent = "Cancelling…";
  try {
    // The owner may have confirmed it since this card was opened, so check the latest status first
    const latest = await getDoc(doc(db, "bookings", b.id));
    if (latest.exists() && isLocked(latest.data())) {
      alert("The owner has already confirmed this booking, so it can no longer be cancelled.");
      await loadBookings();
      return;
    }
    await updateDoc(doc(db, "bookings", b.id), { status: "cancelled" });
    await loadBookings();
  } catch (err) {
    console.error("Cancel failed:", err);
    button.disabled = false;
    button.textContent = "Cancel";
    alert("This booking could not be cancelled right now. Please try again in a moment.");
  }
}

/* ---------- Fill the card ---------- */
async function fillProfile() {
  const user = auth.currentUser;
  if (!user) return;

  let data = {};
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) data = snap.data();
  } catch (err) {
    console.error("Could not load profile:", err);
  }

  const name = data.name || user.displayName || (user.email ? user.email.split("@")[0] : "Customer");
  $("evcsPfName").textContent = name;
  $("evcsPfAvatar").textContent = name.trim().charAt(0).toUpperCase() || "C";
  $("evcsPfEmail").textContent = user.email || data.email || "";
  $("evcsPfRole").textContent =
    (data.isProvider || data.role === "provider") ? "Customer and charger owner" : "Customer";

  const created = data.createdAt ? new Date(data.createdAt) : null;
  const since = created && !isNaN(created)
    ? created
    : (user.metadata && user.metadata.creationTime ? new Date(user.metadata.creationTime) : null);
  $("evcsPfSince").textContent = since && !isNaN(since)
    ? since.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
    : "Not available";

  loadBookings();
}

/* ---------- Header: swap "My Bookings" + "Logout" for one profile icon ---------- */
function findHeaderBtn(...labels) {
  const all = document.querySelectorAll("header a, header button, nav a, nav button");
  return [...all].find(el => labels.includes(el.textContent.trim().toLowerCase())) || null;
}

let profileBtn = null;
let hiddenBtns = [];

function installProfileButton(attempt = 0) {
  if (profileBtn || !auth.currentUser) return;

  const bookingsBtn = findHeaderBtn("my bookings");
  const logoutBtn = findHeaderBtn("logout", "log out");

  // The page may build its header buttons a moment after login, so retry briefly.
  if (!bookingsBtn && attempt < 15) {
    setTimeout(() => installProfileButton(attempt + 1), 300);
    return;
  }

  profileBtn = document.createElement("button");
  profileBtn.type = "button";
  profileBtn.id = "evcsProfileBtn";
  profileBtn.className = "evcsPfIcon" + (bookingsBtn ? "" : " float");
  profileBtn.setAttribute("aria-label", "Open profile");
  profileBtn.title = "Profile";
  profileBtn.innerHTML = ICON;
  profileBtn.addEventListener("click", openProfile);

  if (bookingsBtn) bookingsBtn.insertAdjacentElement("beforebegin", profileBtn);
  else document.body.appendChild(profileBtn); // fallback: floating icon, top right

  [bookingsBtn, logoutBtn].forEach(b => {
    if (b) { b.classList.add("evcsPfHide"); hiddenBtns.push(b); }
  });
}

function removeProfileButton() {
  if (profileBtn) { profileBtn.remove(); profileBtn = null; }
  hiddenBtns.forEach(b => b.classList.remove("evcsPfHide"));
  hiddenBtns = [];
  closeProfile();
}

/* ---------- Actions inside the profile card ---------- */
$("evcsPfBookings").addEventListener("click", () => {
  closeProfile();
  const b = hiddenBtns.find(x => x.textContent.trim().toLowerCase() === "my bookings");
  if (b) b.click();
  else alert("My bookings is not available right now. Please reload the page and try again.");
});

$("evcsPfLogout").addEventListener("click", () => {
  closeProfile();
  if (typeof window.logoutCustomer === "function") {
    window.logoutCustomer();
    return;
  }
  const b = hiddenBtns.find(x => ["logout", "log out"].includes(x.textContent.trim().toLowerCase()));
  if (b) b.click();
});

/* ---------- Show the profile icon only while logged in ---------- */
onAuthStateChanged(auth, user => {
  if (user) installProfileButton();
  else removeProfileButton();
});
