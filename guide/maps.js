// The links, track notes and original files also work without the viewer.
const guide = document.querySelector(".switching");
const sheets = [...guide.querySelectorAll(".sheet")];
const locations = guide.querySelector("#locations");
const chooser = guide.querySelector("#choose-sheet");
const statusLine = guide.querySelector("#map-status");
const frameTemplate = guide.querySelector("#map-frame");
const aliases = { "#whittier": "#map-05", "#sylva": "#map-12" };
const defaultSheet = "#map-09";

let group;
for (const item of locations.children) {
  if (item.matches("h2")) {
    group = document.createElement("optgroup");
    group.label = item.textContent;
    chooser.append(group);
  } else {
    const name = item.textContent.slice(item.firstElementChild.textContent.length).trim();
    group.append(new Option(item.firstElementChild.textContent + " · " + name, item.hash));
  }
}

// Boxes use PDF points measured from the upper left. The full-resolution PNG
// and the interactive A2 sheet have identical map and label positions.
function box(value) {
  return value.split(" ").map(Number);
}

// Keep the centre of the user's current view in place between zoom levels.
function zoom(viewer, step) {
  const pane = viewer.querySelector(".map-window");
  const frame = viewer.querySelector(".map-frame");
  const levels = [1, 1.5, 2, 3, 4];
  const index = step ? Math.min(levels.length - 1, Math.max(0, Number(pane.dataset.level) + step)) : 0;
  const scale = levels[index];
  const cx = (pane.scrollLeft + pane.clientWidth / 2) / frame.offsetWidth;
  const cy = (pane.scrollTop + pane.clientHeight / 2) / frame.offsetHeight;
  pane.dataset.level = index;
  pane.tabIndex = index ? 0 : -1;
  frame.style.width = scale * 100 + "%";
  pane.scrollLeft = index ? cx * frame.offsetWidth - pane.clientWidth / 2 : 0;
  pane.scrollTop = index ? cy * frame.offsetHeight - pane.clientHeight / 2 : 0;
  const [out, fit, plus] = viewer.querySelectorAll("[data-zoom]");
  out.disabled = fit.disabled = !index;
  plus.disabled = index === levels.length - 1;
  fit.textContent = scale * 100 + "%";
  fit.setAttribute("aria-label", fit.textContent + " · Fit map to window");
  if (step) {
    statusLine.textContent = "Zoom " + fit.textContent;
    if (pane.getBoundingClientRect().bottom > window.innerHeight) {
      viewer.scrollIntoView({ block: "start" });
    }
  }
}

function loadMap(sheet, viewer) {
  const img = viewer.querySelector("img");
  const retry = viewer.querySelector(".map-error button");
  viewer.querySelector(".map-error a").href = sheet.querySelector(".files .download").href;
  img.addEventListener("error", () => {
    if (!img.isConnected) return;
    const moveFocus = viewer.contains(document.activeElement);
    viewer.classList.add("unavailable");
    retry.removeAttribute("aria-disabled");
    statusLine.textContent = "Map unavailable. Retry or open the A2 PDF.";
    if (moveFocus) retry.focus();
  });
  img.addEventListener("load", () => {
    if (!img.isConnected || !viewer.classList.contains("unavailable")) return;
    const moveFocus = document.activeElement === retry;
    viewer.classList.remove("unavailable");
    retry.removeAttribute("aria-disabled");
    zoom(viewer, 0);
    statusLine.textContent = img.alt;
    if (moveFocus) viewer.querySelector(".view-links [aria-current]").focus();
  });
  retry.addEventListener("click", () => {
    if (retry.hasAttribute("aria-disabled")) return;
    retry.setAttribute("aria-disabled", "true");
    statusLine.textContent = "Loading map…";
    img.src = sheet.querySelector(".original").href;
  });
  img.src = sheet.querySelector(".original").href;
}

