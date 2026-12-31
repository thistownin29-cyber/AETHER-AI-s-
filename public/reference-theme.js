(() => {
  "use strict";

  const canvas = document.querySelector("#landing-orbit-canvas");
  if (canvas) {
    const authView = document.querySelector("#auth-view");
    const context = canvas.getContext("2d", {alpha: true});
    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let last = 0;
    let points = [];
    let seed = 41;

    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const reduced = () => Boolean(motionQuery?.matches || document.documentElement.classList.contains("reduce-motion") || window.AetherPerformance?.isReduced());
    const available = () => !document.hidden && !authView?.classList.contains("hidden");
    const color = (alpha, cyan = false) => cyan ? `rgba(139,216,192,${alpha})` : `rgba(181,244,207,${alpha})`;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || !context) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, window.AetherPerformance?.pixelRatioCap(1.5) || 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const baseCount = Math.min(2200, Math.max(900, Math.round(width * height / 240)));
      const count = window.AetherPerformance?.isConstrained() ? Math.max(300, Math.round(baseCount * 0.45)) : baseCount;
      seed = 41;
      points = Array.from({length: count}, (_, index) => {
        const phi = Math.acos(1 - 2 * (index + 0.5) / count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * index;
        return {
          x: Math.cos(theta) * Math.sin(phi),
          y: Math.sin(theta) * Math.sin(phi),
          z: Math.cos(phi),
          size: 0.45 + random() * 1.25,
          cyan: random() > 0.72,
          phase: random() * Math.PI * 2
        };
      });
      draw(performance.now());
    }

    function draw(now) {
      frame = 0;
      if (!context || !width || !height || !available()) return;
      if (!reduced() && now - last < (window.AetherPerformance?.frameInterval() || 40)) {
        frame = requestAnimationFrame(draw);
        return;
      }
      last = now;
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.34;
      const time = reduced() ? 0 : now * 0.000075;
      context.clearRect(0, 0, width, height);

      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.55);
      glow.addColorStop(0, "rgba(78,190,125,.16)");
      glow.addColorStop(0.42, "rgba(55,139,91,.065)");
      glow.addColorStop(1, "rgba(3,8,5,0)");
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      context.save();
      context.translate(cx, cy);
      context.rotate(-0.28);
      context.strokeStyle = "rgba(181,244,207,.22)";
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(0, 0, radius * 1.34, radius * 0.36, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = "rgba(139,216,192,.14)";
      context.beginPath();
      context.ellipse(0, 0, radius * 1.08, radius * 0.5, Math.PI / 2.8, 0, Math.PI * 2);
      context.stroke();
      context.restore();

      const cosY = Math.cos(time);
      const sinY = Math.sin(time);
      const cosX = Math.cos(-0.18);
      const sinX = Math.sin(-0.18);
      context.save();
      context.globalCompositeOperation = "lighter";
      for (const point of points) {
        const x1 = point.x * cosY - point.z * sinY;
        const z1 = point.x * sinY + point.z * cosY;
        const y1 = point.y * cosX - z1 * sinX;
        const z2 = point.y * sinX + z1 * cosX;
        const perspective = 2.8 / (2.8 - z2 * 0.62);
        const x = cx + x1 * radius * perspective;
        const y = cy + y1 * radius * perspective;
        const alpha = 0.2 + 0.72 * (z2 + 1) / 2;
        context.beginPath();
        context.arc(x, y, point.size * perspective, 0, Math.PI * 2);
        context.fillStyle = color(alpha, point.cyan);
        context.fill();
      }
      context.restore();

      if (!reduced() && available()) frame = requestAnimationFrame(draw);
    }

    function start() {
      if (!available()) return;
      if (!frame && !reduced()) frame = requestAnimationFrame(draw);
      else if (reduced()) draw(performance.now());
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }

    resize();
    start();
    window.addEventListener("resize", resize, {passive: true});
    document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
    window.addEventListener("pagehide", stop, {once: true});
    window.addEventListener("pageshow", () => { resize(); start(); });
    motionQuery?.addEventListener?.("change", () => { stop(); start(); });
    if (authView) new MutationObserver(() => {
      if (!available()) stop();
      else start();
    }).observe(authView, {attributes: true, attributeFilter: ["class"]});
    new MutationObserver(() => {
      if (document.documentElement.classList.contains("reduce-motion")) { stop(); draw(performance.now()); }
      else start();
    }).observe(document.documentElement, {attributes: true, attributeFilter: ["class"]});
  }

  // Keep the console readouts tied to the actual UI rather than static decoration.
  const messages = document.querySelector("#chat-messages");
  const updateReadouts = () => {
    const messageCount = document.querySelector("#command-message-count");
    const fileCount = document.querySelector("#command-file-count");
    const conversationCount = document.querySelector("#command-conversation-count");
    if (messageCount) messageCount.textContent = String(messages?.querySelectorAll(".chat-message").length || 0).padStart(2, "0");
    if (fileCount) fileCount.textContent = String(document.querySelector("#metric-files")?.textContent?.trim() || "0").padStart(2, "0");
    if (conversationCount) conversationCount.textContent = String(document.querySelectorAll("#conversation-list .conversation-row").length || 0).padStart(2, "0");
  };
  if (messages) new MutationObserver(updateReadouts).observe(messages, {childList: true, subtree: true});
  const conversations = document.querySelector("#conversation-list");
  if (conversations) new MutationObserver(updateReadouts).observe(conversations, {childList: true, subtree: true});
  window.addEventListener("aether:workspace-ready", updateReadouts);
  window.addEventListener("aether:chat-succeeded", updateReadouts);
  updateReadouts();
})();
