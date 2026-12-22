// Words in curly brackets that are filled in when a macro runs, such as {date}.
// Used by both the window and the main process.
const pattern = /\{(date|time|clipboard|selected|result|ask)(?::([^{}\r\n]*))?\}/g;

const formats = {
  date: { "": "long", long: "long", mdy: "mdy", dmy: "dmy", iso: "iso" },
  time: { "": "time12", 12: "time12", 24: "time24" },
};

/** @typedef {{ name: string, whole: string, format?: string, question?: string }} Placeholder */

const DEFAULT_QUESTION = "What should EvoKey type here?";

// Something that only looks like a placeholder, such as {date:abc}, is left alone.
function parse(name, option) {
  const detail = (option ?? "").trim();
  if (name === "ask") return { name, question: detail || DEFAULT_QUESTION };
  if (Object.hasOwn(formats, name)) {
    const format = Object.hasOwn(formats[name], detail) ? formats[name][detail] : undefined;
    return format ? { name: "date", format } : null;
  }
  return detail ? null : { name };
}

/** @returns {Placeholder[]} */
export function findPlaceholders(text) {
  return [...text.matchAll(pattern)].flatMap(([whole, name, option]) => {
    const found = parse(name, option);
    return found ? [{ ...found, whole }] : [];
  });
}

export function hasPlaceholders(text) {
  return findPlaceholders(text).length > 0;
}

/**
 * Replaces each placeholder with what getValue returns for it. Filled in text is
 * never searched again, so copied text can't bring its own placeholders.
 * @param {string} text
 * @param {(found: Placeholder) => string} getValue
 */
export function replacePlaceholders(text, getValue) {
  return text.replace(pattern, (whole, name, option) => {
    const found = parse(name, option);
    return found ? getValue({ ...found, whole }) : whole;
  });
}
