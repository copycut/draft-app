// Default theme: a bell when a timer runs out.
const BELL = new URL("./sounds/bell.mp3", import.meta.url).href;

export default {
  name: "default",
  sounds: [BELL],
  init({ events, sounds }) {
    events.on("timer:expired", () => sounds.play(BELL));
  },
};
