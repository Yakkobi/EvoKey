import { isModifier, keyName } from "../shared/keys.js";
import { backend, connect } from "./backend.js";
import { renderCombo } from "./combo.js";
import { renderLook, setZoom, zoomBy } from "./lookSettings.js";
import { openMacroDialog } from "./macroDialog.js";
import { clearSearch, renderMacros } from "./macroList.js";
import { renderOpenShortcut } from "./openShortcut.js";
import { safely, showResult, showToast } from "./toast.js";
import { renderTips } from "./tips.js";
import { whileDialogOpen } from "./waiting.js";

function changeVisibility(id) {
  document.querySelectorAll(".visible").forEach((visible) => {
    visible.classList.toggle("hidden", visible.id !== id);
  });
  document
    .querySelector("header")
    .classList.toggle("hidden", id !== "mainMenu");
}

function showMacros() {
  clearSearch();
  changeVisibility("macrosMenu");
}

function openNewMacro() {
  openMacroDialog({ onSaved: showMacros });
}

document
  .getElementById("macrosButton")
  .addEventListener("click", showMacros);

document
  .getElementById("settingsButton")
  .addEventListener("click", () => changeVisibility("settingsMenu"));

document.querySelectorAll(".mainMenuButton").forEach((button) => {
  button.addEventListener("click", () =>
    changeVisibility(button.dataset.target),
  );
});

document
  .getElementById("newMacroButton")
  .addEventListener("click", openNewMacro);
document
  .getElementById("addMacroButton")
  .addEventListener("click", openNewMacro);

const importFile = document.getElementById("importFile");

document
  .getElementById("importButton")
  .addEventListener("click", () => importFile.click());

importFile.addEventListener("change", async () => {
  const [file] = importFile.files;
  if (!file) return;
  const text = await file.text();
  importFile.value = "";
  const result = await safely(() => backend.importMacros({ text }));
  if (result.state?.macros.some((macro) => macro.needsCheck)) showMacros();
  showResult(result);
});

document
  .getElementById("exportButton")
  .addEventListener("click", async () =>
    showResult(await whileDialogOpen(() => backend.exportMacros()), {
      label: "Show file",
      run: () => backend.showExport(),
    }),
  );

const macrosOnSetting = document.getElementById("macrosOnSetting");
const keepRunningSetting = document.getElementById("keepRunningSetting");
const startWithWindowsSetting = document.getElementById(
  "startWithWindowsSetting",
);
const checkForUpdatesSetting = document.getElementById("checkForUpdatesSetting");
const exportFolderText = document.getElementById("exportFolderText");
const resetExportFolder = document.getElementById("resetExportFolder");
let exportFolderPath = "";

async function changeSettings(changes) {
  const result = await safely(() => backend.changeSettings(changes));
  // A failed change puts the switches back the way they were.
  render(result.state ?? currentState);
  showResult(result);
}

macrosOnSetting.addEventListener("change", () =>
  changeSettings({ paused: !macrosOnSetting.checked }),
);
keepRunningSetting.addEventListener("change", () =>
  changeSettings({ keepRunning: keepRunningSetting.checked }),
);
startWithWindowsSetting.addEventListener("change", () =>
  changeSettings({ startWithWindows: startWithWindowsSetting.checked }),
);
checkForUpdatesSetting.addEventListener("change", () =>
  changeSettings({ checkForUpdates: checkForUpdatesSetting.checked }),
);

document
  .getElementById("exportFolderButton")
  .addEventListener("click", async () => {
    const path = await whileDialogOpen(
      () => backend.choosePath({ folder: true, start: exportFolderPath }),
      "",
    );
    if (path) changeSettings({ exportFolder: path });
  });

resetExportFolder.addEventListener("click", () =>
  changeSettings({ exportFolder: "" }),
);

document
  .getElementById("backupsButton")
  .addEventListener("click", () => safely(() => backend.showBackups()));

// Puts back a macro that was being made or changed when the window closed.
async function restoreDraft({ macros }) {
  const draft = await safely(() => backend.getDraft(), null);
  if (!draft) return;
  try {
    const macro = macros.find(({ id }) => id === draft.id);
    openMacroDialog({ macro, draft, onSaved: showMacros });
    showToast("Here's the macro you were working on. Your changes were kept.");
  } catch (error) {
    console.error("Couldn't open the unsaved macro:", error);
    backend.keepDraft({ draft: null });
  }
}

