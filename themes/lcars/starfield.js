// LCARS starfield background.
// Classic "warp speed" effect: each star has a direction from screen
// center and a depth that shrinks over time, so it appears to grow and
// streak outward toward the viewer, then resets far away.
export function createStarfield(canvas) {
  const ctx = canvas.getContext("2d");
  const STAR_COUNT = 500;
  const SPEED = 0.0035;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let stars = [];
  let width = 0;
  let height = 0;
  let cx = 0;
  let cy = 0;
  let rafId = null;

  function randomStar() {
    return {
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random() * 0.6 + 0.4,
    };
  }

  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cx = width / 2;
    cy = height / 2;
  }

  function drawStaticFrame() {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width, height) * 0.5;
    for (const star of stars) {
      const px = cx + (star.x / star.z) * scale;
      const py = cy + (star.y / star.z) * scale;
      ctx.fillStyle = "rgba(230, 235, 255, 0.5)";
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFrame() {
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, 0, width, height);

    const scale = Math.min(width, height) * 0.5;

    for (const star of stars) {
      const prevZ = star.z;
      star.z -= SPEED;
      if (star.z <= 0.02) {
        star.x = Math.random() * 2 - 1;
        star.y = Math.random() * 2 - 1;
        star.z = 1;
        continue;
      }
      const px = cx + (star.x / prevZ) * scale;
      const py = cy + (star.y / prevZ) * scale;
      const qx = cx + (star.x / star.z) * scale;
      const qy = cy + (star.y / star.z) * scale;
      const size = Math.max(0.4, (1 - star.z) * 2.6);
      const alpha = Math.min(1, (1 - star.z) * 1.4 + 0.15);

      ctx.strokeStyle = `rgba(230, 235, 255, ${alpha})`;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(qx, qy);
      ctx.stroke();
    }
  }

  function loop() {
    drawFrame();
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (!stars.length) stars = Array.from({ length: STAR_COUNT }, randomStar);
    if (reducedMotion) {
      drawStaticFrame();
      return;
    }
    if (rafId || document.hidden) return;
    loop();
  }

  function stop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    ctx.clearRect(0, 0, width, height);
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else {
      start();
    }
  });

  return { start, stop };
}
