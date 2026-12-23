import { comboText } from "../shared/keys.js";
import { describeStep, needsCare } from "../shared/steps.js";
import { backend } from "./backend.js";
import { renderCombo } from "./combo.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { openMacroDialog } from "./macroDialog.js";
import { safely, showResult, showToast } from "./toast.js";

const STEPS_SHOWN = 4;
const macroList = document.getElementById("macroList");
const emptyList = document.getElementById("emptyList");
const pausedHint = document.getElementById("pausedHint");
const stopHint = document.getElementById("stopHint");
const importedTip = document.getElementById("importedTip");
const importedText = document.getElementById("importedText");
const turnOnImportedButton = document.getElementById("turnOnImportedButton");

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

function createItem(macro) {
  return h(
    "li",
    { className: macro.enabled ? "macro" : "macro off" },
    h(
      "div",
      { className: "macroTop" },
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

export function renderMacros({ macros, settings }) {
  // The list is built again on every change, so the switch or button that had
  // focus gets it back.
  const focused = document.activeElement?.dataset?.focus;
  macroList.replaceChildren(...macros.map(createItem));
  if (focused) macroList.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
  macroList.hidden = macros.length === 0;
  emptyList.hidden = macros.length > 0;
  stopHint.hidden = macros.length === 0;
  const imported = macros.filter((macro) => macro.needsCheck).length;
  importedTip.hidden = imported === 0;
  importedText.textContent =
    imported === 1
      ? "1 imported macro is off. Look at its steps, and only turn it on if you trust where it came from."
      : `${imported} imported macros are off. Look at their steps, and only turn them on if you trust where they came from.`;
  turnOnImportedButton.textContent = imported === 1 ? "Turn it on" : "Turn all on";
  pausedHint.hidden = !settings.paused || macros.length === 0;
}
