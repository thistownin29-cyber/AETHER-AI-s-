const $ = selector => document.querySelector(selector);
let canvaStatus = null;
let canvaDesignRequest = 0;

function canvaApi(path, options = {}) {
  if (typeof window.aetherApi !== "function") return Promise.reject(new Error("AETHER connection API is not ready."));
  return window.aetherApi(path, options);
}
function setCanvaStatus(text, error = false) {
  const element = $("#canva-status");
  if (!element) return;
  element.textContent = text || "";
  element.classList.toggle("error", Boolean(error));
}
function canvaUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || !["canva.com", "www.canva.com"].includes(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}
function renderCanvaDesigns(designs) {
  const root = $("#canva-design-list");
  if (!root) return;
  root.replaceChildren();
  if (!designs.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No accessible Canva designs were returned. Authentication can still be valid.";
    root.append(empty);
    return;
  }
  const pageMetadataAvailable = canvaStatus?.capabilities?.pageMetadata === true;
  for (const design of designs) {
    const row = document.createElement("article");
    row.className = "delivery-row canva-design-row";
    const title = document.createElement("strong");
    title.textContent = design.title || "Untitled design";
    const meta = document.createElement("small");
    const types = Array.isArray(design.designTypes) ? design.designTypes.join(", ") : "type unavailable";
    meta.textContent = types + (design.pageCount !== null && design.pageCount !== undefined ? " · " + design.pageCount + " page(s)" : "") + (design.updatedAt ? " · updated " + new Date(design.updatedAt).toLocaleDateString() : "");
    row.append(title, meta);
    const url = canvaUrl(design.viewUrl);
    if (url) {
      const link = document.createElement("a");
      link.className = "text-button";
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open in Canva ↗";
      row.append(link);
    }
    const pages = document.createElement("button");
    pages.type = "button";
    pages.className = "text-button canva-pages-button";
    pages.disabled = !pageMetadataAvailable;
    pages.textContent = pageMetadataAvailable ? "Page metadata" : "Page metadata unavailable";
    pages.title = pageMetadataAvailable ? "Read Canva page preview metadata" : "Reconnect Canva with design:content:read permission";
    pages.addEventListener("click", () => void loadCanvaPages(design.id));
    row.append(pages);
    root.append(row);
  }
}
function renderCanvaPages(pages) {
  const root = $("#canva-page-list");
  if (!root) return;
  root.replaceChildren();
  if (!pages.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No page metadata was returned. Some Canva docs do not have pages.";
    root.append(empty);
    return;
  }
  for (const page of pages) {
    const row = document.createElement("div");
    row.className = "delivery-row";
    const dimensions = page.dimensions?.width && page.dimensions?.height ? " · " + page.dimensions.width + " × " + page.dimensions.height : "";
    row.textContent = "Page " + page.pageNumber + " · " + (page.designType || "type unavailable") + dimensions + " · preview metadata only";
    root.append(row);
  }
}
function renderCanvaStatus(status) {
  canvaStatus = status;
  const summary = $("#canva-connection-status");
  if (!summary) return;
  summary.replaceChildren();
  const title = document.createElement("strong");
  const detail = document.createElement("small");
  const designMetadata = status.capabilities?.designMetadata === true;
  const pageMetadata = status.capabilities?.pageMetadata === true;
  let state = "Not connected";
  if (status.statusError) state = "Connection status unavailable";
  else if (!status.configured || !status.encryptionConfigured) state = "Server setup required";
  else if (!status.connected) state = "Not connected to this AETHER account";
  else if (!designMetadata && !pageMetadata) state = "Connected · no supported read scopes";
  else if (!designMetadata || !pageMetadata) state = "Connected · limited read permissions";
  else if (status.reason === "refresh_required") state = "Connected · access refresh required";
  else state = "Connected · read-only server connection";
  title.textContent = state;
  detail.textContent = status.connected
    ? (status.contextEnabled ? (designMetadata ? "Canva design metadata sharing is enabled for AI chat context." : "Canva metadata sharing is enabled, but the saved token lacks design metadata permission.") : "Canva metadata sharing is off. No Canva content is sent in chat context.")
    : "An Arena/chat-host Canva connection is separate and is not available to this web server.";
  summary.append(title, detail);
  const form = $("#canva-connect-form");
  if (form) form.classList.toggle("hidden", Boolean(status.connected));
  const disconnect = $("#canva-disconnect");
  if (disconnect) disconnect.hidden = !status.connected;
  const context = $("#canva-context-enabled");
  if (context) {
    context.checked = Boolean(status.contextEnabled);
    context.disabled = !status.connected;
  }
  const load = $("#canva-load-designs");
  if (load) load.disabled = !status.connected || !designMetadata;
  const connect = $("#canva-connect");
  if (connect) connect.disabled = !status.configured || !status.encryptionConfigured || !status.redirectUri;
  const capabilities = $("#canva-capabilities");
  if (capabilities) {
    const granted = Array.isArray(status.scopes) ? status.scopes : [];
    capabilities.textContent = "Requested read scopes: " + (status.requestedScopes || []).join(", ") + (granted.length ? " · Granted: " + granted.join(", ") : "") + ". Page metadata is a Canva preview and may depend on app approval. No raw-text extraction or write actions.";
  }
}
async function loadCanvaStatus() {
  try {
    const data = await canvaApi("/api/canva/status");
    if (!data?.canva) throw new Error("Canva status returned an invalid response.");
    renderCanvaStatus(data.canva);
    return data.canva;
  } catch (error) {
    setCanvaStatus(error.message, true);
    return null;
  }
}
async function loadCanvaDesigns() {
  const button = $("#canva-load-designs"), request = ++canvaDesignRequest;
  if (!button || button.disabled) return;
  button.disabled = true;
  setCanvaStatus("Loading Canva design metadata…");
  try {
    const data = await canvaApi("/api/canva/designs?limit=20&ownership=any&sort_by=modified_descending");
    if (request !== canvaDesignRequest) return;
    if (!Array.isArray(data?.designs)) throw new Error("Canva returned an invalid design list.");
    renderCanvaDesigns(data.designs);
    renderCanvaPages([]);
    setCanvaStatus(data.designs.length + " Canva design(s) loaded. Metadata/previews only; raw design text is not extracted.");
  } catch (error) {
    if (request === canvaDesignRequest) setCanvaStatus(error.message, true);
  } finally {
    if (request === canvaDesignRequest && canvaStatus?.connected) button.disabled = false;
  }
}
async function loadCanvaPages(designId) {
  const root = $("#canva-page-list");
  if (!root || !designId) return;
  root.replaceChildren();
  setCanvaStatus("Loading Canva page metadata…");
  try {
    const data = await canvaApi("/api/canva/designs/" + encodeURIComponent(designId) + "/pages?limit=20");
    if (!Array.isArray(data?.pages)) throw new Error("Canva returned invalid page metadata.");
    renderCanvaPages(data.pages);
    setCanvaStatus("Page metadata loaded. Thumbnails and raw design text are not included in AI context.");
  } catch (error) { setCanvaStatus(error.message, true); }
}
function handleCanvaCallback() {
  const params = new URLSearchParams(location.search), result = params.get("canva");
  if (!result) return;
  document.querySelector('[data-section="connections-section"]')?.click();
  if (result === "connected") setCanvaStatus("Canva connected. Review the read scopes and choose whether to share design metadata with AI chat.");
  else if (result === "denied") setCanvaStatus("Canva authorization was declined. No new connection was saved; any existing connection is unchanged.", true);
  else setCanvaStatus("Canva authorization could not be completed. No new connection was saved; any existing connection is unchanged. Try again.", true);
  params.delete("canva");
  const query = params.toString();
  history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
  void loadCanvaStatus();
}

