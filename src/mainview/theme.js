import { cleanZoom, DEFAULT_COLOR, isColor, themeNames } from "../shared/look.js";

const LOGO_HUE = 285;
const STORAGE_KEY = "evokey-look";

function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const range = max - min;
  if (range === 0) return [0, 0, lightness * 100];
  const saturation = range / (1 - Math.abs(2 * lightness - 1));
  const hue =
    max === r ? ((g - b) / range) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [(hue * 60 + 360) % 360, Math.min(saturation, 1) * 100, lightness * 100];
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = (value) => Math.round(value * 10) / 10;

function luminance(hue, saturation, lightness) {
  const s = saturation / 100;
  const l = lightness / 100;
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4);
}

// Text on a filled button is white, as in the default look, unless it would be hard to read.
function textOn(hue, saturation, lightness) {
  const background = luminance(hue, saturation, lightness);
  const withWhite = 1.05 / (background + 0.05);
  const withDark = (background + 0.05) / 0.056;
  return withWhite >= 4.5 || withWhite >= withDark ? "white" : "#120d16";
}

// Darkens a color until it's easy to see on white, or lightens it until it's easy
// to see on black. Yellow and pale blue look much brighter than purple at the
// same lightness, so this goes by how bright the color looks.
function darkEnough(hue, saturation, level, brightest) {
  while (level > 5 && luminance(hue, saturation, level) > brightest) level -= 1;
  return level;
}

function lightEnough(hue, saturation, level, darkest) {
  while (level < 95 && luminance(hue, saturation, level) < darkest) level += 1;
  return level;
}

function readableLevel(hue, saturation, lightness, isLight) {
  return isLight
    ? darkEnough(hue, saturation, clamp(lightness, 20, 55), 0.25)
    : lightEnough(hue, saturation, clamp(lightness, 45, 80), 0.15);
}

// Works out every color of a theme from one chosen color.
export function themeVariables(theme, color) {
  const [hue, saturation, lightness] = hexToHsl(isColor(color) ? color : DEFAULT_COLOR);
  const isLight = theme === "light";
  // Grays get a hint of the chosen color, as much as the color itself has.
  const tintStrength = saturation / 100;
  const hsl = (s, l, alpha = 1) =>
    `hsl(${round(hue)} ${round(s)}% ${round(l)}%${alpha < 1 ? ` / ${alpha}` : ""})`;
  const gray = (s, l) => hsl(s * tintStrength, l);
  const level = readableLevel(hue, saturation, lightness, isLight);
  const accent = (alpha) => hsl(saturation, level, alpha);
  const strongLevel = level * (isLight ? 0.85 : 0.68);

  const shared = {
    "--accent": accent(),
    "--accent-strong": hsl(saturation * 0.82, strongLevel),
    "--accent-hover": hsl(saturation * 0.8, level * (isLight ? 0.95 : 0.79)),
    "--on-accent": textOn(hue, saturation * 0.82, strongLevel),
    "--logo-filter": `hue-rotate(${round(hue - LOGO_HUE)}deg) saturate(${round(tintStrength)})`,
  };
  if (isLight)
    return {
      ...shared,
      "--accent-soft": accent(0.3),
      "--accent-faint": accent(0.1),
      "--accent-line": accent(0.45),
      "--accent-divider": accent(0.25),
      "--accent-switch": accent(),
      "--accent-text": hsl(Math.min(saturation, 90), darkEnough(hue, Math.min(saturation, 90), 34, 0.15)),
      "--accent-tint": hsl(Math.min(saturation, 85), 30),
      "--bg": gray(25, 96),
      "--text": gray(30, 10),
      "--panel": "white",
      "--card": gray(30, 98),
      "--field": "white",
      "--button": gray(25, 99),
      "--muted": gray(10, 36),
      "--placeholder": gray(8, 55),
      "--toast": gray(40, 91),
      "--switch-off": gray(10, 80),
      "--scrollbar": gray(15, 72),
      "--kbd-top": "white",
      "--kbd-bottom": gray(20, 90),
      "--steps-text": gray(15, 25),
      "--backdrop": hsl(30 * tintStrength, 10, 0.35),
      "--focus": gray(40, 15),
      "--warning": "#8a5300",
      "--error": "#c0163a",
      "--logo-backdrop": gray(26, 8),
      "color-scheme": "light",
    };

  const isGraphite = theme === "graphite";
  return {
    ...shared,
    "--accent-soft": accent(0.5),
    "--accent-faint": accent(0.14),
    "--accent-line": accent(0.35),
    "--accent-divider": accent(0.18),
    "--accent-switch": hsl(saturation * 0.78, level * 0.84),
    "--accent-text": hsl(saturation, 83),
    "--accent-tint": hsl(saturation, 89),
    "--bg": isGraphite ? gray(6, 11) : "black",
    "--text": isGraphite ? gray(10, 96) : "white",
    "--panel": gray(isGraphite ? 10 : 26, isGraphite ? 15 : 7),
    "--card": gray(isGraphite ? 10 : 27, isGraphite ? 9 : 4),
    "--field": isGraphite ? gray(8, 7) : "black",
    "--button": isGraphite ? gray(6, 19) : "#1a1a1a",
    "--muted": gray(isGraphite ? 10 : 11, isGraphite ? 72 : 69),
    "--placeholder": gray(8, isGraphite ? 55 : 54),
    "--toast": gray(isGraphite ? 14 : 25, isGraphite ? 22 : 14),
    "--switch-off": gray(isGraphite ? 8 : 10, isGraphite ? 30 : 22),
    "--scrollbar": gray(isGraphite ? 12 : 27, isGraphite ? 36 : 27),
    "--kbd-top": gray(isGraphite ? 10 : 17, isGraphite ? 25 : 16),
    "--kbd-bottom": gray(isGraphite ? 10 : 19, isGraphite ? 16 : 9),
    "--steps-text": gray(isGraphite ? 12 : 21, 86),
    "--backdrop": `rgb(0 0 0 / ${isGraphite ? 0.6 : 0.7})`,
    "--focus": "white",
    "--warning": "#ffc46b",
    "--error": "#ff8095",
    "--logo-backdrop": "transparent",
    "color-scheme": "dark",
  };
}

function setLook(variables, zoom) {
  const { style } = document.documentElement;
  for (const [name, value] of Object.entries(variables)) style.setProperty(name, value);
  style.setProperty("--zoom", zoom);
  style.zoom = zoom;
}

let lastLook = "";

export function applyLook({ theme, color, zoom }) {
  const variables = themeVariables(Object.hasOwn(themeNames, theme) ? theme : "black", color);
  const size = cleanZoom(zoom);
  const key = JSON.stringify([variables, size]);
  if (key === lastLook) return;
  lastLook = key;
  setLook(variables, size);
  // Remembered so the next start shows the right look straight away (see look-start.js).
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ variables, zoom: size }));
  } catch {}
}
