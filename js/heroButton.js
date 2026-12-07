// js/heroButton.js
// Customer page hero: takes away the area search box and keeps only the
// "Find charging spots" button, which now jumps to the list of charging spots.
//
// Load it on customer/index.html only:
//   <script type="module" src="../js/heroButton.js"></script>

function findHero() {
  const input = [...document.querySelectorAll("input")]
    .find(i => /enter area|locality|pin\s*code/i.test(i.placeholder || ""));
  if (!input) return null;

  // Climb up until we reach the container that also holds the button
  let box = input.parentElement;
  let button = null;
  while (box && !button) {
    button = [...box.querySelectorAll("button, a")]
      .find(b => /find charging spots/i.test(b.textContent));
    if (!button) box = box.parentElement;
  }
  return button ? { input, box, button } : null;
}

function goToSpots() {
  let target = null;
  const link = [...document.querySelectorAll("a[href^='#']")]
    .find(a => /find chargers/i.test(a.textContent));
  if (link && link.getAttribute("href").length > 1) {
    try { target = document.querySelector(link.getAttribute("href")); } catch (_) { /* ignore */ }
  }
  if (!target) {
    target = [...document.querySelectorAll("h1, h2, h3")]
      .find(h => /popular charging spots/i.test(h.textContent));
  }
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function apply() {
  const hero = findHero();
  if (!hero || hero.input.dataset.evcsHeroDone) return;
  const { input, box, button } = hero;
  input.dataset.evcsHeroDone = "1";

  // The page's own button code may still read this box, so it is hidden, not deleted.
  input.removeAttribute("required");
  input.value = "";
  let hideEl = input;
  while (hideEl.parentElement && hideEl.parentElement !== box && !hideEl.parentElement.contains(button)) {
    hideEl = hideEl.parentElement;
  }
  hideEl.style.display = "none";

  // The white bar that framed the search box is no longer needed
  Object.assign(box.style, {
    display: "inline-flex",
    width: "auto",
    padding: "0",
    background: "transparent",
    boxShadow: "none",
    border: "0"
  });

  // If the page does not scroll by itself, take the customer to the spots list
  button.addEventListener("click", () => {
    const before = window.scrollY;
    setTimeout(() => {
      if (Math.abs(window.scrollY - before) < 40) goToSpots();
    }, 500);
  });
}

apply();
setTimeout(apply, 1000);
setTimeout(apply, 3000);
