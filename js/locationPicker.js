// js/locationPicker.js
// Owner page: adds a "Use my current location" button under the "Full address" box in the
// "Add / edit charging spot" form. One click asks the browser for the owner's position and
// fills the box with the address found for it. The owner can still edit the text afterwards.
//
// Address lookup uses OpenStreetMap's free Nominatim service (one lookup per click).
//
// Load it on owner/index.html only:
//   <script type="module" src="../js/locationPicker.js"></script>

const css = `
.evcsLoc{margin-top:8px}
.evcsLocBtn{display:inline-flex;align-items:center;gap:8px;padding:9px 14px;border:1px solid #e4ebe6;border-radius:10px;background:#fff;color:#073e34;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer}
.evcsLocBtn:hover{background:#eaf5ee;border-color:#087a58}
.evcsLocBtn:disabled{opacity:.65;cursor:default}
.evcsLocBtn:focus-visible{outline:2px solid #f5b400;outline-offset:2px}
.evcsLocMsg{margin:8px 0 0;color:#718078;font-size:13px;line-height:1.5}
.evcsLocMsg.ok{color:#087a58}
.evcsLocMsg.err{color:#b74343}
.evcsLocMsg a{color:#087a58;font-weight:700}
.evcsLocCredit{margin:4px 0 0;color:#718078;font-size:12px}
.evcsLocCredit a{color:inherit}
`;
const styleEl = document.createElement("style");
styleEl.textContent = css;
document.head.appendChild(styleEl);

const PIN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>';

/* ---------- Address lookup (OpenStreetMap Nominatim) ---------- */
const cache = new Map();

async function reverseGeocode(lat, lon) {
  const key = lat.toFixed(4) + "," + lon.toFixed(4);
  if (cache.has(key)) return cache.get(key);

  const url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en" +
    "&lat=" + encodeURIComponent(lat) + "&lon=" + encodeURIComponent(lon);
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Address lookup failed (" + res.status + ")");
  const data = await res.json();
  cache.set(key, data);
  return data;
}

function buildAddress(data) {
  const a = data.address || {};
  const parts = [
    [a.house_number, a.road].filter(Boolean).join(" "),
    a.neighbourhood || a.suburb || a.quarter,
    a.village || a.town || a.city || a.city_district,
    a.state,
    a.postcode
  ].filter(Boolean);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(", ") : (data.display_name || "");
}

/* ---------- Find the "Full address" box inside the form ---------- */
function findAddressField(root) {
  const label = [...root.querySelectorAll("label")].find(l => /full address/i.test(l.textContent));
  if (!label) return null;
  const holder = label.closest(".field") || label.parentElement;
  const control = holder.querySelector("textarea, input[type='text'], input:not([type])");
  return control ? { control } : null;
}

function setMessage(el, text, kind) {
  el.className = "evcsLocMsg" + (kind ? " " + kind : "");
  el.textContent = text;
}

function enhance() {
  const root = document.getElementById("modalContent");
  if (!root) return;
  const found = findAddressField(root);
  if (!found || found.control.dataset.evcsLocation) return;
  const { control } = found;
  control.dataset.evcsLocation = "1";

  const wrap = document.createElement("div");
  wrap.className = "evcsLoc";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "evcsLocBtn";
  button.innerHTML = PIN_ICON + "<span>Use my current location</span>";

  const message = document.createElement("p");
  message.className = "evcsLocMsg";
  message.setAttribute("role", "status");
  message.textContent = "Stand at your charger for the most accurate address.";

  const credit = document.createElement("p");
  credit.className = "evcsLocCredit";
  credit.innerHTML = 'Address lookup by <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

  wrap.append(button, message, credit);
  control.insertAdjacentElement("afterend", wrap);

  button.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setMessage(message, "This browser cannot share its location. Please type the address.", "err");
      return;
    }

    button.disabled = true;
    setMessage(message, "Finding your location. Choose Allow if your browser asks.");

    navigator.geolocation.getCurrentPosition(async pos => {
      const { latitude, longitude, accuracy } = pos.coords;
      try {
        setMessage(message, "Location found. Looking up the address…");
        const data = await reverseGeocode(latitude, longitude);
        const address = buildAddress(data);
        if (!address) throw new Error("No address found for this spot");

        control.value = address;
        control.dispatchEvent(new Event("input", { bubbles: true }));
        control.dataset.lat = String(latitude);
        control.dataset.lng = String(longitude);
        window.evcsLastLocation = { lat: latitude, lng: longitude, address };

        message.className = "evcsLocMsg ok";
        message.replaceChildren(
          document.createTextNode("Address filled in. Please check it and edit if needed. "),
          Object.assign(document.createElement("a"), {
            href: "https://www.google.com/maps?q=" + latitude + "," + longitude,
            target: "_blank",
            rel: "noopener",
            textContent: "Check on Google Maps"
          })
        );
        if (accuracy > 150) {
          message.append(" Accuracy is about " + Math.round(accuracy) +
            " m, so the pin may be off. Using a phone gives a closer result.");
        }
      } catch (err) {
        console.error("Address lookup failed:", err);
        setMessage(message, "We found your location but could not look up the address. Please type it in.", "err");
      } finally {
        button.disabled = false;
      }
    }, err => {
      button.disabled = false;
      const reasons = {
        1: "Location is blocked for this site. Click the lock icon next to the web address, allow Location, and try again.",
        2: "Your location could not be found. Check that location or Wi-Fi is switched on and try again.",
        3: "Finding your location took too long. Please try again."
      };
      setMessage(message, reasons[err.code] || "Could not get your location. Please type the address.", "err");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

function start() {
  const root = document.getElementById("modalContent");
  if (!root) { setTimeout(start, 500); return; }
  new MutationObserver(enhance).observe(root, { childList: true, subtree: true });
  enhance();
}
start();