function showView(sheet, view) {
  const viewer = sheet.querySelector(".viewer");
  const links = [...viewer.querySelectorAll(".view-links a")];
  if (viewer.hidden) {
    viewer.append(frameTemplate.content.cloneNode(true));
    loadMap(sheet, viewer);
    const pane = viewer.querySelector(".map-window");
    // Touch users scroll the enlarged map natively. Offer grab-to-pan for a mouse.
    let drag;
    pane.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button || pane.dataset.level === "0") return;
      e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, left: pane.scrollLeft, top: pane.scrollTop };
    });
    pane.addEventListener("pointermove", e => {
      if (!drag || !(e.buttons & 1)) return;
      const dx = drag.x - e.clientX, dy = drag.y - e.clientY;
      if (Math.abs(dx) + Math.abs(dy) < 4) return;
      pane.setPointerCapture(e.pointerId);
      pane.scrollTo(drag.left + dx, drag.top + dy);
    });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
      pane.addEventListener(type, () => { drag = null; });
    }
    viewer.hidden = false;
  }

  const frame = viewer.querySelector(".map-frame");
  const img = frame.querySelector("img");
  const full = links[0];
  const [,, pageWidth, pageHeight] = box(full.dataset.box);
  const [x, y, width, height] = box(view.dataset.box);
  const title = sheet.querySelector("h2").textContent;
  const label = view.getAttribute("aria-label") || view.textContent;
  for (const link of links) {
    if (link === view) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }

  frame.style.aspectRatio = width + " / " + height;
  img.style.width = pageWidth / width * 100 + "%";
  img.style.height = pageHeight / height * 100 + "%";
  img.style.left = -x / width * 100 + "%";
  img.style.top = -y / height * 100 + "%";
  img.alt = title + " track map · " + label;
  frame.querySelectorAll("a").forEach(a => a.remove());
  if (!viewer.classList.contains("unavailable")) zoom(viewer, 0);

  function hotspot(target, rect) {
    const a = document.createElement("a");
    a.href = target.hash;
    a.title = target.title || "Return to full sheet";
    a.setAttribute("aria-label", a.title);
    // Keyboard users have the same links immediately above the image.
    a.tabIndex = -1;
    if (rect) {
      const [left, top, w, h] = box(rect);
      a.style.left = (left - x) / width * 100 + "%";
      a.style.top = (top - y) / height * 100 + "%";
      a.style.width = w / width * 100 + "%";
      a.style.height = h / height * 100 + "%";
    } else {
      a.className = "reset";
    }
    frame.append(a);
  }

  let caption;
  if (view.dataset.pin) {
    hotspot(full);
    caption = label + " · Select the map to return to the full sheet.";
  } else {
    for (const detail of links.slice(2)) {
      hotspot(detail, detail.dataset.pin);
      if (view === full) hotspot(detail, detail.dataset.box);
    }
    caption = view === full ? "Select a letter or a detail panel to zoom in." : "Select a letter to view the tracks up close.";
  }
  viewer.querySelector(".map-caption p").textContent = caption;
  if (!viewer.classList.contains("unavailable")) statusLine.textContent = img.alt;
  document.title = title + " | Switching guide | BMR Modding";
}

function render(hash) {
  const key = aliases[hash] || hash;
  const sheet = sheets.find(s => key === "#" + s.id || key.startsWith("#" + s.id + "-"))
    || document.querySelector(defaultSheet);
  const views = [...sheet.querySelectorAll(".view-links a")];
  const view = views.find(a => a.hash === key) || views[0];
  for (const candidate of sheets) {
    if (!candidate.hidden && candidate !== sheet) {
      // Release the previous 4608 × 3259 image on small devices.
      const viewer = candidate.querySelector(".viewer");
      viewer.hidden = true;
      viewer.classList.remove("unavailable");
      viewer.querySelectorAll(".map-error, .zoom-tools, .map-window, .map-caption").forEach(el => el.remove());
    }
    candidate.hidden = candidate !== sheet;
  }
  chooser.value = "#" + sheet.id;
  for (const link of locations.querySelectorAll("a")) {
    if (link.hash === chooser.value) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  showView(sheet, view);
  return sheet;
}

function navigate(hash) {
  if (location.hash !== hash) history.pushState(null, "", hash);
  const sheet = render(hash);
  const target = hash === "#" + sheet.id ? guide : sheet.querySelector(".viewer");
  if (target.getBoundingClientRect().top < 0) target.scrollIntoView({ block: "start" });
}

guide.addEventListener("click", event => {
  const control = event.target.closest("[data-zoom]");
  if (control) {
    zoom(control.closest(".viewer"), Number(control.dataset.zoom));
    return;
  }
  const link = event.target.closest('a[href^="#map-"]');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const focusView = link.closest(".map-frame, .related, .summary");
  navigate(link.hash);
  if (focusView) guide.querySelector(".sheet:not([hidden]) .view-links [aria-current]").focus({preventScroll: true});
});

guide.addEventListener("click", async event => {
  const button = event.target.closest(".copy-link");
  if (!button) return;
  const view = button.closest(".viewer").querySelector(".view-links [aria-current]");
  const url = view.href;
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = "Copied";
    statusLine.textContent = "Map link copied.";
    setTimeout(() => { button.textContent = "Copy link"; }, 1800);
  } catch {
    window.prompt("Copy this map link", url);
  }
});

chooser.addEventListener("change", () => navigate(chooser.value));
window.addEventListener("hashchange", () => render(location.hash));
render(location.hash);
chooser.hidden = false;
