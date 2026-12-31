(() => {
  "use strict";

  // Keep the visual system available, but give slow devices a real fallback.
  // This file is intentionally small and loads before the canvas modules.
  const root = document.documentElement;
  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const storageKey = "aether:performance-mode";
  const listeners = new Set();
  let manual = "auto";
  let automatic = false;
  let monitoring = false;
  let monitorFrame = 0;
  let monitorStarted = 0;
  let monitorLast = 0;
  let monitorFrames = 0;
  let monitorSlowFrames = 0;

  try {
    const saved = localStorage.getItem(storageKey);
    if (["auto", "on", "off"].includes(saved)) manual = saved;
  } catch {}

  const deviceLimited = Boolean(
    connection?.saveData ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2)
  );

  function reducedByPreference() {
    return Boolean(motionQuery?.matches || root.classList.contains("reduce-motion"));
  }

  function isLowPower() {
    return deviceLimited || automatic || manual === "on";
  }

  function snapshot() {
    return {
      automatic,
      manual,
      lowPower: isLowPower(),
      reducedMotion: reducedByPreference(),
      deviceLimited
    };
  }

  function publish() {
    const state = snapshot();
    root.classList.toggle("aether-performance-mode", state.lowPower);
    root.classList.toggle("aether-device-limited", deviceLimited);
    document.body?.classList.toggle("aether-performance-mode", state.lowPower);
    for (const listener of listeners) {
      try { listener(state); } catch {}
    }
    window.dispatchEvent(new CustomEvent("aether:performance-change", {detail: state}));
  }

  function stopMonitor() {
    monitoring = false;
    if (monitorFrame) cancelAnimationFrame(monitorFrame);
    monitorFrame = 0;
  }

  function startMonitor() {
    if (monitoring || reducedByPreference() || manual === "off" || isLowPower() || document.hidden) return;
    monitoring = true;
    monitorStarted = performance.now();
    monitorLast = monitorStarted;
    monitorFrames = 0;
    monitorSlowFrames = 0;
    const tick = now => {
      if (!monitoring) return;
      const gap = now - monitorLast;
      monitorLast = now;
      monitorFrames += 1;
      if (gap > 50) monitorSlowFrames += 1;
      const elapsed = now - monitorStarted;
      if (elapsed < 2400) {
        monitorFrame = requestAnimationFrame(tick);
        return;
      }
      const fps = monitorFrames * 1000 / Math.max(1, elapsed);
      monitoring = false;
      monitorFrame = 0;
      // Do not punish a single busy tab or a temporary background compile.
      if (fps < 42 || monitorSlowFrames > Math.max(8, monitorFrames * 0.35)) {
        automatic = true;
        publish();
      }
    };
    monitorFrame = requestAnimationFrame(tick);
  }

  function setManual(value) {
    manual = ["auto", "on", "off"].includes(value) ? value : "auto";
    if (manual === "auto" || manual === "off") automatic = false;
    try { localStorage.setItem(storageKey, manual); } catch {}
    stopMonitor();
    publish();
    if (manual === "auto") startMonitor();
  }

  function isConstrained() {
    return deviceLimited || manual === "on";
  }

  function isReduced() {
    return reducedByPreference() || isConstrained();
  }

  function refresh() {
    stopMonitor();
    publish();
    if (!isReduced()) startMonitor();
  }

  function frameInterval() {
    return isLowPower() ? 100 : 40;
  }

  function pixelRatioCap(cap = 1.5) {
    return isLowPower() ? 1 : cap;
  }

  function onChange(listener) {
    if (typeof listener === "function") listeners.add(listener);
    return () => listeners.delete(listener);
  }

  window.AetherPerformance = {
    isReduced,
    isLowPower,
    isConstrained,
    frameInterval,
    pixelRatioCap,
    setManual,
    refresh,
    onChange,
    snapshot
  };

  let lastMotionPreference = reducedByPreference();
  new MutationObserver(() => {
    const next = reducedByPreference();
    if (next === lastMotionPreference) return;
    lastMotionPreference = next;
    refresh();
  }).observe(root, {attributes: true, attributeFilter: ["class"]});
  motionQuery?.addEventListener?.("change", refresh);
  window.addEventListener("aether:section-activated", () => {
    if (manual === "auto" && !isLowPower() && !reducedByPreference() && !document.hidden) {
      stopMonitor();
      startMonitor();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopMonitor();
    else startMonitor();
  });
  window.addEventListener("pagehide", stopMonitor);
  window.addEventListener("pageshow", startMonitor);
  window.addEventListener("load", startMonitor, {once: true});
  document.addEventListener("DOMContentLoaded", publish, {once: true});
  if (document.readyState === "complete") startMonitor();
  publish();
})();
