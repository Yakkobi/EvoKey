// Every kind of step a macro can have. Used by both the window and the main process,
// so they always agree on what a valid step is and how to describe it.
import { comboProblem, comboText, sortCombo } from "./keys.js";
import { findPlaceholders, hasPlaceholders, replacePlaceholders } from "./placeholders.js";

export const MAX_STEPS = 50;
export const MAX_TEXT_LENGTH = 50000;
const MAX_FIELD_LENGTH = 2000;
const MAX_WAIT_SECONDS = 60;
const MIN_WAIT_SECONDS = 0.1;
const MAX_REPEATS = 1000;

// The step menu shows the kinds in these groups, in this order.
export const stepGroups = [
  { name: "Type and press", types: ["keys", "text", "date"] },
  { name: "Clipboard and selected text", types: ["clipboard", "change", "search"] },
  { name: "Open", types: ["app", "website", "file"] },
  { name: "Control", types: ["media", "system", "mouse"] },
  { name: "Flow", types: ["wait", "repeat", "macro"] },
  { name: "Scripts and commands", types: ["script", "command"] },
];

// Kinds with a field and options let the user pick one option.
// Each option is [button label, description for the macro list].
export const stepTypes = {
  keys: {
    label: "Press keys",
    hint: "Press a key or a shortcut, like Ctrl + C.",
  },
  text: {
    label: "Type text",
    hint: "Type a word, a signature or whole paragraphs.",
  },
  date: {
    label: "Type the date or time",
    hint: "Type today's date or the current time.",
    field: "format",
    options: {
      mdy: ["Month first", "the date, month first"],
      dmy: ["Day first", "the date, day first"],
      iso: ["Year first", "the date"],
      long: ["Written out", "the date"],
      time12: ["12-hour clock", "the time"],
      time24: ["24-hour clock", "the time"],
    },
  },
  clipboard: {
    label: "Copy, cut or paste",
    hint: "Copy, cut or paste, also as plain text.",
    field: "action",
    options: {
      copy: ["Copy", "Copies the selected text"],
      cut: ["Cut", "Cuts the selected text"],
      paste: ["Paste", "Pastes"],
      plain: ["Paste as plain text", "Pastes as plain text, without formatting"],
    },
  },
  change: {
    label: "Change selected text",
    hint: "Make it UPPERCASE, lowercase and more.",
    field: "change",
    options: {
      upper: ["UPPERCASE", "Makes the selected text UPPERCASE"],
      lower: ["lowercase", "Makes the selected text lowercase"],
      title: ["Title Case", "Makes the selected text Title Case"],
      sentence: ["Sentence case", "Makes the selected text Sentence case"],
      spaces: ["Remove extra spaces", "Removes extra spaces from the selected text"],
      lines: ["Join lines", "Joins the selected lines into one"],
    },
  },
  search: {
    label: "Search the web",
    hint: "Look up the selected text on Google and more.",
    field: "site",
    options: {
      google: ["Google", "Searches Google for the selected text"],
      bing: ["Bing", "Searches Bing for the selected text"],
      duckduckgo: ["DuckDuckGo", "Searches DuckDuckGo for the selected text"],
      youtube: ["YouTube", "Searches YouTube for the selected text"],
      wikipedia: ["Wikipedia", "Looks up the selected text on Wikipedia"],
      maps: ["Google Maps", "Finds the selected text on Google Maps"],
    },
  },
  app: {
    label: "Open an app",
    hint: "Start any app on your PC.",
  },
  website: {
    label: "Open a website",
    hint: "Open a page in your browser.",
  },
  file: {
    label: "Open a file or folder",
    hint: "Open a document, a picture or a folder.",
  },
  media: {
    label: "Music and volume",
    hint: "Play, pause, skip or change the volume.",
    field: "action",
    options: {
      playPause: ["Play or pause", "Plays or pauses music"],
      next: ["Next track", "Skips to the next track"],
      previous: ["Previous track", "Goes back to the previous track"],
      volumeUp: ["Volume up", "Turns the volume up"],
      volumeDown: ["Volume down", "Turns the volume down"],
      mute: ["Mute", "Mutes or unmutes the sound"],
    },
  },
  system: {
    label: "Windows actions",
    hint: "Show the desktop, lock the PC and more.",
    field: "action",
    options: {
      desktop: ["Show the desktop", "Shows the desktop"],
      minimize: ["Minimize the window", "Minimizes the window you're using"],
      maximize: ["Maximize or restore", "Maximizes or restores the window you're using"],
      close: ["Close the window", "Closes the window you're using"],
      screenshot: ["Take a screenshot", "Opens the screenshot tool"],
      explorer: ["Open File Explorer", "Opens File Explorer"],
      taskManager: ["Open Task Manager", "Opens Task Manager"],
      lock: ["Lock the PC", "Locks the PC"],
      screenOff: ["Turn off the screen", "Turns off the screen"],
    },
  },
  mouse: {
    label: "Click or scroll",
    hint: "Click or scroll where the mouse is.",
    field: "action",
    options: {
      left: ["Click", "Clicks"],
      double: ["Double-click", "Double-clicks"],
      right: ["Right-click", "Right-clicks"],
      middle: ["Middle-click", "Middle-clicks"],
      scrollUp: ["Scroll up", "Scrolls up"],
      scrollDown: ["Scroll down", "Scrolls down"],
    },
  },
  wait: {
    label: "Wait",
    hint: "Pause before the next step.",
  },
  repeat: {
    label: "Repeat steps",
    hint: "Do the steps above again, as often as you like.",
  },
  macro: {
    label: "Run another macro",
    hint: "Use a macro you already made as a step.",
  },
  script: {
    label: "Run a script",
    hint: "For experts: run a PowerShell, Python or other script file.",
  },
  command: {
    label: "Run a command",
    hint: "For experts: use Command Prompt or PowerShell.",
  },
};

