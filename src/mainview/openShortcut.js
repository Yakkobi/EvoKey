import { canStartMacro, comboText, triggerProblem } from "../shared/keys.js";
import { backend } from "./backend.js";
import { createKeyPicker } from "./keyPicker.js";
import { safely, showToast } from "./toast.js";

const dialog = document.getElementById("openShortcutDialog");
const form = document.getElementById("openShortcutForm");
const error = document.getElementById("openShortcutError");
const text = document.getElementById("openShortcutText");
const openButton = document.getElementById("openShortcutButton");
const removeButton = document.getElementById("removeOpenShortcut");

const picker = createKeyPicker(document.getElementById("openShortcutPicker"), {
  label: "When I press",
  allowKey: canStartMacro,
});
let shortcut = [];

async function save(openShortcut) {
  const result = await safely(() => backend.changeSettings({ openShortcut }));
  if (result.error) {
    error.textContent = result.error;
    return;
  }
  dialog.close();
  showToast(
    openShortcut.length > 0
      ? `Saved. Press ${comboText(openShortcut)} in any app to open EvoKey.`
      : "EvoKey doesn't have a shortcut anymore.",
  );
}

openButton.addEventListener("click", () => {
  error.textContent = "";
  picker.reset(shortcut);
  removeButton.hidden = shortcut.length === 0;
  // Pauses the shortcuts, so they can be recorded instead of setting off a macro.
  backend.setEditing({ editing: true });
  dialog.showModal();
});

form.addEventListener("click", () => (error.textContent = ""));
form.addEventListener("submit", (e) => {
  e.preventDefault();
  error.textContent = triggerProblem(picker.getCombo());
  if (!error.textContent) save(picker.getCombo());
});
removeButton.addEventListener("click", () => save([]));
document.getElementById("cancelOpenShortcut").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => backend.setEditing({ editing: false }));

export function renderOpenShortcut({ openShortcut, openShortcutTaken }) {
  shortcut = openShortcut;
  openButton.textContent = shortcut.length > 0 ? "Change" : "Set";
  text.classList.toggle("warning", openShortcutTaken);
  if (shortcut.length === 0) text.textContent = "Open this window from any app, even while macros are paused.";
  else if (openShortcutTaken) text.textContent = `Another app is using ${comboText(shortcut)}. Pick a different one.`;
  else text.textContent = `Press ${comboText(shortcut)} in any app.`;
}