function exportFolderHint({ exportFolder, exportFolderPath }) {
  if (!exportFolder) return "Export macros starts in your Downloads folder.";
  if (exportFolder !== exportFolderPath)
    return "The folder you chose can't be found, so Export macros starts in your Downloads folder.";
  return `Export macros starts in ${exportFolder}.`;
}

function statusText({ macros, settings }) {
  if (macros.length === 0) return "Create your first macro to get started.";
  if (settings.paused) return "Macros are paused.";
  const on = macros.filter((macro) => macro.enabled).length;
  const off = macros.length - on;
  const ready = on === 1 ? "1 macro ready to use." : `${on} macros ready to use.`;
  const parts = [on === 0 ? "All your macros are turned off." : ready];
  if (on > 0 && off > 0) parts.push(`${off} turned off.`);
  const stopped = macros.find((macro) => macro.problem);
  if (stopped) parts.push(`"${stopped.name}" didn't finish last time. See Macros.`);
  return parts.join(" ");
}

let currentState;

function render(state) {
  currentState = state;
  renderMacros(state);
  document.getElementById("macroStatus").textContent = statusText(state);
  macrosOnSetting.checked = !state.settings.paused;
  keepRunningSetting.checked = state.settings.keepRunning;
  startWithWindowsSetting.checked = state.settings.startWithWindows;
  checkForUpdatesSetting.checked = state.settings.checkForUpdates;
  renderOpenShortcut(state.settings);
  renderTips(state);
  exportFolderText.textContent = exportFolderHint(state.settings);
  resetExportFolder.hidden = !state.settings.exportFolder;
  exportFolderPath = state.settings.exportFolderPath;
  renderLook(state.settings);
}

const editingKeys = new Set([
  ..."acvxyz",
  "backspace",
  "delete",
  "insert",
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "home",
  "end",
  "control",
  "shift",
]);
const heldKeys = new Set();
const keyComboDisplay = document.getElementById("keyComboDisplay");

document.addEventListener("keydown", (e) => {
  const name = keyName(e);
  const isTyping = e.target.matches("input:not([type=checkbox]), textarea");
  const isFunctionKey = /^F\d+$/.test(name) && !e.altKey;
  // Stops browser shortcuts such as reload and print. Text boxes keep the editing ones.
  const isEditingKey = isTyping && editingKeys.has(e.key.toLowerCase());
  if (isFunctionKey || (e.ctrlKey && !isEditingKey)) e.preventDefault();
  // Ctrl and + or - change the size, and Ctrl + 0 puts it back, like in a browser.
  if (e.ctrlKey && !e.altKey && !e.metaKey) {
    const steps = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1 }[e.code];
    if (steps) zoomBy(steps);
    else if (e.code === "Digit0" || e.code === "Numpad0") setZoom(1);
  }
  if (!name) return;

  heldKeys.add(name);
  const names = [...heldKeys];
  renderCombo(keyComboDisplay, [
    ...names.filter(isModifier),
    ...names.filter((held) => !isModifier(held)),
  ]);
});

document.addEventListener("keyup", (e) => heldKeys.delete(keyName(e)));

// Ctrl and the mouse wheel change the size. A touchpad sends many small turns,
// so they add up to one step at a time.
let wheelTurn = 0;
document.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    wheelTurn += e.deltaY;
    if (Math.abs(wheelTurn) < 50) return;
    zoomBy(wheelTurn < 0 ? 1 : -1);
    wheelTurn = 0;
  },
  { passive: false },
);

// Keys released in another window never send a keyup here.
window.addEventListener("blur", () => heldKeys.clear());

document.addEventListener("contextmenu", (e) => {
  if (!e.target.matches("input, textarea")) e.preventDefault();
});

const state = await connect(render);
render(state);
// If the page was reloaded while a macro was open, its shortcuts would stay paused.
backend.setEditing({ editing: false });
if (state.notice) showToast(state.notice, { isError: true });
await restoreDraft(state);
