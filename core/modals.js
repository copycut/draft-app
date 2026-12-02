// Core-owned modals, appended to <body> on first use with the shared modal
// classes so themes style them with CSS. Their buttons are core actions:
// app.js registers `modalActions` into the click dispatcher.

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 12;

const modals = {}; // kind -> element
const resolvers = {}; // kind -> resolve function of the open modal's promise

function createModal(kind, innerHtml) {
  const modal = document.createElement("div");
  modal.className = "modal hidden";
  modal.dataset.modal = kind;
  modal.innerHTML = `<div class="modal-box">${innerHtml}</div>`;
  document.body.append(modal);
  modals[kind] = modal;
  return modal;
}

function open(kind) {
  settle(kind, null); // a still-open previous request counts as cancelled
  modals[kind].classList.remove("hidden");
  return new Promise((resolve) => {
    resolvers[kind] = resolve;
  });
}

function settle(kind, value) {
  modals[kind]?.classList.add("hidden");
  const resolve = resolvers[kind];
  delete resolvers[kind];
  resolve?.(value);
}

export function confirmModal(text) {
  const modal =
    modals.confirm ||
    createModal(
      "confirm",
      `<p>Are you sure?</p>
      <div class="modal-actions">
        <button type="button" class="btn" data-action="modal-cancel">Cancel</button>
        <button type="button" class="btn btn-danger" data-action="modal-confirm">Confirm</button>
      </div>`,
    );
  modal.querySelector("p").textContent = text;
  return open("confirm").then(Boolean);
}

function parseCount(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_PLAYERS && n <= MAX_PLAYERS
    ? n
    : null;
}

function countModal() {
  if (modals["custom-count"]) return modals["custom-count"];
  const modal = createModal(
    "custom-count",
    `<label>How many players?
        <input type="number" min="${MIN_PLAYERS}" max="${MAX_PLAYERS}" step="1" inputmode="numeric" />
      </label>
      <div class="modal-actions">
        <button type="button" class="btn" data-action="modal-cancel">Cancel</button>
        <button type="button" class="btn btn-accent" data-action="custom-count-confirm" disabled>Confirm</button>
      </div>`,
  );
  // Confirm stays disabled until the input holds a valid count.
  document.addEventListener("input", (e) => {
    if (!modal.contains(e.target)) return;
    modal.querySelector('[data-action="custom-count-confirm"]').disabled =
      parseCount(e.target.value) === null;
  });
  return modal;
}

// Resolves with a player count (2-12), or null when cancelled.
export function askPlayerCount() {
  const modal = countModal();
  const input = modal.querySelector("input");
  input.value = "";
  modal.querySelector('[data-action="custom-count-confirm"]').disabled = true;
  const answer = open("custom-count");
  input.focus();
  return answer;
}

export const modalActions = {
  "modal-confirm"() {
    settle("confirm", true);
  },
  "modal-cancel"(el) {
    const kind = el.closest("[data-modal]")?.dataset.modal;
    if (kind) settle(kind, null);
  },
  "custom-count-confirm"() {
    const count = parseCount(modals["custom-count"].querySelector("input").value);
    if (count !== null) settle("custom-count", count);
  },
};
