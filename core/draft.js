export const PICK_SECONDS = [
  60, 50, 50, 40, 40, 40, 40, 35, 35, 30, 25, 20, 15, 10, 10,
]; // index = (15 - cardsRemainingBeforePick)
export const REVIEW_SECONDS = { 1: 30, 2: 45, 3: 60 };
export const PASS_DIRECTION = {
  1: "Pass to your left ←",
  2: "Pass to your right →",
  3: "Pass to your left ←",
};

export function cardsPerPick(mode) {
  return mode <= 6 ? 2 : 1;
}

export function picksPerPack(mode) {
  return Math.floor(14 / cardsPerPick(mode));
}

export function currentPhaseDuration(draft, mode) {
  const { pack, pick, phase } = draft;
  if (phase === "review") return REVIEW_SECONDS[pack];

  const cardsRemaining = 15 - cardsPerPick(mode) * (pick - 1);
  return PICK_SECONDS[15 - cardsRemaining];
}
