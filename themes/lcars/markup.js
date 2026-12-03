// Small markup pieces shared by the LCARS renderers (renderers.js) and the
// crew registration view (registration.js).
import { escapeHtml } from "../../core/html.js";
import { bandColors, easterEgg } from "./logic.js";

const EGG_TAGS = { borg: "ASSIMILATED", klingon: "QAPLA'" };

// One-line text (ellipsis when too long); also the box a glitch overlays.
export const text = (value, cls = "") =>
  `<span class="lcars-text${cls}">${escapeHtml(value)}</span>`;

// Deck colour band: one stripe per colour, WUBRG; grey if none.
export const band = (player) =>
  `<span class="lcars-band">${bandColors(player.colors || [])
    .map((c) => `<i class="${c}"></i>`)
    .join("")}</span>`;

// Theme hooks on a player's row / cell / step: data-lcars-player="<id>",
// plus data-lcars-egg="borg|klingon" for the easter eggs (easter-eggs.js).
export function playerAttrs(player) {
  if (!player) return "";
  const egg = easterEgg(player);
  return ` data-lcars-player="${escapeHtml(player.id)}"${egg ? ` data-lcars-egg="${egg}"` : ""}`;
}

// "ASSIMILATED" / "QAPLA'" after a marked player's name ("" otherwise).
export function eggTag(player) {
  const egg = player && easterEgg(player);
  return egg ? `<span class="lcars-tag lcars-egg-tag">${EGG_TAGS[egg]}</span>` : "";
}
