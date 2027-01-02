(() => {
  "use strict";

  const body = document.body;
  body.classList.add("mission-control");

  const main = document.querySelector("#workspace-view .workspace-main");
  if (main && !main.querySelector(":scope > .mission-backdrop")) {
    const backdrop = document.createElement("div");
    backdrop.className = "mission-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.innerHTML = '<div class="mission-grid"></div><div class="mission-planet"></div><div class="mission-orbit"></div><div class="mission-crosshair"></div>';
    main.prepend(backdrop);
  }

  const input = document.querySelector("#chat-input");
  document.querySelectorAll("[data-mission-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      if (!input) return;
      // A prompt starter is a starting point, never a draft replacement.
      if (!input.value) {
        input.value = button.dataset.missionPrompt || "";
        input.dispatchEvent(new Event("input", {bubbles: true}));
      }
      input.focus();
    });
  });

  document.querySelectorAll("[data-mission-open-models]").forEach(button => {
    button.addEventListener("click", () => body.classList.add("model-sheet-open"));
  });

  const provider = document.querySelector("#provider-select");
  const mode = document.querySelector("#work-mode");
  const providerLabels = {auto: "AUTO", aether: "CORE", nemotron: "NEMOTRON", adnyeus: "ADNYEUS", openai: "OPENAI", anthropic: "CLAUDE", gemini: "GEMINI", openrouter: "OPENROUTER"};
  const modeLabels = {unified: "UNIFIED", standard: "STANDARD", deep: "DEEP WORK"};

  function syncMissionTelemetry() {
    const providerLabel = providerLabels[provider?.value] || "AUTO";
    const modeLabel = modeLabels[mode?.value] || "UNIFIED";
    document.querySelectorAll("[data-mission-provider]").forEach(element => { element.textContent = providerLabel; });
    document.querySelectorAll("[data-mission-mode]").forEach(element => { element.textContent = modeLabel; });
  }

  provider?.addEventListener("change", syncMissionTelemetry);
  mode?.addEventListener("change", syncMissionTelemetry);
  window.addEventListener("aether:workspace-ready", syncMissionTelemetry);
  syncMissionTelemetry();
})();
