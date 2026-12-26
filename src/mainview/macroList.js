import { comboText } from "../shared/keys.js";
import { describeStep, needsCare, stepTypes } from "../shared/steps.js";
import { backend } from "./backend.js";
import { renderCombo } from "./combo.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { openMacroDialog } from "./macroDialog.js";
import { makeReorderable } from "./reorder.js";
import { safely, showResult, showToast } from "./toast.js";

const STEPS_SHOWN = 4;
// With fewer macros than this, looking through them is quicker than searching.
const SEARCH_FROM = 5;
const MAX_NAME_LENGTH = 40;
const macroList = document.getElementById("macroList");
const emptyList = document.getElementById("emptyList");
const pausedHint = document.getElementById("pausedHint");
const stopHint = document.getElementById("stopHint");
const importedTip = document.getElementById("importedTip");
const importedText = document.getElementById("importedText");
const turnOnImportedButton = document.getElementById("turnOnImportedButton");
const macroSearch = document.getElementById("macroSearch");
const noMatch = document.getElementById("noMatch");
let currentState;

const reorder = makeReorderable(macroList, {
  onMove: async (id, index) => {
    const result = await safely(() => backend.moveMacro({ id, index }));
    if (!result.error) return;
    renderMacros(currentState);
    showResult(result);
  },
  onEnd: () => renderMacros(currentState),
});

macroSearch.addEventListener("input", () => renderMacros(currentState));
// Esc empties the search box, which WebView2 already does. Ctrl + F goes to it.
document.addEventListener("keydown", (e) => {
  if (!e.ctrlKey || e.altKey || e.shiftKey || e.code !== "KeyF" || !macroSearch.checkVisibility()) return;
  if (!document.querySelector("dialog[open]")) macroSearch.select();
});

export function clearSearch() {
  if (!macroSearch.value) return;
  macroSearch.value = "";
  renderMacros(currentState);
}

turnOnImportedButton.addEventListener("click", async () =>
  showResult(await safely(() => backend.turnOnImported())),
);

function createCombo(names) {
  const combo = h("span", { className: "combo" });
  renderCombo(combo, names);
  return combo;
}

async function deleteMacro(macro) {
  const result = await safely(() => backend.deleteMacro({ id: macro.id }));
  if (result.error) return showResult(result);
  showToast(`Deleted "${macro.name}".`, {
    action: {
      label: "Undo",
      run: async () => showResult(await safely(() => backend.undoDelete())),
    },
  });
}

// Everything but the shortcut, since two macros can't have the same one.
function duplicateMacro({ name, steps }) {
  const ending = " copy";
  openMacroDialog({
    source: { name: name.slice(0, MAX_NAME_LENGTH - ending.length).trimEnd() + ending, trigger: [], steps },
    onSaved: clearSearch,
  });
}

async function setEnabled(macro, toggle) {
  const result = await safely(() =>
    backend.setMacroEnabled({ id: macro.id, enabled: toggle.checked }),
  );
  if (!result.error) return;
  toggle.checked = !toggle.checked;
  showResult(result);
}

// Key steps show their keys as key caps. Other steps are described in words.
function describe(step) {
  if (step.type !== "keys") return h("span", { text: describeStep(step) });
  return h("span", {}, "Presses ", createCombo(step.keys));
}

// An imported macro shows every step, so none can go unnoticed.
function createSteps(steps, showAll) {
  const shown = !showAll && steps.length > STEPS_SHOWN + 1 ? steps.slice(0, STEPS_SHOWN) : steps;
  const hidden = steps.length - shown.length;
  return h(
    "ol",
    { className: "macroSteps", "aria-label": "What it does" },
    shown.map((step) => h("li", {}, icon(step.type, "icon stepIcon"), describe(step))),
    hidden > 0 && h("li", { className: "moreSteps", text: `and ${hidden} more steps` }),
  );
}

