(() => {
  "use strict";

  const body = document.body;
  const main = document.querySelector(".workspace-main");
  const workspace = document.querySelector("#workspace-view");
  if (!main || !workspace || document.querySelector(".tactical-stage")) return;

  body.classList.add("tactical-deck");

  // The canvas and wordmark stay behind the product UI. Interactive HUD controls
  // live in their own layer so they cannot be hidden by a workspace panel.
  const stage = document.createElement("div");
  stage.className = "tactical-stage";
  stage.setAttribute("aria-hidden", "true");
  stage.innerHTML = `
    <div class="tactical-word" id="tactical-word">AETHER</div>
    <canvas id="tactical-orb"></canvas>`;
  main.prepend(stage);

  const overlay = document.createElement("div");
  overlay.className = "tactical-overlay";
  overlay.setAttribute("role", "group");
  overlay.setAttribute("aria-label", "Tactical command shortcuts");
  overlay.innerHTML = `
    <div class="hud-box tactical-card" aria-hidden="true">
      <div class="card-header"><span class="status-dot">WORKSPACE // ACTIVE</span><span>LOCAL</span></div>
      <div class="spec-row"><span>MESSAGES</span><strong id="tactical-messages">00</strong></div>
      <div class="spec-row"><span>LOCAL FILES</span><strong id="tactical-files">00</strong></div>
      <div class="spec-row"><span>PROVIDER</span><strong id="tactical-provider">AUTO</strong></div>
      <div class="spec-row"><span>MOTION</span><strong id="tactical-motion">ACTIVE</strong></div>
    </div>
    <button class="hud-box orbit-node node-1" type="button" data-tactical-target="chat-section" data-tactical-prompt="Route this task through Unified Intelligence" aria-label="Open Unified Intelligence chat" title="Unified routing"><span class="node-glyph" aria-hidden="true">✦</span></button>
    <button class="hud-box orbit-node node-2" type="button" data-tactical-target="library-section" aria-label="Open local library" title="Local library"><span class="node-glyph" aria-hidden="true">▤</span></button>
    <button class="hud-box orbit-node node-3" type="button" data-tactical-target="jarvis-section" aria-label="Open JARVIS mode" title="JARVIS mode"><span class="node-glyph" aria-hidden="true">◉</span></button>
    <button class="hud-box orbit-node node-4" type="button" data-tactical-target="trading-section" aria-label="Open markets and paper trading" title="Markets and paper trading"><span class="node-glyph" aria-hidden="true">◈</span></button>`;
  main.append(overlay);

  const dock = document.createElement("nav");
  dock.className = "tactical-dock";
  dock.setAttribute("aria-label", "Tactical subsystems");
  dock.innerHTML = `
    <button class="tactical-unit active" type="button" data-tactical-target="chat-section"><span class="dot" aria-hidden="true"></span><span data-short="CORE">CORE // CHAT</span><b aria-hidden="true">↗</b></button>
    <button class="tactical-unit" type="button" data-tactical-target="trading-section"><span class="dot" aria-hidden="true"></span><span data-short="MARKETS">MARKETS // AI</span><b aria-hidden="true">↗</b></button>
    <button class="tactical-unit" type="button" data-tactical-target="connections-section"><span class="dot" aria-hidden="true"></span><span data-short="PROVIDERS">PROVIDERS // AI</span><b aria-hidden="true">↗</b></button>
    <button class="tactical-unit" type="button" data-tactical-target="trends-section"><span class="dot" aria-hidden="true"></span><span data-short="TRENDS">TRENDS // 09</span><b aria-hidden="true">↗</b></button>`;
  main.append(dock);

  const headTitle = document.querySelector(".workspace-head-left");
  if (headTitle && !headTitle.querySelector(".tactical-header-status")) {
    const badge = document.createElement("span");
    badge.className = "tactical-header-status";
    badge.innerHTML = '<i aria-hidden="true"></i><span>TACTICAL DECK</span>';
    headTitle.append(badge);
  }

  const word = stage.querySelector("#tactical-word");
  const canvas = stage.querySelector("#tactical-orb");
  const ctx = canvas.getContext("2d", {alpha: true});
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const colors = ["62,242,178", "103,232,249", "196,181,253", "240,171,252"];
  const mouse = {x: 0, y: 0};
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let last = 0;
  let active = false;
  let points = [];

  const reduced = () => Boolean(motionQuery?.matches || document.documentElement.classList.contains("reduce-motion") || window.AetherPerformance?.isReduced());
  const rgba = (color, alpha) => `rgba(${color},${alpha})`;
  const byId = id => document.getElementById(id);

  function resize() {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, window.AetherPerformance?.pixelRatioCap(1.5) || 1.5);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    const constrained = Boolean(window.AetherPerformance?.isConstrained());
    const count = constrained
      ? Math.min(360, Math.max(160, Math.round(width * height / 4200)))
      : Math.min(1050, Math.max(360, Math.round(width * height / 1900)));
    points = Array.from({length: count}, (_, index) => {
      const phi = Math.acos(1 - 2 * (index + 0.5) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * index;
      const wave = Math.sin(index * 0.17) * Math.cos(index * 0.11);
      return {
        x: Math.cos(theta) * Math.sin(phi),
        y: Math.sin(theta) * Math.sin(phi),
        z: Math.cos(phi),
        size: 0.65 + (index % 5) * 0.18,
        color: colors[Math.max(0, Math.min(colors.length - 1, Math.floor((wave + 1) * 1.5)))]
      };
    });
    return true;
  }

  function draw(now) {
    raf = 0;
    if (!active || document.hidden || !ctx || !width || !height) return;
    if (!reduced() && now - last < (window.AetherPerformance?.frameInterval() || 40)) {
      raf = requestAnimationFrame(draw);
      return;
    }
    last = now;
    ctx.clearRect(0, 0, width, height);
    const cx = width * 0.56;
    const cy = height * 0.46;
    const radius = Math.min(width * 0.29, height * 0.34, 250);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.2);
    glow.addColorStop(0, "rgba(62,242,178,.08)");
    glow.addColorStop(0.45, "rgba(103,232,249,.025)");
    glow.addColorStop(1, "rgba(5,6,7,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - radius * 1.3, cy - radius * 1.3, radius * 2.6, radius * 2.6);

    ctx.translate(cx, cy);
    ctx.rotate(-0.24);
    ctx.strokeStyle = "rgba(62,242,178,.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.28, radius * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(196,181,253,.16)";
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.08, radius * 0.52, Math.PI / 2.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const time = reduced() ? 0 : now * 0.00012;
    const rotationY = time + mouse.x * 0.28;
    const rotationX = mouse.y * 0.18;
    const cosY = Math.cos(rotationY);
    const sinY = Math.sin(rotationY);
    const cosX = Math.cos(rotationX);
    const sinX = Math.sin(rotationX);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const point of points) {
      const x1 = point.x * cosY - point.z * sinY;
      const z1 = point.x * sinY + point.z * cosY;
      const y1 = point.y * cosX - z1 * sinX;
      const z2 = point.y * sinX + z1 * cosX;
      const perspective = 2.7 / (2.7 - z2 * 0.65);
      const x = cx + x1 * radius * perspective;
      const y = cy + y1 * radius * perspective;
      const alpha = 0.18 + 0.68 * (z2 + 1) / 2;
      ctx.beginPath();
      ctx.arc(x, y, point.size * perspective, 0, Math.PI * 2);
      ctx.fillStyle = rgba(point.color, alpha);
      ctx.fill();
    }
    ctx.restore();
    if (!reduced()) raf = requestAnimationFrame(draw);
  }

  function start() {
    if (active || document.hidden || getComputedStyle(stage).display === "none") return;
    active = true;
    if (!resize()) {
      active = false;
      return;
    }
    draw(performance.now());
  }
  function stop() {
    active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function restart() {
    stop();
    start();
    updateReadout();
  }

  function syncWord() {
    const visible = [...document.querySelectorAll(".section-view")].find(section => !section.classList.contains("hidden"));
    const id = visible?.id || "chat-section";
    const labels = {
      "dashboard-section": "BRIEF",
      "chat-section": "AETHER",
      "coding-section": "NEURAL",
      "jarvis-section": "JARVIS",
      "trading-section": "MARKETS",
      "sports-section": "MARKETS"
    };
    word.textContent = labels[id] || "WORKSPACE";
    const tacticalChat = body.classList.contains("workspace-active") && !workspace.classList.contains("hidden") && id === "chat-section";
    body.classList.toggle("tactical-chat", tacticalChat);
    dock.querySelectorAll(".tactical-unit").forEach(button => {
      const current = button.dataset.tacticalTarget === id;
      button.classList.toggle("active", current);
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  function syncField() {
    const field = window.aetherField;
    if (!field) return;
    const tactical = body.classList.contains("workspace-active") && !workspace.classList.contains("hidden");
    if (tactical) {
      field.stop();
      field.canvas.style.display = "none";
    } else {
      field.canvas.style.display = "";
      field.start();
    }
  }

  function syncCanvas() {
    const section = [...document.querySelectorAll(".section-view")].find(item => !item.classList.contains("hidden"))?.id;
    const visible = body.classList.contains("workspace-active") && !workspace.classList.contains("hidden") && ["chat-section", "dashboard-section"].includes(section) && getComputedStyle(stage).display !== "none";
    if (visible) start();
    else stop();
  }

  function updateReadout() {
    const count = document.querySelectorAll("#chat-messages .chat-message").length;
    const files = document.querySelector("#metric-files")?.textContent?.trim() || "0";
    const provider = document.querySelector("#provider-select");
    const messageReadout = byId("tactical-messages");
    const fileReadout = byId("tactical-files");
    const providerReadout = byId("tactical-provider");
    const motionReadout = byId("tactical-motion");
    if (messageReadout) messageReadout.textContent = String(count).padStart(2, "0");
    if (fileReadout) fileReadout.textContent = String(files).padStart(2, "0");
    if (providerReadout) providerReadout.textContent = provider?.value === "auto" ? "AUTO" : "MANUAL";
    if (motionReadout) motionReadout.textContent = reduced() ? "REDUCED" : "ACTIVE";
  }

  function syncAll() {
    syncWord();
    syncField();
    syncCanvas();
    updateReadout();
  }

  function go(button) {
    const target = button.dataset.tacticalTarget;
    if (!target) return;
    const navigation = document.querySelector(`#chat-sidebar [data-section="${target}"]`) || document.querySelector(`[data-section="${target}"]`);
    navigation?.click();
    const prompt = button.dataset.tacticalPrompt;
    if (prompt) {
      const input = document.querySelector("#chat-input");
      if (input) {
        // A shortcut must never overwrite a draft the user is already writing.
        if (!input.value) {
          input.value = prompt;
          input.dispatchEvent(new Event("input", {bubbles: true}));
        }
        input.focus({preventScroll: true});
      }
    }
  }
  overlay.addEventListener("click", event => {
    const button = event.target.closest("[data-tactical-target]");
    if (button) go(button);
  });
  dock.addEventListener("click", event => {
    const button = event.target.closest("[data-tactical-target]");
    if (button) go(button);
  });

  const observer = new MutationObserver(syncAll);
  observer.observe(body, {attributes: true, attributeFilter: ["class"]});
  observer.observe(workspace, {attributes: true, attributeFilter: ["class"]});
  document.querySelectorAll(".section-view").forEach(section => observer.observe(section, {attributes: true, attributeFilter: ["class"]}));
  const messagesRoot = document.querySelector("#chat-messages");
  if (messagesRoot) new MutationObserver(updateReadout).observe(messagesRoot, {childList: true, subtree: true});
  const filesMetric = document.querySelector("#metric-files");
  if (filesMetric) new MutationObserver(updateReadout).observe(filesMetric, {childList: true, characterData: true, subtree: true});
  const handleMotionChange = () => {
    restart();
    syncField();
  };
  new MutationObserver(handleMotionChange).observe(document.documentElement, {attributes: true, attributeFilter: ["class"]});
  document.querySelector("#provider-select")?.addEventListener("change", updateReadout);
  motionQuery?.addEventListener?.("change", handleMotionChange);
  window.addEventListener("resize", () => {
    syncAll();
    if (active) restart();
  }, {passive: true});
  window.addEventListener("pointermove", event => {
    mouse.x = event.clientX / Math.max(1, window.innerWidth) - 0.5;
    mouse.y = event.clientY / Math.max(1, window.innerHeight) - 0.5;
  }, {passive: true});
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : syncAll());
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", syncAll);
  window.addEventListener("load", syncAll, {once: true});
  window.addEventListener("aether:workspace-ready", syncAll);
  window.addEventListener("aether:workspace-hidden", syncAll);

  syncAll();
})();