export const shells = { cmd: "Command Prompt", powershell: "PowerShell" };

// What happens after a script or command starts.
export const afterStart = {
  start: ["Keep going", "The next step starts right away, without waiting for it."],
  wait: ["Wait until it's done", "What it prints can be used in later steps as {result}."],
  paste: ["Paste what it prints", "Waits until it's done, then pastes what it printed."],
  copy: ["Copy what it prints", "Waits until it's done, then copies what it printed."],
};

// The kinds of script EvoKey can wait for and exchange text with.
export function isKnownScript(path) {
  return /\.(ps1|bat|cmd|py|pyw|js|mjs|cjs|vbs|wsf|exe|com)$/i.test(path);
}

const searchSites = {
  google: ["https://www.google.com/search?q=", "https://www.google.com/"],
  bing: ["https://www.bing.com/search?q=", "https://www.bing.com/"],
  duckduckgo: ["https://duckduckgo.com/?q=", "https://duckduckgo.com/"],
  youtube: ["https://www.youtube.com/results?search_query=", "https://www.youtube.com/"],
  wikipedia: [
    "https://en.wikipedia.org/wiki/Special:Search?search=",
    "https://en.wikipedia.org/",
  ],
  maps: ["https://www.google.com/maps/search/", "https://www.google.com/maps"],
};

const monthNames = [
  ...["January", "February", "March", "April", "May", "June"],
  ...["July", "August", "September", "October", "November", "December"],
];

export function createStep(type) {
  const { field, options } = stepTypes[type];
  if (field) return { type, [field]: Object.keys(options)[0] };
  const defaults = {
    keys: { keys: [] },
    text: { text: "", how: "paste", fill: true },
    app: { name: "", target: "" },
    website: { url: "" },
    file: { path: "" },
    wait: { seconds: 1 },
    repeat: { last: 0, times: 2 },
    macro: { id: "", name: "" },
    script: { path: "", args: "", input: "", then: "start" },
    command: { shell: "cmd", command: "", input: "", then: "start" },
  };
  return { type, ...defaults[type] };
}

