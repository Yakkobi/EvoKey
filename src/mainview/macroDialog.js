import { canStartMacro, triggerProblem } from "../shared/keys.js";
import { createStep, MAX_STEPS, placeProblem, stepProblem, stepTypes } from "../shared/steps.js";
import { backend } from "./backend.js";
import { createKeyPicker } from "./keyPicker.js";
import { createStepCard, prefetchApps } from "./stepCard.js";
import { createStepPicker } from "./stepPicker.js";
import { safely, showResult } from "./toast.js";

const macroDialog = document.getElementById("macroDialog");
const macroForm = document.getElementById("macroForm");
const macroDialogTitle = document.getElementById("macroDialogTitle");
const dialogBody = document.getElementById("dialogBody");
const macroName = document.getElementById("macroName");
const macroError = document.getElementById("macroError");
const stepList = document.getElementById("stepList");
const addStepButton = document.getElementById("addStepButton");

const triggerPicker = createKeyPicker(document.getElementById("triggerPicker"), {
  label: "When I press",
  allowKey: canStartMacro,
});
const picker = createStepPicker({
  onPick: addStep,
  onCancel: () => {
    hidePicker();
    addStepButton.focus();
  },
});
document.getElementById("stepPicker").replaceWith(picker.element);

let cards = [];
let editedMacro;
let afterSave;
let openedWith;
let draftTimer;
let sentDraft = "null";

// A draft holds changes that weren't saved when the window was closed. They're
// put back as they were, so the pop-up treats them as changed. source fills in a new
// macro, such as a copy of another one.
export function openMacroDialog({ macro, draft, source = draft ?? macro, onSaved } = {}) {
  editedMacro = macro;
  afterSave = onSaved;
  macroDialogTitle.textContent = macro ? "Edit Macro" : "New Macro";
  macroName.value = source?.name ?? "";
  macroError.textContent = "";
  triggerPicker.reset(source?.trigger ?? []);
  cards = [];
  stepList.replaceChildren();
  const steps = source?.steps ?? [];
  for (const step of steps.filter((step) => Object.hasOwn(stepTypes, step?.type))) addCard(step);
  if (cards.length === 0) picker.show({ isFirst: true });
  else picker.hide();
  renderSteps();
  prefetchApps();
  // Pauses the shortcuts, so they can be recorded instead of setting off a macro.
  backend.setEditing({ editing: true });
  macroDialog.showModal();
  dialogBody.scrollTop = 0;
  macroName.focus();
  openedWith = draft ? null : currentMacro();
  sentDraft = draft ? JSON.stringify(currentMacro()) : "null";
}

// The main process keeps changes as they're made, so closing the window or
// quitting EvoKey doesn't lose them.
function keepDraft(draft) {
  const text = JSON.stringify(draft);
  if (text === sentDraft) return;
  sentDraft = text;
  backend.keepDraft({ draft });
}

function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    if (macroDialog.open) keepDraft(hasChanges() ? currentMacro() : null);
  }, 200);
}

for (const type of ["input", "change", "click", "keyup"])
  macroDialog.addEventListener(type, scheduleDraft);

function currentMacro() {
  return {
    id: editedMacro?.id,
    name: macroName.value,
    trigger: triggerPicker.getCombo(),
    steps: cards.map((card) => card.getStep()),
  };
}

function hasChanges() {
  return JSON.stringify(currentMacro()) !== JSON.stringify(openedWith);
}

function addCard(step) {
  const card = createStepCard(step, {
    macroId: editedMacro?.id,
    onMove: (offset) => moveCard(card, offset),
    onRemove: () => removeCard(card),
  });
  cards.push(card);
  stepList.append(card.element);
  return card;
}

function addStep(type) {
  const card = addCard(createStep(type));
  hidePicker();
  card.element.scrollIntoView({ block: "nearest" });
  card.focus();
}

function moveCard(card, offset) {
  const from = cards.indexOf(card);
  const to = from + offset;
  if (to < 0 || to >= cards.length) return;
  cards.splice(from, 1);
  cards.splice(to, 0, card);
  stepList.replaceChildren(...cards.map(({ element }) => element));
  renderSteps();
  // Moving the card takes focus away from the button that was clicked.
  card.focusMoveButton(offset);
  card.element.scrollIntoView({ block: "nearest" });
}

function removeCard(card) {
  const index = cards.indexOf(card);
  cards = cards.filter((other) => other !== card);
  card.element.remove();
  if (cards.length === 0) return showPicker();
  renderSteps();
  // Keeps keyboard users in the same place in the list.
  cards[Math.min(index, cards.length - 1)].focusRemoveButton();
}

function renderSteps() {
  cards.forEach((card, index) => card.setPosition(index, cards.length));
  stepList.hidden = cards.length === 0;
  addStepButton.hidden = picker.isOpen() || cards.length >= MAX_STEPS;
}

function showPicker() {
  picker.show({ isFirst: cards.length === 0 });
  renderSteps();
  picker.focus();
}

function hidePicker() {
  picker.hide();
  renderSteps();
}

addStepButton.addEventListener("click", () => {
  showPicker();
  picker.element.scrollIntoView({ block: "start" });
});

// Marks the first step that needs a change and returns a message for the bottom.
function findProblem({ name, trigger, steps }) {
  cards.forEach((card) => card.showProblem(""));
  if (!name.trim()) return "Give your macro a name.";
  const triggerText = triggerProblem(trigger);
  if (triggerText) return `When I press: ${triggerText}`;
  if (steps.length === 0) return "Choose what EvoKey should do.";
  for (const [index, step] of steps.entries()) {
    const sameKeys = step.type === "keys" && step.keys.join() === trigger.join();
    const problem = sameKeys ? "This presses the same keys as the shortcut." : stepProblem(step) || placeProblem(steps, index);
    if (problem) {
      cards[index].showProblem(problem);
      cards[index].element.scrollIntoView({ block: "nearest" });
      return `Step ${index + 1} needs a change.`;
    }
  }
  return "";
}

// Runs before submit, so an old message is gone while the user fixes the problem.
macroForm.addEventListener("click", () => (macroError.textContent = ""));

macroForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const macro = currentMacro();
  macroError.textContent = findProblem(macro);
  if (macroError.textContent) return;

  const result = await safely(() => backend.saveMacro({ macro }));
  if (result.error) {
    macroError.textContent = result.error;
    return;
  }
  macroDialog.close();
  showResult(result);
  afterSave?.();
});

document
  .getElementById("cancelMacroButton")
  .addEventListener("click", () => macroDialog.close());

// Esc shouldn't throw away work by accident. It's stopped when it's pressed, because
// the browser only lets a page stop a dialog from closing once in a row.
macroDialog.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || !hasChanges()) return;
  e.preventDefault();
  macroError.textContent = "To close without saving your changes, click Cancel.";
});
macroDialog.addEventListener("cancel", (e) => {
  if (hasChanges()) e.preventDefault();
});

macroDialog.addEventListener("close", () => {
  clearTimeout(draftTimer);
  keepDraft(null);
  backend.setEditing({ editing: false });
});
