// Registers the service worker and shows an update bar when a new version is
// waiting. The page never reloads by itself: only the user's tap does.

let waiting = null; // the new worker waiting to take over, once offered

// The update bar's "Reload" (action "apply-update").
export function applyUpdate() {
  if (waiting) waiting.postMessage({ type: "SKIP_WAITING" });
}

// The bar's Reload is handled here, not by the app's action dispatcher, so it
// works on any page, even one whose app failed to start.
let reloadListening = false;
function listenForReload() {
  if (reloadListening) return;
  reloadListening = true;
  document.addEventListener("click", (event) => {
    if (event.target.closest?.('[data-action="apply-update"]')) applyUpdate();
  });
}

export function shouldRegister(hostname, forced) {
  if (forced) return true;
  return hostname !== "localhost" && hostname !== "127.0.0.1";
}

function showUpdateBar() {
  if (document.querySelector(".update-bar")) return;
  listenForReload();
  const bar = document.createElement("div");
  bar.className = "update-bar";
  bar.setAttribute("role", "status");
  bar.append("Update available ");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn";
  btn.dataset.action = "apply-update";
  btn.textContent = "Reload";
  bar.append(btn);
  document.body.append(bar);
}

export async function initServiceWorker({
  forced = globalThis.__DRAFT_APP_FORCE_SW__ === true,
} = {}) {
  if (!("serviceWorker" in navigator)) return;
  if (!shouldRegister(location.hostname, forced)) return;

  // First-ever install: clients.claim() fires controllerchange, but there is
  // no old version to replace, so no reload.
  let controlled = !!navigator.serviceWorker.controller;
  let reloading = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!controlled) {
      controlled = true; // first claim of this tab: nothing to replace
      return;
    }
    if (reloading) return;
    reloading = true;
    location.reload();
  });

  const offer = (worker) => {
    waiting = worker;
    showUpdateBar();
  };

  try {
    const reg = await navigator.serviceWorker.register("sw.js");
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          offer(installing);
        }
      });
    });
  } catch (err) {
    console.warn("Service worker registration failed", err);
  }
}