// The text on an option's button, and a smaller caption under it, if any.
export function optionLabel(type, value) {
  const [label] = stepTypes[type].options[value];
  return type === "date" ? [formatDate(value), label] : [label];
}

export function formatDate(format, date = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = pad(date.getMinutes());
  switch (format) {
    case "mdy":
      return `${month}/${day}/${year}`;
    case "dmy":
      return `${pad(day)}/${pad(month)}/${year}`;
    case "iso":
      return `${year}-${pad(month)}-${pad(day)}`;
    case "long":
      return `${monthNames[month - 1]} ${day}, ${year}`;
    case "time12":
      return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
    default:
      return `${pad(hours)}:${minutes}`;
  }
}

// Splits text into lines and the line breaks between them, so a change to the
// lines keeps the breaks exactly as they were.
function changeLines(text, change) {
  return text
    .split(/(\r?\n)/)
    .map((part, index) => (index % 2 === 0 ? change(part) : part))
    .join("");
}

export function changeText(change, text) {
  switch (change) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "title":
      return text
        .toLowerCase()
        .replace(/(^|[\s(\[{"“‘\-/])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
    case "sentence":
      return text
        .toLowerCase()
        .replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
    case "spaces":
      return changeLines(text, (line) => line.replace(/[ \t]+/g, " ").trim());
    default: {
      const ending = /\r?\n$/.exec(text)?.[0] ?? "";
      const lines = text.slice(0, text.length - ending.length).split(/\r?\n/);
      return lines.map((line) => line.trim()).filter(Boolean).join(" ") + ending;
    }
  }
}

// Opens the site's main page when nothing is selected.
export function searchUrl(site, query) {
  const [address, home] = searchSites[site];
  const words = query.trim().replace(/\s+/g, " ").slice(0, 500);
  return words ? address + encodeURIComponent(words) : home;
}

// Adds https:// when it's left out. Returns "" for nothing and null for an invalid address.
export function websiteUrl(input) {
  // Placeholders are set aside, because URL would change their curly brackets.
  const kept = [];
  const text = replacePlaceholders(String(input ?? "").trim(), ({ whole }) => {
    kept.push(whole);
    return `evokeyplaceholder${kept.length - 1}x`;
  });
  if (!text) return "";
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname) return null;
    // Only what comes after the website's name can be filled in.
    if (url.host.includes("evokeyplaceholder") || url.username || url.password) return null;
    return url.href.replace(/evokeyplaceholder(\d+)x/g, (whole, index) => kept[index] ?? whole);
  } catch {
    return null;
  }
}

export function shortUrl(url) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

// "Copy as path" in File Explorer adds quotes, so they're taken off.
export function cleanPath(input) {
  return String(input ?? "")
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim();
}

export function isFullPath(path) {
  return /^([a-zA-Z]:[\\/]|\\\\[^\\]+\\[^\\]+|%[^%]+%)/.test(path);
}

function fileName(path) {
  return path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;
}

// The first line of a text, cut short if it's long.
function preview(text, length = 40) {
  const trimmed = text.trim();
  const firstLine = trimmed.split(/\r?\n/)[0];
  const isCut = firstLine.length > length || firstLine.length < trimmed.length;
  return firstLine.slice(0, length).trimEnd() + (isCut ? "…" : "");
}

function seconds(value) {
  return `${value} ${value === 1 ? "second" : "seconds"}`;
}

const afterDescriptions = {
  start: "",
  wait: " and waits until it's done",
  paste: " and pastes what it prints",
  copy: " and copies what it prints",
};

export function describeRepeat({ last, times }) {
  const which = last === 0 ? "all the steps above" : last === 1 ? "the step above" : `the last ${last} steps`;
  return times === 0 ? `Repeats ${which} until you stop it` : `Does ${which} ${times} times in total`;
}

export function describeStep(step) {
  const { field, options } = stepTypes[step.type];
  if (field) {
    const description = options[step[field]][1];
    return step.type === "date"
      ? `Types ${description}, like ${formatDate(step.format)}`
      : description;
  }
  switch (step.type) {
    case "keys":
      return `Presses ${comboText(step.keys)}`;
    case "text":
      return `${step.how === "type" ? "Types" : "Pastes"} "${preview(step.text)}"`;
    case "app":
      return `Opens ${step.name}`;
    case "website":
      return `Opens ${shortUrl(step.url)}`;
    case "file":
      return `Opens ${fileName(step.path)}`;
    case "wait":
      return `Waits ${seconds(step.seconds)}`;
    case "repeat":
      return describeRepeat(step);
    case "macro":
      return `Runs the macro "${step.name}"`;
    case "script":
      return `Runs ${fileName(step.path)}${afterDescriptions[step.then]}`;
    default:
      return `Runs "${preview(step.command)}"${afterDescriptions[step.then]}`;
  }
}

// The texts in a step that can have placeholders to fill in.
export function textsToFill(step) {
  if (step.type === "text") return step.fill ? [step.text] : [];
  if (step.type === "website") return [step.url];
  if (step.type === "script" || step.type === "command") return [step.input];
  return [];
}

// Returns what is wrong with where a step is in its macro, or an empty string.
export function placeProblem(steps, index) {
  const step = steps[index];
  if (step.type !== "repeat") return "";
  if (index === 0) return "There's nothing above this to repeat. Add steps first, or move this down.";
  if (step.last > index) return "There aren't that many steps above this one.";
  if (step.times === 0 && index < steps.length - 1)
    return "The steps below this one would never run. Move it to the end, or repeat a set number of times.";
  return "";
}

// Returns what is wrong with keys a macro should press, or an empty string.
export function keysProblem(names) {
  const problem = comboProblem(names);
  if (problem) return problem;
  if (comboText(names) === "Win + L")
    return "Windows doesn't let apps press Win + L. Use Windows actions, then Lock the PC.";
  if (["Ctrl", "Alt", "Delete"].every((name) => names.includes(name)))
    return "Windows doesn't let apps press Ctrl + Alt + Delete.";
  return "";
}

function text(value) {
  if (typeof value !== "string") return "";
  if (value.length > MAX_FIELD_LENGTH) throw new Error("This is too long. Keep it under 2,000 characters.");
  return value;
}

function cleanAfterStart(value) {
  return typeof value === "string" && Object.hasOwn(afterStart, value) ? value : "start";
}

// Turns untrusted data into a valid step, or throws an error the user can read.
// Steps saved before there were kinds only had keys.
export function cleanStep(data) {
  const type = data?.type ?? (Array.isArray(data?.keys) ? "keys" : "");
  if (typeof type !== "string" || !Object.hasOwn(stepTypes, type))
    throw new Error("EvoKey doesn't know this kind of step. It may come from a newer version.");

  const { field, options } = stepTypes[type];
  if (field) {
    const value = data[field];
    if (typeof value !== "string" || !Object.hasOwn(options, value))
      throw new Error("Choose one of the options.");
    return { type, [field]: data[field] };
  }

  switch (type) {
    case "keys": {
      const keys = sortCombo(Array.isArray(data.keys) ? data.keys : []);
      const problem = keysProblem(keys);
      if (problem) throw new Error(problem);
      return { type, keys };
    }
    case "text": {
      if (typeof data.text !== "string" || data.text.length === 0)
        throw new Error("Type the text EvoKey should type for you.");
      if (data.text.length > MAX_TEXT_LENGTH)
        throw new Error("This text is too long. Keep it under 50,000 characters.");
      // Texts saved before there were placeholders are typed exactly as they are.
      return { type, text: data.text, how: data.how === "type" ? "type" : "paste", fill: data.fill === true };
    }
    case "app": {
      const target = text(data.target).trim();
      if (!target) throw new Error("Choose an app.");
      const name = (typeof data.name === "string" ? data.name.slice(0, 100).trim() : "") || fileName(target);
      return { type, name, target };
    }
    case "website": {
      const url = websiteUrl(text(data.url));
      if (url === "") throw new Error("Type the address of a website, like youtube.com.");
      if (url === null)
        throw new Error(
          hasPlaceholders(data.url)
            ? "Start with the website's name, like example.com/{selected}."
            : "That isn't a website address. Try something like youtube.com.",
        );
      return { type, url };
    }
    case "file": {
      const path = cleanPath(text(data.path));
      if (!path) throw new Error("Choose a file or folder.");
      if (!isFullPath(path)) throw new Error("Use a full path, like C:\\Users\\Public\\Documents.");
      return { type, path };
    }
    case "wait": {
      const value = Math.round(Number(data.seconds) * 100) / 100;
      if (!(value >= MIN_WAIT_SECONDS && value <= MAX_WAIT_SECONDS))
        throw new Error("Wait between 0.1 and 60 seconds.");
      return { type, seconds: value };
    }
    case "repeat": {
      const last = Number(data.last);
      const times = Number(data.times);
      if (!Number.isInteger(last) || last < 0 || last >= MAX_STEPS)
        throw new Error("Choose which steps to repeat.");
      if (!Number.isInteger(times) || times === 1 || times < 0 || times > MAX_REPEATS)
        throw new Error("Repeat between 2 and 1,000 times.");
      return { type, last, times };
    }
    case "macro": {
      const id = text(data.id);
      if (!id) throw new Error("Choose a macro.");
      return { type, id, name: text(data.name).slice(0, 100) };
    }
    case "script": {
      const path = cleanPath(text(data.path));
      if (!path) throw new Error("Choose a script.");
      if (!isFullPath(path)) throw new Error("Use a full path, like C:\\Scripts\\backup.ps1.");
      if (/["\r\n]/.test(path)) throw new Error("That isn't a path Windows can use.");
      const step = {
        type,
        path,
        args: text(data.args).replace(/[\r\n]+/g, " ").trim(),
        input: text(data.input),
        then: cleanAfterStart(data.then),
      };
      if (!isKnownScript(path) && (step.input || step.then !== "start"))
        throw new Error(
          "EvoKey can only start this kind of file. Choose Keep going, and leave the text to give it empty.",
        );
      return step;
    }
    default: {
      const command = typeof data.command === "string" ? data.command.trim() : "";
      if (!command) throw new Error("Type a command.");
      if (command.length > MAX_FIELD_LENGTH)
        throw new Error("This command is too long. Save it as a script file and use Run a script.");
      const shell = data.shell === "powershell" ? "powershell" : "cmd";
      return { type, shell, command, input: text(data.input), then: cleanAfterStart(data.then) };
    }
  }
}

export function stepProblem(step) {
  try {
    cleanStep(step);
    return "";
  } catch (error) {
    return error.message;
  }
}

const runnableFile = /\.(exe|com|bat|cmd|ps1|vbs|vbe|js|jse|wsf|wsh|msi|msp|scr|pif|lnk|url|reg|hta|cpl|jar|msc|iso|img|vhdx?|chm|appx|msix|appinstaller|application|appref-ms|library-ms|search-ms|settingcontent-ms|do[ct]m|xl[st]m|p[po]tm)$/i;

// Steps that can start a program or send text to a website. Imported macros with one
// of these get an extra warning. It can't catch every trick, so all of them arrive turned off.
export function needsCare(step) {
  switch (step.type) {
    case "command":
    case "script":
      return true;
    case "website":
      return findPlaceholders(step.url).some(({ name }) => ["clipboard", "selected", "result"].includes(name));
    case "app":
      return true;
    case "file":
      return runnableFile.test(step.path) || step.path.startsWith("\\\\");
    case "keys":
      return step.keys.includes("Win");
    default:
      return false;
  }
}
