import {
  isModifier,
  keyGroups,
  keyName,
  modifierKeys,
  sortCombo,
} from "../shared/keys.js";
import { renderCombo } from "./combo.js";

const modifierFlags = {
  Ctrl: "ctrlKey",
  Alt: "altKey",
  Shift: "shiftKey",
  Win: "metaKey",
};

// Lets the user choose a combo by pressing it, or from a list of keys.
export function createKeyPicker(
  container,
  { label, allowKey = () => true, showLabel = true },
) {
  let combo = [];
  let isRecording = false;

  const heading = document.createElement("span");
  heading.className = "fieldLabel";
  heading.textContent = label;

  const recordButton = document.createElement("button");
  recordButton.type = "button";
  recordButton.className = "recordButton combo";

  const manual = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Or pick from a list";
  const choices = document.createElement("div");
  choices.className = "keyChoices";
  manual.append(summary, choices);

  const toggles = Object.keys(modifierKeys).map((name) => {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "small toggle";
    toggle.textContent = name;
    toggle.addEventListener("click", () =>
      setCombo(
        combo.includes(name)
          ? combo.filter((other) => other !== name)
          : [...combo, name],
      ),
    );
    return toggle;
  });

  const keySelect = document.createElement("select");
  keySelect.setAttribute("aria-label", `${label}: main key`);
  keySelect.add(new Option("Key…", ""));
  for (const [groupName, keys] of Object.entries(keyGroups)) {
    const names = Object.keys(keys).filter(allowKey);
    if (names.length === 0) continue;
    const group = document.createElement("optgroup");
    group.label = groupName;
    group.append(...names.map((name) => new Option(name, name)));
    keySelect.append(group);
  }
  keySelect.addEventListener("change", () =>
    setCombo([
      ...combo.filter(isModifier),
      ...(keySelect.value ? [keySelect.value] : []),
    ]),
  );
  choices.append(...toggles, keySelect);

  function render() {
    recordButton.classList.toggle("recording", isRecording);
    recordButton.setAttribute(
      "aria-label",
      `${label}: ${combo.join(" + ") || "nothing chosen"}. Click to record.`,
    );
    if (isRecording) recordButton.textContent = "Press the keys now… (Esc cancels)";
    else if (combo.length > 0) renderCombo(recordButton, combo);
    else recordButton.textContent = "Click here, then press the keys";

    for (const toggle of toggles) {
      toggle.setAttribute("aria-pressed", combo.includes(toggle.textContent));
    }
    keySelect.value = combo.find((name) => !isModifier(name)) ?? "";
  }

  function setCombo(names) {
    combo = sortCombo(names);
    isRecording = false;
    render();
  }

  recordButton.addEventListener("click", () => {
    isRecording = true;
    recordButton.focus();
    render();
  });

  recordButton.addEventListener("blur", () => {
    isRecording = false;
    render();
  });

  recordButton.addEventListener("keydown", (e) => {
    if (!isRecording) return;
    // Esc and Tab on their own stop recording, so the keyboard can always get out.
    // They can still be chosen from the list.
    const hasModifier = e.ctrlKey || e.altKey || e.metaKey;
    if (e.key === "Tab" && !hasModifier) {
      isRecording = false;
      return render();
    }
    e.preventDefault();
    if (e.key === "Escape" && !hasModifier && !e.shiftKey) {
      e.stopPropagation();
      isRecording = false;
      return render();
    }
    e.stopPropagation();
    if (e.repeat) return;

    const name = keyName(e);
    const held = Object.keys(modifierFlags).filter((key) => e[modifierFlags[key]]);
    if (!name) recordButton.textContent = "That key isn't supported. Try another.";
    else if (isModifier(name)) renderCombo(recordButton, sortCombo([...held, name]));
    else if (!allowKey(name)) recordButton.textContent = `${name} can't be used here. Try another.`;
    else setCombo([...held, name]);
  });

  recordButton.addEventListener("keyup", (e) => {
    if (isRecording && isModifier(keyName(e))) render();
  });

  container.append(...(showLabel ? [heading] : []), recordButton, manual);
  render();

  return {
    getCombo: () => combo,
    reset(names) {
      manual.open = false;
      setCombo(names);
    },
  };
}
