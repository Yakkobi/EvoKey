// The numbers are Windows virtual key codes, which match a keyboard event's keyCode.
export const modifierKeys = { Ctrl: 17, Alt: 18, Shift: 16, Win: 91 };

export const keyGroups = {
  Letters: numberInOrder([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"], 65),
  Numbers: numberInOrder([..."0123456789"], 48),
  "Function keys": numberInOrder(
    Array.from({ length: 24 }, (_, index) => `F${index + 1}`),
    112,
  ),
  "Editing and arrows": {
    Enter: 13,
    Tab: 9,
    Space: 32,
    Backspace: 8,
    Delete: 46,
    Insert: 45,
    Esc: 27,
    Up: 38,
    Down: 40,
    Left: 37,
    Right: 39,
    Home: 36,
    End: 35,
    "Page Up": 33,
    "Page Down": 34,
    "Print Screen": 44,
  },
  Symbols: {
    "-": 189,
    "=": 187,
    "[": 219,
    "]": 221,
    "\\": 220,
    ";": 186,
    "'": 222,
    ",": 188,
    ".": 190,
    "/": 191,
    "`": 192,
  },
  "Number pad": {
    ...numberInOrder(
      Array.from({ length: 10 }, (_, index) => `Num ${index}`),
      96,
    ),
    "Num *": 106,
    "Num +": 107,
    "Num -": 109,
    "Num .": 110,
    "Num /": 111,
  },
  Media: {
    "Play/Pause": 179,
    "Next Track": 176,
    "Previous Track": 177,
    "Volume Up": 175,
    "Volume Down": 174,
    "Volume Mute": 173,
  },
};

const mainKeys = Object.assign({}, ...Object.values(keyGroups));
export const keyCodes = { ...modifierKeys, ...mainKeys };

const keyNames = new Map(
  Object.entries(keyCodes).map(([name, code]) => [code, name]),
);
keyNames.set(92, "Win");

const cannotStartMacro = new Set([
  "Insert",
  "Print Screen",
  ...Object.keys(keyGroups["Number pad"]),
  ...Object.keys(keyGroups.Media),
]);

function numberInOrder(names, firstCode) {
  return Object.fromEntries(
    names.map((name, index) => [name, firstCode + index]),
  );
}

export function keyName(e) {
  return keyNames.get(e.keyCode);
}

export function isModifier(name) {
  return Object.hasOwn(modifierKeys, name);
}

export function canStartMacro(name) {
  return !cannotStartMacro.has(name);
}

// Puts a combo in a fixed order, so the same keys always compare as equal.
export function sortCombo(names) {
  const unique = [...new Set(names)];
  return [
    ...Object.keys(modifierKeys).filter((name) => unique.includes(name)),
    ...unique.filter((name) => !isModifier(name)),
  ];
}

export function comboText(names) {
  return names.join(" + ");
}

// Returns what is wrong with a combo, or an empty string if it can be pressed.
export function comboProblem(names) {
  if (!Array.isArray(names) || names.length === 0) return "Choose some keys.";
  if (!names.every((name) => typeof name === "string" && Object.hasOwn(keyCodes, name)))
    return "One of these keys isn't supported.";
  if (names.filter((name) => !isModifier(name)).length !== 1)
    return "Use one main key, with or without Ctrl, Alt, Shift or Win.";
  return "";
}

// EvoKey presses these itself to copy and paste, so a macro can't start with them.
const clipboardShortcuts = { "Ctrl,C": "copy", "Ctrl,X": "cut", "Ctrl,V": "paste" };

// A macro's shortcut has to be something you wouldn't press while typing.
export function triggerProblem(names) {
  const problem = comboProblem(names);
  if (problem) return problem;
  const clipboardAction = clipboardShortcuts[names.join()];
  if (clipboardAction)
    return `${comboText(names)} is how you ${clipboardAction} in every app. Pick another shortcut.`;
  const mainKey = names.find((name) => !isModifier(name));
  if (!canStartMacro(mainKey)) return `${mainKey} can't be used to start a macro.`;
  const isSafe =
    ["Ctrl", "Alt", "Win"].some((name) => names.includes(name)) ||
    /^F\d+$/.test(mainKey);
  return isSafe ? "" : "Add Ctrl, Alt or Win so it doesn't go off while you type.";
}
