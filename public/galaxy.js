(() => {
  "use strict";

  const body = document.body;
  const workspace = document.querySelector("#workspace-view");
  const dashboard = document.querySelector("#dashboard-section");
  const header = document.querySelector(".workspace-head");
  if (!workspace || !dashboard || !header || document.querySelector(".galaxy-view")) return;

  const originalChildren = [...dashboard.children];
  originalChildren.forEach(child => child.classList.add("galaxy-original-item"));
  dashboard.classList.add("galaxy-dashboard");

  const view = document.createElement("div");
  view.className = "galaxy-view";
  view.setAttribute("aria-label", "Neural Galaxy workspace");
  view.innerHTML = `
    <aside class="galaxy-controls" aria-label="Galaxy engines and physics controls">
      <div class="galaxy-hud-panel">
        <div class="galaxy-panel-head"><span>ACTIVE ENGINES</span><span>USER CONTROL</span></div>
        <button class="galaxy-engine active" type="button" data-galaxy-target="connections-section">
          <span><span class="galaxy-engine-name">CORE-01 // NATIVE</span><span class="galaxy-engine-sub" id="galaxy-core-state">AUTO · AETHER FIRST</span></span><span class="galaxy-engine-dot" aria-hidden="true">●</span>
        </button>
        <button class="galaxy-engine" type="button" data-galaxy-target="chat-section" data-galaxy-prompt="Route this task through Unified Intelligence">
          <span><span class="galaxy-engine-name">UNIFIED // ROUTER</span><span class="galaxy-engine-sub" id="galaxy-router-state">AUTO · TASK ROUTING</span></span><span class="galaxy-engine-dot" aria-hidden="true">●</span>
        </button>
        <button class="galaxy-engine" type="button" data-galaxy-target="jarvis-section">
          <span><span class="galaxy-engine-name">JARVIS // ACOUSTIC</span><span class="galaxy-engine-sub">VOICE &amp; BRIEFING SETTINGS</span></span><span class="galaxy-engine-dot" aria-hidden="true">●</span>
        </button>
      </div>
      <div class="galaxy-hud-panel">
        <div class="galaxy-panel-head"><span>GRAPH PHYSICS</span><span id="galaxy-node-count">0 NODES</span></div>
        <div class="galaxy-slider-group">
          <label class="galaxy-slider-row" for="galaxy-slider-size"><span class="galaxy-slider-label"><span>Node size</span><span id="galaxy-value-size">1.00×</span></span><input id="galaxy-slider-size" type="range" min="0.5" max="1.8" step="0.1" value="1"></label>
          <label class="galaxy-slider-row" for="galaxy-slider-link"><span class="galaxy-slider-label"><span>Link opacity</span><span id="galaxy-value-link">0.24</span></span><input id="galaxy-slider-link" type="range" min="0" max="0.6" step="0.04" value="0.24"></label>
          <label class="galaxy-slider-row" for="galaxy-slider-spread"><span class="galaxy-slider-label"><span>Pull to center</span><span id="galaxy-value-spread">1.00</span></span><input id="galaxy-slider-spread" type="range" min="0.65" max="1.45" step="0.05" value="1"></label>
          <label class="galaxy-slider-row" for="galaxy-slider-speed"><span class="galaxy-slider-label"><span>Rotation speed</span><span id="galaxy-value-speed">1.0×</span></span><input id="galaxy-slider-speed" type="range" min="0" max="3" step="0.2" value="1"></label>
          <button class="galaxy-reform" type="button" data-galaxy-action="reform">RE-FORM NEURAL CLOUD ↻</button>
        </div>
      </div>
      <p class="galaxy-control-note">Drag the galaxy to rotate it. Provider selection and external AI permissions remain in their existing workspaces.</p>
    </aside>

    <div class="galaxy-stage" role="region" aria-label="Interactive galaxy stage">
      <canvas id="galaxy-canvas" tabindex="0" aria-label="Interactive local workspace galaxy. Drag or use arrow keys to rotate."></canvas>
      <div class="galaxy-reticle" aria-hidden="true"><span class="galaxy-reticle-center">+</span><span class="galaxy-reticle-readout">CLUSTER // WORKSPACE<br>STATUS: LOCAL RENDER</span></div>
      <div class="galaxy-hero">
        <p class="galaxy-hero-kicker">● NEURAL KNOWLEDGE VAULT + TACTICAL AI COMMAND</p>
        <h1 class="galaxy-hero-title">EXPLORE.<br>CONNECT.<br>EXECUTE.</h1>
        <p class="galaxy-hero-desc">Explore a local visualization of your workspace, route through AETHER, or open your coding, knowledge, and market tools.</p>
        <div class="galaxy-hero-buttons">
          <button class="galaxy-button galaxy-button-primary" type="button" data-galaxy-target="chat-section" data-galaxy-prompt="Initialize a full AETHER briefing across my mounted tools">LAUNCH COMMAND ➔</button>
          <button class="galaxy-button galaxy-button-glass" type="button" data-galaxy-target="intelligence-section">OPEN MODEL HUB ↗</button>
        </div>
      </div>
      <div class="galaxy-bottom-dock">
        <div class="galaxy-bento-row">
          <button class="galaxy-tile" type="button" data-galaxy-target="chat-section" data-galaxy-prompt="Route this task through Unified Intelligence with your explicitly selected provider">
            <span class="galaxy-tile-top"><span>01 // AI ROUTER</span><span class="galaxy-tile-pill">UNIFIED CHAT</span></span>
            <span class="galaxy-tile-title">Unified AI Router</span>
            <span class="galaxy-tile-desc">AETHER-first routing with explicit external-provider selection. Send a real chat request when you are ready.</span>
            <span class="galaxy-tile-foot"><span>USER-CONTROLLED</span><span>↗</span></span>
          </button>
          <button class="galaxy-tile" type="button" data-galaxy-target="intelligence-section">
            <span class="galaxy-tile-top"><span>02 // KNOWLEDGE VAULT</span><span class="galaxy-tile-pill">LOCAL + CLOUD</span></span>
            <span class="galaxy-tile-title">Obsidian Memory Web</span>
            <span class="galaxy-tile-desc">Open your knowledge vault, import Markdown, and inspect the linked note graph.</span>
            <span class="galaxy-tile-foot"><span id="galaxy-vault-foot">VAULT READY</span><span>↗</span></span>
          </button>
          <button class="galaxy-tile" type="button" data-galaxy-target="coding-section">
            <span class="galaxy-tile-top"><span>03 // VOICE &amp; BUILD</span><span class="galaxy-tile-pill">CODING</span></span>
            <span class="galaxy-tile-title">JARVIS &amp; Coding Studio</span>
            <span class="galaxy-tile-desc">Open the real coding sandbox. Configure voice and briefings separately in JARVIS Mode.</span>
            <span class="galaxy-tile-foot"><span>SANDBOX AVAILABLE</span><span>↗</span></span>
          </button>
          <button class="galaxy-tile" type="button" data-galaxy-target="trading-section">
            <span class="galaxy-tile-top"><span>04 // QUANT &amp; '09</span><span class="galaxy-tile-pill">RISK-GATED</span></span>
            <span class="galaxy-tile-title">Markets &amp; Trends Lab ’09</span>
            <span class="galaxy-tile-desc">Open SEC filing analysis, paper-trading risk tools, and the separate culture time-capsule.</span>
            <span class="galaxy-tile-foot"><span>PAPER MODE ONLY</span><span>↗</span></span>
          </button>
        </div>
        <form class="galaxy-prompt-bar" id="galaxy-command-form">
          <span class="galaxy-prompt-mark" aria-hidden="true">&gt;_</span>
          <input id="galaxy-command-input" type="text" maxlength="12000" autocomplete="off" aria-label="Command AETHER" placeholder="Ask AETHER or choose a tool...">
          <button type="submit">USE IN CHAT ↗</button>
        </form>
        <p class="galaxy-prompt-note" id="galaxy-command-status" role="status">Commands move to the real chat composer; no simulated response is generated.</p>
      </div>
    </div>

    <aside class="galaxy-right-rail" aria-label="Workspace telemetry">
      <div class="galaxy-stat-pair">
        <div class="galaxy-stat-box"><div class="galaxy-stat-value" id="galaxy-provider-count">00</div><div class="galaxy-stat-key">ACTIVE PROVIDERS</div></div>
        <div class="galaxy-stat-box"><div class="galaxy-stat-value" id="galaxy-tool-count">16</div><div class="galaxy-stat-key">WORKSPACE VIEWS</div></div>
      </div>
      <div class="galaxy-hud-panel">
        <div class="galaxy-panel-head"><span>WORKSPACE DATA</span><span>ACCOUNT + DEVICE</span></div>
        <div class="galaxy-topology">
          <div><span>● SAVED CHATS</span><strong id="galaxy-chat-count">0</strong></div>
          <div><span>● LOCAL PROJECTS</span><strong id="galaxy-project-count">0</strong></div>
          <div><span>● LOCAL FILES</span><strong id="galaxy-file-count">0</strong></div>
          <div><span>● LOCAL AGENTS</span><strong id="galaxy-agent-count">0</strong></div>
        </div>
      </div>
      <div class="galaxy-hud-panel">
        <div class="galaxy-panel-head"><span>RECENT COMMANDS</span><span>SAVED CHATS</span></div>
        <div class="galaxy-chat-feed" id="galaxy-chat-feed"><p>No saved chats yet.</p></div>
      </div>
      <div class="galaxy-hud-panel">
        <div class="galaxy-panel-head"><span>JARVIS // SETTINGS</span><span id="galaxy-motion-state">ACTIVE</span></div>
        <p class="galaxy-rail-copy">Voice and briefing preferences live in JARVIS Mode. No live voice link is implied here.</p>
        <div class="galaxy-waveform" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <button class="galaxy-reform" type="button" data-galaxy-target="jarvis-section">OPEN JARVIS SETTINGS ↗</button>
      </div>
      <div class="galaxy-hud-panel galaxy-rail-bottom">
        <div class="galaxy-panel-head"><span>OBSIDIAN VAULT</span><span id="galaxy-vault-count">0 NOTES</span></div>
        <p class="galaxy-rail-copy">Your linked Markdown notes live in AETHER Intelligence. This panel does not imply a live vault sync.</p>
        <button class="galaxy-reform" type="button" data-galaxy-target="intelligence-section">OPEN KNOWLEDGE VAULT ↗</button>
        <button class="galaxy-reform" type="button" data-galaxy-action="reset">RESET GALAXY VIEW ⌖</button>
        <button class="galaxy-reform" type="button" data-galaxy-action="briefing">WORKSPACE BRIEFING ↓</button>
      </div>
    </aside>`;
  dashboard.prepend(view);
  const originalBrief = document.createElement("div");
  originalBrief.className = "galaxy-original-heading";
  originalBrief.innerHTML = "<span>WORKSPACE BRIEF</span><span>SAVED METRICS &amp; QUICK ACCESS</span>";
  view.after(originalBrief);

  const pillNav = document.createElement("nav");
  pillNav.className = "galaxy-pill-nav";
  pillNav.setAttribute("aria-label", "Galaxy command views");
  pillNav.innerHTML = `
    <button class="galaxy-pill-tab active" type="button" data-galaxy-target="dashboard-section">Galaxy View</button>
    <button class="galaxy-pill-tab" type="button" data-galaxy-target="chat-section">Obsidian Chat</button>
    <button class="galaxy-pill-tab" type="button" data-galaxy-target="intelligence-section">Unified AI</button>
    <button class="galaxy-pill-tab" type="button" data-galaxy-target="coding-section">Coding Studio</button>
    <button class="galaxy-pill-tab" type="button" data-galaxy-target="trading-section">Markets</button>`;
  header.append(pillNav);

  const canvas = view.querySelector("#galaxy-canvas");
  const ctx = canvas.getContext("2d", {alpha: true});
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const byId = id => document.getElementById(id);
  const state = {
    width: 0, height: 0, dpr: 1, raf: 0, last: 0, active: false,
    points: [], links: [], pointCount: 0, layoutRevision: 0, rotationX: -0.12, rotationY: 0.35,
    spread: 1, speed: 1, size: 1, linkOpacity: 0.24, burst: 0,
    dragging: false, lastX: 0, lastY: 0, seed: 0x41e7e2, layoutSeed: 0x41e7e2
  };
  const reduced = () => Boolean(motionQuery?.matches || document.documentElement.classList.contains("reduce-motion") || window.AetherPerformance?.isReduced());
  const rgba = (color, alpha) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
  const palette = [[62,242,178], [56,189,248], [192,132,252], [244,114,182], [255,255,255]];

  function random() {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    return state.seed / 4294967296;
  }

  // A small k-d tree keeps nearest-neighbor link construction off the
  // quadratic path when the viewport crosses the mobile/desktop node budget.
  function makePointIndex(points) {
    const axes = ["x", "y", "z"];
    function build(indices, depth) {
      if (!indices.length) return null;
      const axis = axes[depth % axes.length];
      indices.sort((a, b) => points[a][axis] - points[b][axis] || a - b);
      const middle = Math.floor(indices.length / 2);
      return {
        index: indices[middle], axis,
        left: build(indices.slice(0, middle), depth + 1),
        right: build(indices.slice(middle + 1), depth + 1)
      };
    }
    return build(points.map((_, index) => index), 0);
  }

  function nearestPoint(root, points, sourceIndex) {
    const source = points[sourceIndex];
    let nearest = -1;
    let nearestDistance = Infinity;
    function visit(node) {
      if (!node) return;
      const point = points[node.index];
      const dx = source.x - point.x;
      const dy = source.y - point.y;
      const dz = source.z - point.z;
      const distance = dx * dx + dy * dy + dz * dz;
      if (node.index !== sourceIndex && distance < nearestDistance) {
        nearestDistance = distance;
        nearest = node.index;
      }
      const delta = source[node.axis] - point[node.axis];
      const near = delta < 0 ? node.left : node.right;
      const far = delta < 0 ? node.right : node.left;
      visit(near);
      if (delta * delta < nearestDistance) visit(far);
    }
    visit(root);
    return nearest;
  }

  function nodeBudget() {
    const mobile = state.width < 600;
    const lowPower = Boolean(window.AetherPerformance?.isConstrained());
    return lowPower ? (mobile ? 140 : 220) : (mobile ? 520 : 900);
  }

  function generateGalaxy() {
    const count = nodeBudget();
    state.seed = state.layoutSeed;
    state.pointCount = count;
    state.layoutRevision += 1;
    canvas.dataset.nodeCount = String(count);
    canvas.dataset.layoutRevision = String(state.layoutRevision);
    canvas.dataset.layoutSeed = state.layoutSeed.toString(16);
    state.points = Array.from({length: count}, (_, index) => {
      const cluster = index % 3;
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      const radius = Math.pow(random(), 0.55) * 1.65;
      const core = radius < 0.55;
      const colorIndex = core && index % 4 === 0 ? 4 : Math.floor(random() * 4);
      return {
        x: radius * Math.sin(phi) * Math.cos(theta) + (cluster - 1) * 0.28,
        y: radius * Math.sin(phi) * Math.sin(theta) + (cluster === 1 ? 0.16 : -0.08),
        z: radius * Math.cos(phi),
        size: 0.45 + random() * 1.25,
        color: palette[colorIndex]
      };
    });
    const constrained = Boolean(window.AetherPerformance?.isConstrained());
    const linkCount = constrained ? Math.min(140, Math.floor(count * 0.22)) : Math.min(280, Math.floor(count * 0.34));
    const links = [];
    const seen = new Set();
    const pointIndex = makePointIndex(state.points);
    for (let attempt = 0; attempt < linkCount * 3 && links.length < linkCount; attempt++) {
      const a = Math.floor(random() * count);
      const nearest = nearestPoint(pointIndex, state.points, a);
      if (nearest < 0) continue;
      const key = a < nearest ? `${a}:${nearest}` : `${nearest}:${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push([a, nearest]);
    }
    state.links = links;
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    state.width = rect.width;
    state.height = rect.height;
    state.dpr = Math.min(window.devicePixelRatio || 1, window.AetherPerformance?.pixelRatioCap(1.5) || 1.5);
    canvas.width = Math.max(1, Math.round(state.width * state.dpr));
    canvas.height = Math.max(1, Math.round(state.height * state.dpr));
    canvas.style.width = `${state.width}px`;
    canvas.style.height = `${state.height}px`;
    ctx?.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    // Preserve the constellation during ordinary resizes and motion changes.
    // Only a node-budget change rebuilds it, using the current layout seed.
    const count = nodeBudget();
    if (!state.points.length || state.pointCount !== count) generateGalaxy();
    return true;
  }

  function project(point, cx, cy, radius, rotation) {
    const scale = state.spread + state.burst;
    const x = point.x * scale;
    const y = point.y * scale;
    const z = point.z * scale;
    const x1 = x * rotation.cosY - z * rotation.sinY;
    const z1 = x * rotation.sinY + z * rotation.cosY;
    const y1 = y * rotation.cosX - z1 * rotation.sinX;
    const z2 = y * rotation.sinX + z1 * rotation.cosX;
    const perspective = 3.8 / Math.max(1.2, 3.8 - z2);
    return {x: cx + x1 * perspective * radius, y: cy + y1 * perspective * radius, z: z2, perspective, color: point.color, size: point.size};
  }

  function draw(now) {
    state.raf = 0;
    if (!state.active || document.hidden || !ctx || !state.width || !state.height) return;
    if (!reduced() && now - state.last < (window.AetherPerformance?.frameInterval() || 40)) {
      state.raf = requestAnimationFrame(draw);
      return;
    }
    state.last = now;
    if (!reduced() && !state.dragging) {
      state.rotationY += 0.0018 * state.speed;
      state.rotationX += 0.0005 * state.speed;
    }
    state.burst *= reduced() ? 0 : 0.92;
    ctx.clearRect(0, 0, state.width, state.height);
    const cx = state.width * (state.width < 600 ? 0.5 : 0.56);
    const cy = state.height * (state.width < 600 ? 0.36 : 0.4);
    const radius = Math.min(state.width * 0.36, state.height * 0.32, 260);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.35);
    glow.addColorStop(0, "rgba(56,189,248,.10)");
    glow.addColorStop(0.42, "rgba(192,132,252,.055)");
    glow.addColorStop(1, "rgba(4,5,7,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - radius * 1.5, cy - radius * 1.5, radius * 3, radius * 3);
    ctx.restore();

    const rotation = {
      cosY: Math.cos(state.rotationY), sinY: Math.sin(state.rotationY),
      cosX: Math.cos(state.rotationX), sinX: Math.sin(state.rotationX)
    };
    const projected = state.points.map(point => project(point, cx, cy, radius, rotation));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 0.65;
    for (const [a, b] of state.links) {
      const start = projected[a];
      const end = projected[b];
      if (!start || !end) continue;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.strokeStyle = `rgba(125,211,252,${state.linkOpacity * (0.45 + 0.55 * (start.z + 1.65) / 3.3)})`;
      ctx.stroke();
    }
    ctx.restore();

    const ordered = [...projected].sort((a, b) => a.z - b.z);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const item of ordered) {
      const alpha = Math.max(0.16, Math.min(0.94, 0.28 + (item.z + 1.65) / 3.3 * 0.66));
      ctx.beginPath();
      ctx.arc(item.x, item.y, Math.max(0.35, item.size * state.size * item.perspective), 0, Math.PI * 2);
      ctx.fillStyle = rgba(item.color, alpha);
      ctx.fill();
    }
    ctx.restore();
    if (!reduced()) state.raf = requestAnimationFrame(draw);
  }

  function requestDraw() {
    if (!state.active) return;
    if (reduced()) {
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
      draw(performance.now());
    }
  }

  function start() {
    const available = body.classList.contains("workspace-active") && !workspace.classList.contains("hidden") && !dashboard.classList.contains("hidden");
    if (state.active || !available || document.hidden || getComputedStyle(view).display === "none" || !ctx) return;
    state.active = true;
    if (!resize()) {
      state.active = false;
      return;
    }
    draw(performance.now());
  }
  function stop() {
    state.active = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }
  function restart() {
    stop();
    start();
    updateReadout();
  }

  function visibleSection() {
    return [...document.querySelectorAll(".section-view")].find(section => !section.classList.contains("hidden"))?.id || "chat-section";
  }

  function syncPills() {
    const id = visibleSection();
    pillNav.querySelectorAll(".galaxy-pill-tab").forEach(button => {
      const active = button.dataset.galaxyTarget === id;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  function metricNumber(selector) {
    const value = Number(document.querySelector(selector)?.textContent?.trim());
    return Number.isFinite(value) ? value : 0;
  }

  function renderChatFeed() {
    const feed = byId("galaxy-chat-feed");
    if (!feed) return;
    const rows = [...document.querySelectorAll("#conversation-list .conversation-row")];
    feed.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.textContent = "No saved chats yet. Start a conversation from the command bar.";
      feed.append(empty);
      return;
    }
    rows.slice(0, 4).forEach((row, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "galaxy-chat-open";
      button.dataset.galaxyChatIndex = String(index);
      const title = row.querySelector(".conversation-open")?.textContent || "Saved conversation";
      const label = document.createElement("span");
      label.textContent = title;
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      button.append(label, arrow);
      feed.append(button);
    });
  }

  function vaultTotal() {
    const email = (byId("account-email")?.textContent || "guest").trim().toLowerCase() || "guest";
    try {
      const notes = JSON.parse(localStorage.getItem(`aether:${email}:knowledge-vault`) || "[]");
      return Array.isArray(notes) ? notes.length : 0;
    } catch {
      return 0;
    }
  }

  function updateReadout() {
    const provider = document.querySelector("#provider-select");
    const providerValue = provider?.value || "auto";
    const workMode = document.querySelector("#work-mode")?.value || "unified";
    const providerCount = metricNumber("#metric-providers");
    const vaultCount = vaultTotal();
    const values = {
      "galaxy-provider-count": String(providerCount).padStart(2, "0"),
      "galaxy-tool-count": String(document.querySelectorAll(".section-view").length),
      "galaxy-node-count": `${state.points.length} NODES`,
      "galaxy-chat-count": String(document.querySelectorAll("#conversation-list .conversation-row").length),
      "galaxy-project-count": String(metricNumber("#metric-projects")),
      "galaxy-file-count": String(metricNumber("#metric-files")),
      "galaxy-agent-count": String(document.querySelectorAll("#agent-list .agent-card").length),
      "galaxy-vault-count": String(vaultCount) + (vaultCount === 1 ? " NOTE" : " NOTES"),
      "galaxy-vault-foot": String(vaultCount) + " NOTES · OPEN VAULT",
      "galaxy-motion-state": reduced() ? "REDUCED" : "ACTIVE",
      "galaxy-core-state": providerValue === "aether" ? "SELECTED · NATIVE" : providerValue === "auto" ? "AUTO · AETHER FIRST" : `MANUAL · ${providerValue.toUpperCase()}`,
      "galaxy-router-state": workMode === "deep" ? "DEEP WORK · REVIEW PASS" : workMode === "standard" ? "STANDARD · DIRECT RESPONSE" : providerValue === "auto" ? "AUTO · TASK ROUTING" : "EXPLICIT PROVIDER · UNIFIED"
    };
    for (const [id, value] of Object.entries(values)) {
      const element = byId(id);
      if (element) element.textContent = value;
    }
    renderChatFeed();
    const badge = document.querySelector(".tactical-header-status span");
    if (badge) badge.textContent = body.classList.contains("galaxy-active") ? "NEURAL GALAXY" : "TACTICAL DECK";
  }

  function sync() {
    const visible = body.classList.contains("workspace-active") && !workspace.classList.contains("hidden") && !dashboard.classList.contains("hidden");
    body.classList.toggle("galaxy-active", visible);
    syncPills();
    if (visible) start();
    else stop();
    updateReadout();
  }

  function prefillChat(prompt) {
    const input = document.querySelector("#chat-input");
    if (!input) return;
    if (!input.value) {
      input.value = prompt;
      input.dispatchEvent(new Event("input", {bubbles: true}));
    }
    input.focus({preventScroll: true});
  }

  function go(button) {
    const target = button.dataset.galaxyTarget;
    if (!target) return;
    const navigation = document.querySelector(`#chat-sidebar [data-section="${target}"]`) || document.querySelector(`[data-section="${target}"]`);
    navigation?.click();
    if (button.dataset.galaxyPrompt) prefillChat(button.dataset.galaxyPrompt);
  }

  function handleAction(button) {
    const action = button.dataset.galaxyAction;
    if (action === "reform") {
      state.layoutSeed = (state.layoutSeed + 0x9e3779b9) >>> 0;
      state.seed = state.layoutSeed;
      state.burst = reduced() ? 0 : 0.35;
      generateGalaxy();
      requestDraw();
    } else if (action === "reset") {
      state.rotationX = -0.12;
      state.rotationY = 0.35;
      state.spread = 1;
      state.size = 1;
      state.linkOpacity = 0.24;
      state.speed = 1;
      state.burst = 0;
      const defaults = {
        "galaxy-slider-size": ["1", "galaxy-value-size", "1.00×"],
        "galaxy-slider-link": ["0.24", "galaxy-value-link", "0.24"],
        "galaxy-slider-spread": ["1", "galaxy-value-spread", "1.00"],
        "galaxy-slider-speed": ["1", "galaxy-value-speed", "1.0×"]
      };
      for (const [inputId, [value, valueId, label]] of Object.entries(defaults)) {
        const input = byId(inputId);
        if (input) input.value = value;
        const output = byId(valueId);
        if (output) output.textContent = label;
      }
      requestDraw();
    } else if (action === "briefing") {
      originalChildren[0]?.scrollIntoView({behavior: reduced() ? "auto" : "smooth", block: "start"});
    }
  }

  view.addEventListener("click", event => {
    const chatLink = event.target.closest("[data-galaxy-chat-index]");
    if (chatLink) {
      const row = document.querySelectorAll("#conversation-list .conversation-row")[Number(chatLink.dataset.galaxyChatIndex)];
      document.querySelector('#chat-sidebar [data-section="chat-section"]')?.click();
      row?.querySelector(".conversation-open")?.click();
      return;
    }
    const action = event.target.closest("[data-galaxy-action]");
    if (action) handleAction(action);
    const button = event.target.closest("[data-galaxy-target]");
    if (button) go(button);
  });
  pillNav.addEventListener("click", event => {
    const button = event.target.closest("[data-galaxy-target]");
    if (button) go(button);
  });

  const sliderBindings = [
    ["galaxy-slider-size", "galaxy-value-size", value => { state.size = value; return `${value.toFixed(2)}×`; }],
    ["galaxy-slider-link", "galaxy-value-link", value => { state.linkOpacity = value; return value.toFixed(2); }],
    ["galaxy-slider-spread", "galaxy-value-spread", value => { state.spread = value; return value.toFixed(2); }],
    ["galaxy-slider-speed", "galaxy-value-speed", value => { state.speed = value; return `${value.toFixed(1)}×`; }]
  ];
  for (const [inputId, valueId, update] of sliderBindings) {
    const input = byId(inputId);
    input?.addEventListener("input", () => {
      const value = Number(input.value);
      byId(valueId).textContent = update(value);
      requestDraw();
    });
  }

  canvas.addEventListener("pointerdown", event => {
    state.dragging = true;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", event => {
    if (!state.dragging) return;
    state.rotationY += (event.clientX - state.lastX) * 0.005;
    state.rotationX += (event.clientY - state.lastY) * 0.005;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    requestDraw();
  });
  const endDrag = () => { state.dragging = false; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("keydown", event => {
    const directions = {ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08]};
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    state.rotationY += direction[0];
    state.rotationX += direction[1];
    requestDraw();
  });

  byId("galaxy-command-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const input = byId("galaxy-command-input");
    const command = input.value.trim();
    if (!command) return;
    const navigation = document.querySelector('#chat-sidebar [data-section="chat-section"]');
    navigation?.click();
    const chatInput = document.querySelector("#chat-input");
    const chatStatus = document.querySelector("#chat-status");
    if (!chatInput) return;
    if (chatInput.value) {
      if (chatStatus) {
        chatStatus.textContent = "Your existing draft was preserved. The galaxy command was not sent.";
        chatStatus.classList.remove("error");
      }
      chatInput.focus({preventScroll: true});
      return;
    }
    chatInput.value = command;
    chatInput.dispatchEvent(new Event("input", {bubbles: true}));
    if (chatStatus) {
      chatStatus.textContent = "Command moved to the real chat composer. Review and send when ready.";
      chatStatus.classList.remove("error");
    }
    input.value = "";
    chatInput.focus({preventScroll: true});
  });

  const observer = new MutationObserver(sync);
  observer.observe(body, {attributes: true, attributeFilter: ["class"]});
  observer.observe(workspace, {attributes: true, attributeFilter: ["class"]});
  observer.observe(dashboard, {attributes: true, attributeFilter: ["class"]});
  document.querySelectorAll(".section-view").forEach(section => observer.observe(section, {attributes: true, attributeFilter: ["class"]}));
  for (const selector of ["#provider-list", "#conversation-list", "#agent-list", "#vault-list", "#metric-projects", "#metric-files"]) {
    const root = document.querySelector(selector);
    if (root) new MutationObserver(updateReadout).observe(root, {childList: true, subtree: true, characterData: true});
  }
  document.querySelector("#provider-select")?.addEventListener("change", updateReadout);
  document.querySelector("#work-mode")?.addEventListener("change", updateReadout);
  const handleMotionChange = () => { restart(); sync(); };
  new MutationObserver(handleMotionChange).observe(document.documentElement, {attributes: true, attributeFilter: ["class"]});
  motionQuery?.addEventListener?.("change", handleMotionChange);
  window.addEventListener("resize", () => state.active ? restart() : sync(), {passive: true});
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : sync());
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", sync);
  window.addEventListener("aether:workspace-ready", sync);
  window.addEventListener("aether:workspace-hidden", sync);
  window.addEventListener("load", sync, {once: true});

  sync();
})();
