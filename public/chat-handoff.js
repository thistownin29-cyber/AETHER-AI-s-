export function prepareChatHandoff(prompt) {
  const input = document.querySelector("#chat-input");
  const navigation = document.querySelector('#chat-sidebar [data-section="chat-section"]') || document.querySelector('[data-section="chat-section"]');
  if (!input || !navigation) return "missing";
  const preserved = Boolean(input.value);
  navigation.click();
  if (!preserved) {
    input.value = String(prompt ?? "");
    input.dispatchEvent(new Event("input", {bubbles: true}));
  }
  input.focus({preventScroll: true});
  return preserved ? "preserved" : "filled";
}
