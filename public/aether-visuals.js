(() => {
  "use strict";

  const body = document.body;
  const motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (motionPreference?.matches || !document.body) return;

  const canvas = document.createElement("canvas");
  canvas.id = "aether-field";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const ctx = canvas.getContext("2d", {alpha: true});
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let points = [];
  const mouse = {x: -9999, y: -9999};
  const colors = [
    [196, 181, 253],
    [103, 232, 249],
    [240, 171, 252],
    [165, 243, 252]
  ];

  const available = () => !document.hidden && !body.classList.contains("workspace-active");
  const reduced = () => Boolean(motionPreference?.matches || window.AetherPerformance?.isReduced());
  const count = () => {
    const constrained = Boolean(window.AetherPerformance?.isConstrained());
    return constrained
      ? Math.min(24, Math.max(12, Math.round(width * height / 70000)))
      : Math.min(48, Math.max(20, Math.round(width * height / 36000)));
  };
  const rgba = (color, alpha) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;

  function resize() {
    if (!available()) return;
    dpr = Math.min(window.devicePixelRatio || 1, window.AetherPerformance?.pixelRatioCap(1.5) || 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    points = Array.from({length: count()}, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.1,
      vy: (Math.random() - 0.5) * 0.1,
      r: 0.45 + Math.random() * 1.35,
      phase: Math.random() * Math.PI * 2,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));
  }

  function drawAurora(time) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let index = 0; index < 3; index += 1) {
      const drift = Math.sin(time * 0.00012 + index * 1.7) * height * 0.08;
      const y = height * (0.22 + index * 0.25) + drift;
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, rgba(colors[index], 0));
      gradient.addColorStop(0.28, rgba(colors[index], 0.075));
      gradient.addColorStop(0.55, rgba(colors[(index + 1) % colors.length], 0.12));
      gradient.addColorStop(0.82, rgba(colors[(index + 2) % colors.length], 0.055));
      gradient.addColorStop(1, rgba(colors[index], 0));
      ctx.beginPath();
      ctx.moveTo(-40, y);
      ctx.bezierCurveTo(
        width * 0.24, y - height * 0.16,
        width * 0.62, y + height * 0.18,
        width + 40, y - height * 0.04
      );
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 34 + index * 18;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(now) {
    raf = 0;
    if (!available()) {
      stop();
      return;
    }
    if (!reduced() && now - last < (window.AetherPerformance?.frameInterval() || 32)) {
      raf = requestAnimationFrame(draw);
      return;
    }
    last = now;
    ctx.clearRect(0, 0, width, height);
    drawAurora(now);

    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      point.x += point.vx;
      point.y += point.vy;
      point.phase += 0.005;
      if (point.x < -8) point.x = width + 8;
      if (point.x > width + 8) point.x = -8;
      if (point.y < -8) point.y = height + 8;
      if (point.y > height + 8) point.y = -8;

      const dx = mouse.x - point.x;
      const dy = mouse.y - point.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0 && distance < 150) {
        point.x -= dx / distance * 0.018;
        point.y -= dy / distance * 0.018;
      }
      const alpha = 0.14 + 0.13 * (0.5 + 0.5 * Math.sin(point.phase));
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(point.color, alpha);
      ctx.fill();

      for (let other = index + 1; other < points.length; other += 1) {
        const next = points[other];
        const distanceBetween = Math.hypot(point.x - next.x, point.y - next.y);
        if (distanceBetween < 112) {
          ctx.beginPath();
          ctx.moveTo(point.x, point.y);
          ctx.lineTo(next.x, next.y);
          ctx.strokeStyle = rgba(colors[1], (1 - distanceBetween / 112) * 0.075);
          ctx.lineWidth = 0.65;
          ctx.stroke();
        }
      }
    }

    if (mouse.x > -1000) {
      const glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 190);
      glow.addColorStop(0, "rgba(167,139,250,.065)");
      glow.addColorStop(0.45, "rgba(103,232,249,.025)");
      glow.addColorStop(1, "rgba(103,232,249,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(mouse.x - 190, mouse.y - 190, 380, 380);
    }
    if (available() && !reduced()) raf = requestAnimationFrame(draw);
  }

  function start() {
    if (!raf && available() && !reduced()) raf = requestAnimationFrame(draw);
    else if (available() && reduced()) draw(performance.now());
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  resize();
  start();
  window.addEventListener("resize", resize, {passive: true});
  window.addEventListener("pointermove", event => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  }, {passive: true});
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  window.addEventListener("pagehide", stop, {once: true});
  window.addEventListener("pageshow", start);
  motionPreference?.addEventListener?.("change", event => event.matches ? stop() : start());
  new MutationObserver(() => {
    if (!available()) stop();
    else start();
  }).observe(body, {attributes: true, attributeFilter: ["class"]});
  window.AetherPerformance?.onChange(() => {
    stop();
    if (available()) start();
  });
  window.aetherField = {start, stop, canvas};
})();