function createItem(macro, canMove) {
  return h(
    "li",
    { className: macro.enabled ? "macro" : "macro off", "data-id": macro.id },
    h(
      "div",
      { className: "macroTop" },
      canMove &&
        h(
          "button",
          {
            className: "iconButton dragHandle",
            "aria-label": `Move ${macro.name}. Press the up or down arrow key.`,
            title: "Drag to move, or use the up and down arrow keys",
            "data-focus": `move ${macro.id}`,
          },
          icon("drag"),
        ),
      h(
        "strong",
        { className: "macroName" },
        macro.name,
        !macro.enabled && h("span", { className: "offTag", text: "Off" }),
      ),
      h(
        "div",
        { className: "macroActions" },
        h("input", {
          type: "checkbox",
          className: "switch",
          checked: macro.enabled,
          title: macro.enabled ? "On. Click to turn it off." : "Off. Click to turn it on.",
          "aria-label": `${macro.name} on`,
          "data-focus": `switch ${macro.id}`,
          onChange: (e) => setEnabled(macro, e.target),
        }),
        h(
          "button",
          {
            className: "pill",
            "aria-label": `Edit ${macro.name}`,
            "data-focus": `edit ${macro.id}`,
            onClick: () => openMacroDialog({ macro }),
          },
          icon("edit"),
          "Edit",
        ),
        h(
          "button",
          {
            className: "iconButton",
            "aria-label": `Duplicate ${macro.name}`,
            title: "Duplicate",
            onClick: () => duplicateMacro(macro),
          },
          icon("duplicate"),
        ),
        h(
          "button",
          {
            className: "iconButton danger",
            "aria-label": `Delete ${macro.name}`,
            title: "Delete",
            onClick: () => deleteMacro(macro),
          },
          icon("delete"),
        ),
      ),
    ),
    h(
      "div",
      { className: "macroTrigger" },
      h("span", { className: "label", text: "Shortcut" }),
      createCombo(macro.trigger),
    ),
    createSteps(macro.steps, macro.needsCheck),
    macro.needsCheck &&
      macro.steps.some(needsCare) &&
      h("p", {
        className: "hint warning",
        text: "This one can open programs or send text to a website. Press Edit to see each step in full.",
      }),
    macro.problem && h("p", { className: "hint warning", text: macro.problem }),
    macro.shortcutTaken &&
      h("p", {
        className: "hint warning",
        text: `Another app is using ${comboText(macro.trigger)}. Edit this macro to pick a different shortcut.`,
      }),
  );
}

// Every word has to be in the name, the shortcut or one of the steps.
function isMatch(macro, words) {
  const steps = macro.steps.flatMap((step) => [stepTypes[step.type].label, describeStep(step)]);
  const text = [macro.name, comboText(macro.trigger), macro.trigger.join("+"), ...steps].join("\n").toLowerCase();
  return words.every((word) => text.includes(word));
}

export function renderMacros(state) {
  currentState = state;
  // Building the list again would end a drag. It happens when the drag is over.
  if (reorder.isDragging()) return;
  const { macros, settings } = state;
  macroSearch.hidden = macros.length < SEARCH_FROM;
  if (macroSearch.hidden) macroSearch.value = "";
  const words = macroSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length > 0 ? macros.filter((macro) => isMatch(macro, words)) : macros;
  const canMove = words.length === 0 && macros.length > 1;
  // The list is built again on every change, so the switch or button that had
  // focus gets it back.
  const focused = document.activeElement?.dataset?.focus;
  macroList.replaceChildren(...shown.map((macro) => createItem(macro, canMove)));
  if (focused) macroList.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
  macroList.hidden = shown.length === 0;
  noMatch.hidden = macros.length === 0 || shown.length > 0;
  noMatch.textContent = `No macros match "${macroSearch.value.trim()}".`;
  emptyList.hidden = macros.length > 0;
  stopHint.hidden = shown.length === 0;
  const imported = macros.filter((macro) => macro.needsCheck).length;
  importedTip.hidden = imported === 0;
  importedText.textContent =
    imported === 1
      ? "1 imported macro is off. Look at its steps, and only turn it on if you trust where it came from."
      : `${imported} imported macros are off. Look at their steps, and only turn them on if you trust where they came from.`;
  turnOnImportedButton.textContent = imported === 1 ? "Turn it on" : "Turn all on";
  pausedHint.hidden = !settings.paused || macros.length === 0;
}
