(() => {
  "use strict";

  const sections = [
    ["dashboard-section", "Workspace brief", "Dashboard and recent activity"],
    ["chat-section", "AI Chat", "Start or continue a conversation"],
    ["agents-section", "AI Agents", "Build and use custom agents"],
    ["projects-section", "Projects", "Organize local projects"],
    ["coding-section", "Coding Studio", "Edit and preview code"],
    ["library-section", "Library", "Open local files"],
    ["connections-section", "AI Connections", "Manage providers and Canva"],
    ["jarvis-section", "JARVIS Mode", "Assistant and briefing settings"],
    ["settings-section", "Settings", "Appearance and workspace preferences"],
    ["trading-section", "Trading & Betting", "Markets and paper trading"],
    ["sports-section", "Sports Intelligence", "Scores and bookmaker odds"],
    ["tools-directory-section", "AI Tool Directory", "Search the workflow catalog"],
    ["intelligence-section", "AETHER Intelligence", "Knowledge, models, and research"],
    ["video-gallery-section", "Video Gallery", "Featured clips"],
    ["roleplay-section", "Online LARP Studio", "Original online roleplay concepts"],
    ["trends-section", "Trends Lab ’09", "Culture and visual experiments"],
    ["owner-section", "CEO Center", "Owner controls"]
  ];
  const actions = [
    {label: "Start a new chat", hint: "Chat", run: () => document.querySelector("#new-chat")?.click()},
    {label: "Toggle lower power mode", hint: "Performance", run: () => document.querySelector("#pref-performance")?.click()},
    {label: "Toggle reduced motion", hint: "Accessibility", run: () => document.querySelector("#pref-motion")?.click()}
  ];
  let palette;
  let input;
  let list;
  let panel;
  let activeIndex = 0;
  let returnFocus = null;

  function ensurePalette() {
    if (palette) return;
    palette = document.createElement("div");
    palette.className = "command-palette";
    palette.hidden = true;
    panel = document.createElement("div");
    panel.className = "command-palette-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "AETHER command palette");
    const head = document.createElement("div");
    head.className = "command-palette-head";
    const mark = document.createElement("span");
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "⌘";
    input = document.createElement("input");
    input.className = "command-palette-input";
    input.type = "search";
    input.placeholder = "Search tools, settings, and actions…";
    input.setAttribute("aria-label", "Search commands");
    input.autocomplete = "off";
    const closeButton = document.createElement("button");
    closeButton.className = "command-palette-close";
    closeButton.type = "button";
    closeButton.textContent = "Esc";
    closeButton.setAttribute("aria-label", "Close command palette");
    closeButton.addEventListener("click", close);
    head.append(mark, input, closeButton);
    list = document.createElement("div");
    list.className = "command-palette-list";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", "Commands");
    const hint = document.createElement("p");
    hint.className = "command-palette-hint";
    hint.textContent = "↑ ↓ to navigate · Enter to open · Esc to close";
    panel.append(head, list, hint);
    palette.append(panel);
    document.body.append(palette);
    input.addEventListener("input", () => render());
    input.addEventListener("keydown", event => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        move(event.key === "ArrowDown" ? 1 : -1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        choose(activeIndex);
      } else if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    });
    panel.addEventListener("keydown", event => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") trapFocus(event);
    });
    palette.addEventListener("click", event => {
      if (event.target === palette) close();
    });
  }

  function trapFocus(event) {
    const focusable = [...panel.querySelectorAll("button, input")].filter(element => !element.disabled && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function open() {
    ensurePalette();
    if (!palette.hidden) return;
    returnFocus = document.activeElement;
    palette.hidden = false;
    input.value = "";
    render();
    input.focus();
  }

  function close() {
    if (!palette || palette.hidden) return;
    palette.hidden = true;
    if (returnFocus && typeof returnFocus.focus === "function") returnFocus.focus({preventScroll: true});
    returnFocus = null;
  }

  function items() {
    return [...list.querySelectorAll(".command-palette-item")];
  }

  function updateActive() {
    const current = items();
    activeIndex = Math.max(0, Math.min(activeIndex, current.length - 1));
    current.forEach((item, index) => {
      item.classList.toggle("active", index === activeIndex);
      item.setAttribute("aria-selected", String(index === activeIndex));
    });
    current[activeIndex]?.scrollIntoView({block: "nearest"});
  }

  function move(direction) {
    const current = items();
    if (!current.length) return;
    activeIndex = (activeIndex + direction + current.length) % current.length;
    updateActive();
  }

  function choose(index) {
    const item = items()[index];
    if (!item) return;
    let run;
    if (item.dataset.action === "section") {
      const navigation = document.querySelector(`#chat-sidebar [data-section="${item.dataset.target}"]`) || document.querySelector(`[data-section="${item.dataset.target}"]`);
      run = () => navigation?.click();
    } else {
      run = actions[Number(item.dataset.action)]?.run;
    }
    close();
    run?.();
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    const ownerButton = document.querySelector("#ceo-nav-item");
    const ownerAllowed = Boolean(ownerButton && !ownerButton.classList.contains("hidden"));
    const entries = [
      ...sections.filter(([target]) => target !== "owner-section" || ownerAllowed).map(([target, label, description]) => ({target, label, description, type: "section"})),
      ...actions.map((action, index) => ({...action, index, type: "action"}))
    ].filter(entry => !query || `${entry.label} ${entry.description || entry.hint || ""}`.toLowerCase().includes(query));
    const ranked = query ? [...entries].sort((a, b) => {
      const aLabel = a.label.toLowerCase(), bLabel = b.label.toLowerCase();
      const aScore = aLabel === query ? 0 : aLabel.startsWith(query) ? 1 : 2;
      const bScore = bLabel === query ? 0 : bLabel.startsWith(query) ? 1 : 2;
      return aScore - bScore || aLabel.localeCompare(bLabel);
    }) : entries;
    list.replaceChildren();
    if (!ranked.length) {
      const empty = document.createElement("p");
      empty.className = "command-palette-empty";
      empty.textContent = "No matching commands.";
      list.append(empty);
      activeIndex = 0;
      return;
    }
    ranked.forEach((entry, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "command-palette-item";
      button.setAttribute("role", "option");
      button.dataset.index = String(index);
      if (entry.type === "section") {
        button.dataset.action = "section";
        button.dataset.target = entry.target;
      } else {
        button.dataset.action = String(entry.index);
      }
      const label = document.createElement("span");
      label.textContent = entry.label;
      const hint = document.createElement("small");
      hint.textContent = entry.description || entry.hint || "";
      button.append(label, hint);
      button.addEventListener("click", () => choose(index));
      list.append(button);
    });
    activeIndex = 0;
    updateActive();
  }

  document.querySelectorAll("[data-command-palette-open]").forEach(button => button.addEventListener("click", open));
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (palette && !palette.hidden) close();
      else open();
    }
  });
  window.addEventListener("aether:workspace-hidden", close);
})();