$("#canva-connect-form")?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget, button = $("#canva-connect"), consent = $("#canva-consent"), share = $("#canva-share-consent");
  if (!consent?.checked) {
    setCanvaStatus("Approve the Canva disclosure before connecting.", true);
    return;
  }
  if (button) button.disabled = true;
  setCanvaStatus("Opening secure Canva authorization…");
  try {
    const data = await canvaApi("/api/canva/authorize", {method: "POST", body: JSON.stringify({consent: true, shareContext: Boolean(share?.checked)})});
    if (typeof data?.authorizationUrl !== "string") throw new Error("Canva returned an invalid authorization URL.");
    const destination = new URL(data.authorizationUrl);
    if (destination.protocol !== "https:" || destination.hostname !== "www.canva.com" || destination.username || destination.password || destination.pathname !== "/api/oauth/authorize") throw new Error("Canva returned an unsafe authorization URL.");
    window.location.assign(destination.toString());
  } catch (error) {
    setCanvaStatus(error.message, true);
    if (button) button.disabled = false;
  }
});
$("#canva-load-designs")?.addEventListener("click", () => void loadCanvaDesigns());
$("#canva-context-enabled")?.addEventListener("change", async event => {
  const input = event.currentTarget, enabled = input.checked;
  input.disabled = true;
  try {
    await canvaApi("/api/canva/context", {method: "PUT", body: JSON.stringify({enabled})});
    if (canvaStatus) renderCanvaStatus({...canvaStatus, contextEnabled: enabled});
    setCanvaStatus(enabled ? "Canva design metadata may now be included in AI chat context sent to the selected provider." : "Canva metadata sharing is off. No Canva content will be included in new chat context.");
  } catch (error) {
    input.checked = !enabled;
    setCanvaStatus(error.message, true);
  } finally { input.disabled = !canvaStatus?.connected; }
});
$("#canva-disconnect")?.addEventListener("click", async () => {
  if (!window.confirm("Disconnect Canva from AETHER? AETHER will delete its saved tokens and stop sharing Canva metadata. The Canva grant itself is not revoked by this action.")) return;
  try {
    await canvaApi("/api/canva", {method: "DELETE"});
    canvaStatus = null;
    $("#canva-design-list")?.replaceChildren();
    $("#canva-page-list")?.replaceChildren();
    await loadCanvaStatus();
    setCanvaStatus("Canva disconnected from AETHER. Saved tokens and metadata sharing were removed.");
  } catch (error) { setCanvaStatus(error.message, true); }
});
async function loadExternalAiStatus() {
  const root = $("#external-ai-status");
  if (!root) return;
  try {
    const data = await canvaApi("/api/integrations/external-ai");
    const nemotron = data?.nemotron?.status || "status unavailable";
    const adnyeus = data?.adnyeus?.status || "status unavailable";
    const adnyeusDetail = data?.adnyeus?.error ? " · " + data.adnyeus.error : "";
    root.textContent = "Nemotron: " + nemotron + " (explicit AETHER Core model selection; Auto never uses it). Adnyeus: " + adnyeus + adnyeusDetail + " (text-only local bridge when configured; no tools, MCP, or desktop actions). ARTEX: disabled for general AI and customer calls.";
  } catch (error) {
    root.textContent = "Integration status unavailable: " + error.message;
  }
}
window.addEventListener("aether:workspace-ready", () => {
  void loadCanvaStatus();
  void loadExternalAiStatus();
  handleCanvaCallback();
});
window.addEventListener("aether:workspace-hidden", () => {
  canvaStatus = null;
  canvaDesignRequest++;
  setCanvaStatus("");
  const externalStatus = $("#external-ai-status");
  if (externalStatus) externalStatus.textContent = "Sign in to view integration status.";
});
window.aetherLoadCanva = loadCanvaStatus;
if (document.body.classList.contains("workspace-active")) {
  void loadCanvaStatus();
  void loadExternalAiStatus();
  handleCanvaCallback();
}
