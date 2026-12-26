import { hasPlaceholders } from "../shared/placeholders.js";
import {
  afterStart,
  describeRepeat,
  formatDate,
  MAX_TEXT_LENGTH,
  optionLabel,
  shells,
  stepTypes,
} from "../shared/steps.js";
import { backend } from "./backend.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { createKeyPicker } from "./keyPicker.js";
import { whileDialogOpen } from "./waiting.js";

let appsRequest;

function loadApps() {
  return backend.listApps().catch(() => []);
}

// Reading the Start menu takes a moment, so it starts when the pop-up opens.
export function prefetchApps() {
  appsRequest = loadApps();
}

async function getApps() {
  const apps = await (appsRequest ??= loadApps());
  // An empty list means it couldn't be read, so it's tried again next time.
  if (apps.length === 0) appsRequest = undefined;
  return apps;
}

function iconButton(name, label, onClick, className = "iconButton") {
  return h(
    "button",
    { type: "button", className, "aria-label": label, title: label, onClick },
    icon(name),
  );
}

// A row of buttons where one is chosen at a time.
function chipGroup(label, options, value, onChange = () => {}) {
  const chips = options.map(([option, text, caption]) =>
    h(
      "button",
      { type: "button", className: "chip", onClick: () => select(option) },
      text,
      ...(caption ? [h("small", { text: caption })] : []),
    ),
  );
  function select(option) {
    value = option;
    chips.forEach((chip, index) => chip.setAttribute("aria-pressed", options[index][0] === option));
    onChange(option);
  }
  select(value);
  return {
    element: h("div", { className: "chips", role: "group", "aria-label": label }, chips),
    getValue: () => value,
    select,
    focus: () => chips.find((chip) => chip.getAttribute("aria-pressed") === "true")?.focus(),
  };
}

function fieldHint(text = "") {
  return h("small", { className: "fieldHint", text });
}

function fileName(path) {
  return path.split(/[\\/]/).pop().replace(/\.(exe|lnk)$/i, "");
}

// A menu that puts a placeholder such as {date} where the cursor is in a field.
function insertMenu(field, onInsert = () => {}) {
  const date = (format) => `Date, like ${formatDate(format)}`;
  const time = (format) => `Time, like ${formatDate(format)}`;
  const choices = [
    ["{date}", date("long")],
    ["{date:mdy}", date("mdy")],
    ["{date:dmy}", date("dmy")],
    ["{date:iso}", date("iso")],
    ["{time}", time("time12")],
    ["{time:24}", time("time24")],
    ["{selected}", "The selected text"],
    ["{clipboard}", "What you copied last"],
    ["{ask:Your question}", "Ask me when it runs"],
    ["{result}", "What the last script printed"],
  ];
  const menu = h(
    "select",
    { className: "insertMenu", "aria-label": "Insert something that's filled in when it runs" },
    h("option", { value: "", text: "Insert date, selected text and more…" }),
    choices.map(([value, text]) => h("option", { value, text })),
  );
  menu.addEventListener("change", () => {
    const { value } = menu;
    menu.value = "";
    if (!value) return;
    const start = field.selectionStart ?? field.value.length;
    field.setRangeText(value, start, field.selectionEnd ?? start, "end");
    field.focus();
    // The question is selected, so it can be typed right away.
    if (value.startsWith("{ask:")) field.setSelectionRange(start + 5, start + value.length - 1);
    onInsert();
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return menu;
}

function choiceEditor(step) {
  const { field, options, label } = stepTypes[step.type];
  const chips = chipGroup(
    label,
    Object.keys(options).map((option) => [option, ...optionLabel(step.type, option)]),
    step[field],
  );
  return { element: chips.element, read: () => ({ [field]: chips.getValue() }), focus: chips.focus };
}

function keysEditor(step) {
  const element = h("div", { className: "keyPicker" });
  const picker = createKeyPicker(element, { label: "Keys to press", showLabel: false });
  picker.reset(step.keys);
  return {
    element,
    read: () => ({ keys: picker.getCombo() }),
    // A new step starts listening right away, so the keys can simply be pressed.
    focus: () => element.querySelector(".recordButton").click(),
  };
}

function textEditor(step) {
  const textarea = h("textarea", {
    rows: 4,
    maxLength: MAX_TEXT_LENGTH,
    placeholder: "Thanks for your message! I'll get back to you soon.",
    "aria-label": "Text to type",
  });
  textarea.value = step.text;
  const hint = fieldHint();
  const how = chipGroup(
    "How to type it",
    [
      ["paste", "Paste it"],
      ["type", "Type it key by key"],
    ],
    step.how,
    (value) => {
      hint.textContent =
        value === "paste"
          ? "Fast, even for long text. What you copied before is put back afterwards."
          : "Slower, but works in apps that don't allow pasting.";
    },
  );
  // Only matters when the text has something like {date} in it, such as in code.
  const fill = chipGroup(
    "Words in curly brackets",
    [
      [true, "Fill in { }"],
      [false, "Leave { } as written"],
    ],
    step.fill === true,
  );
  const showFill = () => (fill.element.hidden = !hasPlaceholders(textarea.value));
  textarea.addEventListener("input", showFill);
  showFill();
  const menu = insertMenu(textarea, () => fill.select(true));
  return {
    element: h("div", { className: "stepFields" }, textarea, menu, fill.element, how.element, hint),
    read: () => ({ text: textarea.value, how: how.getValue(), fill: fill.getValue() }),
    focus: () => textarea.focus(),
  };
}

function appEditor(step) {
  let app = step.target ? { name: step.name, target: step.target } : null;
  let apps = null;

  const chosenName = h("span", { className: "chosenName" });
  const chooseButton = h("button", { type: "button", className: "small", onClick: toggleList });
  const search = h("input", {
    type: "text",
    placeholder: "Search your apps",
    "aria-label": "Search your apps",
    autocomplete: "off",
    spellcheck: false,
    onInput: renderList,
    onKeydown: searchKeys,
  });
  const status = h("p", { className: "hint" });
  const list = h("ul", { className: "appList" });
  const panel = h(
    "div",
    { className: "appPanel", hidden: true },
    search,
    status,
    list,
    h(
      "button",
      { type: "button", className: "linkButton", onClick: browse },
      "Not in the list? Choose the program's file",
    ),
  );

  function render() {
    chosenName.textContent = app ? app.name : "No app chosen yet";
    chosenName.classList.toggle("placeholder", !app);
    chooseButton.textContent = panel.hidden ? (app ? "Change" : "Choose an app") : "Close list";
  }

  function choose(next) {
    app = next;
    panel.hidden = true;
    render();
    chooseButton.focus();
  }

  function renderList() {
    if (!apps) return;
    const words = search.value.trim().toLowerCase();
    const found = apps.filter(({ name }) => name.toLowerCase().includes(words));
    status.textContent = found.length === 0 ? "No apps match. Try another word." : "";
    status.hidden = found.length > 0;
    list.replaceChildren(
      ...found.map((choice) =>
        h(
          "li",
          {},
          h("button", { type: "button", className: "appChoice", onClick: () => choose(choice) }, choice.name),
        ),
      ),
    );
  }

  // Enter picks the first match instead of saving the macro, and Esc closes the list.
  function searchKeys(e) {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    if (e.key === "Escape") toggleList();
    else list.querySelector(".appChoice")?.click();
  }

  async function toggleList() {
    panel.hidden = !panel.hidden;
    render();
    if (panel.hidden) return chooseButton.focus();
    search.focus();
    if (apps) return;
    status.hidden = false;
    status.textContent = "Finding your apps…";
    const found = await getApps();
    if (found.length === 0) {
      status.textContent = "Couldn't list your apps. Choose the program's file instead.";
      return;
    }
    apps = found;
    renderList();
  }

  async function browse() {
    const path = await whileDialogOpen(() => backend.choosePath({ folder: false }), "");
    if (path) choose({ name: fileName(path), target: path });
  }

  render();
  return {
    element: h(
      "div",
      { className: "stepFields" },
      h("div", { className: "chosenRow" }, chosenName, chooseButton),
      panel,
    ),
    read: () => ({ name: app?.name ?? "", target: app?.target ?? "" }),
    focus: () => panel.hidden && toggleList(),
  };
}

function textField(props, value) {
  const input = h("input", { type: "text", autocomplete: "off", spellcheck: false, ...props });
  input.value = value;
  return input;
}

function websiteEditor(step) {
  const input = textField({ placeholder: "youtube.com", inputMode: "url", "aria-label": "Website address" }, step.url);
  return {
    element: h("div", { className: "stepFields" }, input, insertMenu(input), fieldHint("Opens in your default browser.")),
    read: () => ({ url: input.value }),
    focus: () => input.focus(),
  };
}

function fileEditor(step) {
  const input = textField({ placeholder: "C:\\Users\\Public\\Documents", "aria-label": "File or folder" }, step.path);
  const choose = (folder) => async () => {
    const path = await whileDialogOpen(() => backend.choosePath({ folder }), "");
    if (path) input.value = path;
  };
  return {
    element: h(
      "div",
      { className: "stepFields" },
      input,
      h(
        "div",
        { className: "buttonRow compact" },
        h("button", { type: "button", className: "small", onClick: choose(false) }, "Choose a file"),
        h("button", { type: "button", className: "small", onClick: choose(true) }, "Choose a folder"),
      ),
    ),
    read: () => ({ path: input.value }),
    focus: () => input.focus(),
  };
}

function waitEditor(step) {
  const input = h("input", {
    type: "number",
    min: "0.1",
    max: "60",
    step: "0.1",
    "aria-label": "Seconds to wait",
  });
  input.value = String(step.seconds);
  return {
    element: h("label", { className: "inlineField" }, input, h("span", { text: "seconds" })),
    read: () => ({ seconds: Number(input.value) }),
    focus: () => input.select(),
  };
}

function repeatEditor(step) {
  const which = h("select", { "aria-label": "Steps to repeat" });
  const setWhich = (count, value) => {
    // Keeps a choice that no longer fits, so saving can point it out.
    const lasts = [...new Set([...Array(Math.max(count, 1)).keys(), value])].sort((a, b) => a - b);
    which.replaceChildren(
      ...lasts.map((last) => {
        const name = last === 0 ? "All the steps above" : last === 1 ? "The step above" : `The last ${last} steps`;
        return h("option", { value: String(last), text: name });
      }),
    );
    which.value = String(value);
  };
  setWhich(1, step.last);

  const input = h("input", { type: "number", min: "2", max: "1000", step: "1", "aria-label": "Times in total" });
  input.value = String(step.times || 2);
  const amount = h("label", { className: "inlineField" }, input, h("span", { text: "times in total" }));
  // The buttons report their first value while they're made, before the rest is ready.
  let mode;
  mode = chipGroup(
    "How often",
    [
      ["count", "A number of times"],
      ["endless", "Until I stop it"],
    ],
    step.times === 0 ? "endless" : "count",
    () => mode && update(),
  );
  const hint = fieldHint();
  const read = () => ({
    last: Number(which.value),
    // An empty box isn't "until I stop it".
    times: mode.getValue() === "endless" ? 0 : Number(input.value) || -1,
  });
  function update() {
    const step = read();
    amount.hidden = step.times === 0;
    if (step.times === 0) hint.textContent = "Press the macro's shortcut again to stop it.";
    else hint.textContent = step.times > 1 ? `${describeRepeat(step)}.` : "";
  }
  which.addEventListener("change", update);
  input.addEventListener("input", update);
  update();

  return {
    element: h("div", { className: "stepFields" }, which, mode.element, amount, hint),
    read,
    focus: () => input.select(),
    setPosition: (index) => setWhich(index, Number(which.value)),
  };
}

function macroEditor(step, { macroId }) {
  let macros = step.id ? [{ id: step.id, name: step.name }] : [];
  const hint = fieldHint("Its steps run here, then this macro goes on.");
  const select = h("select", { "aria-label": "Macro to run" });
  function render(value) {
    select.replaceChildren(
      h("option", { value: "", text: "Choose a macro…" }),
      ...macros.map(({ id, name }) => h("option", { value: id, text: name })),
    );
    select.value = value;
  }
  render(step.id);
  backend.getState().then((state) => {
    const others = state.macros.filter(({ id }) => id !== macroId);
    const isGone = step.id && !others.some(({ id }) => id === step.id);
    macros = isGone ? [...macros, ...others] : others;
    render(select.value);
    if (isGone) hint.textContent = "The chosen macro isn't there anymore. Choose another one.";
    else if (others.length === 0) hint.textContent = "You have no other macros yet. Save one first, then come back.";
  });
  return {
    element: h("div", { className: "stepFields" }, select, hint),
    read: () => ({ id: select.value, name: macros.find(({ id }) => id === select.value)?.name ?? "" }),
    focus: () => select.focus(),
  };
}

// The fields that scripts and commands share.
function runFields(step) {
  const hint = fieldHint();
  const then = chipGroup(
    "After it starts",
    Object.entries(afterStart).map(([value, [label]]) => [value, label]),
    step.then ?? "start",
    (value) => (hint.textContent = afterStart[value][1]),
  );
  const input = textField({ placeholder: "{selected}", "aria-label": "Text to give it" }, step.input ?? "");
  const inputLabel = h("span", { className: "subLabel", text: "Text to give it (it reads this as standard input)" });
  return {
    then: [then.element, hint],
    input: [inputLabel, input, insertMenu(input)],
    warning: h("small", {
      className: "fieldHint warning",
      text: "Scripts and commands can change or delete anything on your PC. Never use one from someone you don't know, or one you don't understand.",
    }),
    read: () => ({ input: input.value, then: then.getValue() }),
  };
}

function moreOptions(isOpen, ...children) {
  const details = h(
    "details",
    {},
    h("summary", { text: "More options" }),
    h("div", { className: "stepFields moreFields" }, ...children),
  );
  details.open = Boolean(isOpen);
  return details;
}

function scriptEditor(step) {
  const path = textField({ placeholder: "C:\\Scripts\\backup.ps1", "aria-label": "Script file" }, step.path);
  const args = textField({ className: "code", placeholder: "-Name value", "aria-label": "Arguments" }, step.args ?? "");
  const fields = runFields(step);
  async function browse() {
    const chosen = await whileDialogOpen(() => backend.choosePath({ folder: false }), "");
    if (chosen) path.value = chosen;
  }
  return {
    element: h(
      "div",
      { className: "stepFields" },
      path,
      h(
        "div",
        { className: "buttonRow compact" },
        h("button", { type: "button", className: "small", onClick: browse }, "Choose a script"),
      ),
      fieldHint("PowerShell, batch, Python, JavaScript, VBScript or a program. EvoKey runs it from where it is, without a window."),
      ...fields.then,
      moreOptions(
        step.args || step.input,
        h("span", { className: "subLabel", text: "Arguments" }),
        args,
        ...fields.input,
      ),
      fields.warning,
    ),
    read: () => ({ path: path.value, args: args.value, ...fields.read() }),
    focus: () => path.focus(),
  };
}

function commandEditor(step) {
  const command = h("textarea", { className: "code", rows: 2, spellcheck: false, "aria-label": "Command" });
  command.value = step.command;
  const hint = fieldHint();
  const shell = chipGroup("Run it in", Object.entries(shells), step.shell ?? "cmd", (value) => {
    command.placeholder = value === "powershell" ? "Get-Date -Format dddd" : "ipconfig /flushdns";
    hint.textContent =
      value === "powershell"
        ? "Runs without a window. You can write a short script here."
        : "Runs without a window. More than one line works like a batch file.";
  });
  const fields = runFields(step);
  return {
    element: h(
      "div",
      { className: "stepFields" },
      shell.element,
      command,
      hint,
      ...fields.then,
      moreOptions(step.input, ...fields.input),
      fields.warning,
    ),
    read: () => ({ shell: shell.getValue(), command: command.value, ...fields.read() }),
    focus: () => command.focus(),
  };
}

const editors = {
  keys: keysEditor,
  text: textEditor,
  app: appEditor,
  website: websiteEditor,
  file: fileEditor,
  wait: waitEditor,
  repeat: repeatEditor,
  macro: macroEditor,
  script: scriptEditor,
  command: commandEditor,
};

export function createStepCard(step, { macroId, onMove, onRemove }) {
  const definition = stepTypes[step.type];
  const editor = definition.field ? choiceEditor(step) : editors[step.type](step, { macroId });
  const number = h("span", { className: "stepNumber" });
  const upButton = iconButton("up", "Move up", () => onMove(-1));
  const downButton = iconButton("down", "Move down", () => onMove(1));
  const removeButton = iconButton("delete", "Remove this step", onRemove, "iconButton danger");
  const error = h("p", { className: "error stepError", role: "alert" });

  const element = h(
    "li",
    { className: "stepCard" },
    h(
      "div",
      { className: "stepHeader" },
      number,
      icon(step.type, "icon stepIcon"),
      h("strong", { className: "stepTitle", text: definition.label }),
      h("div", { className: "stepTools" }, upButton, downButton, removeButton),
    ),
    editor.element,
    error,
  );

  function showProblem(text) {
    error.textContent = text;
    error.hidden = !text;
    element.classList.toggle("invalid", Boolean(text));
  }
  showProblem("");
  element.addEventListener("input", () => showProblem(""));
  element.addEventListener("click", () => showProblem(""));

  return {
    element,
    getStep: () => ({ type: step.type, ...editor.read() }),
    focus: () => editor.focus(),
    // A move button that just got disabled can't keep focus, so the other one takes it.
    focusMoveButton(offset) {
      const button = offset < 0 ? upButton : downButton;
      (button.disabled ? (offset < 0 ? downButton : upButton) : button).focus();
    },
    focusRemoveButton: () => removeButton.focus(),
    showProblem,
    setPosition(index, count) {
      number.textContent = index + 1;
      editor.setPosition?.(index);
      upButton.disabled = index === 0;
      downButton.disabled = index === count - 1;
      upButton.hidden = downButton.hidden = count === 1;
    },
  };
}
