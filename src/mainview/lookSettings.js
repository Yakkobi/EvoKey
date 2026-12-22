import {
  colorChoices,
  DEFAULT_COLOR,
  MAX_ZOOM,
  MIN_ZOOM,
  themeNames,
  ZOOM_STEP,
} from "../shared/look.js";
import { backend } from "./backend.js";
import { h } from "./dom.js";
import { applyLook } from "./theme.js";
import { safely, showResult } from "./toast.js";

const customSwatch = document.querySelector(".customSwatch");
const customColor = document.getElementById("customColor");
const zoomOutButton = document.getElementById("zoomOutButton");
const zoomInButton = document.getElementById("zoomInButton");
const zoomResetButton = document.getElementById("zoomResetButton");

let saved = { theme: "black", color: DEFAULT_COLOR, zoom: 1 };
// Changes that aren't saved yet win, so a slow save can't undo a newer change.
const pending = {};
let zoomTimer;

const look = () => ({ ...saved, ...pending });

const themeButtons = Object.entries(themeNames).map(([theme, name]) =>
  h("button", { type: "button", className: "chip", onClick: () => change({ theme }) }, name),
);
document.getElementById("themeChoices").append(...themeButtons);

const swatches = Object.entries(colorChoices).map(([color, name]) =>
  h("button", {
    type: "button",
    className: "swatch",
    title: name,
    "aria-label": name,
    style: `background-color: ${color}`,
    onClick: () => change({ color }),
  }),
);
customSwatch.before(...swatches);

async function save(changes) {
  const result = await safely(() => backend.changeSettings(changes));
  for (const [key, value] of Object.entries(changes)) {
    if (pending[key] === value) delete pending[key];
  }
  if (result.error) showResult(result);
  render();
}

function change(changes) {
  Object.assign(pending, changes);
  render();
  save(changes);
}

// The color shows while it's being picked, and is saved once it's chosen.
customColor.addEventListener("input", () => {
  pending.color = customColor.value;
  render();
});
customColor.addEventListener("change", () => change({ color: customColor.value }));

export function setZoom(zoom) {
  const size = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 10) / 10));
  pending.zoom = size;
  render();
  // The mouse wheel changes it many times in a row, so it's saved once it settles.
  clearTimeout(zoomTimer);
  zoomTimer = setTimeout(() => save({ zoom: size }), 400);
}

export function zoomBy(steps) {
  setZoom(look().zoom + steps * ZOOM_STEP);
}

zoomOutButton.addEventListener("click", () => zoomBy(-1));
zoomInButton.addEventListener("click", () => zoomBy(1));
zoomResetButton.addEventListener("click", () => setZoom(1));

function render() {
  const { theme, color, zoom } = look();
  applyLook({ theme, color, zoom });
  const themes = Object.keys(themeNames);
  themeButtons.forEach((button, index) => button.setAttribute("aria-pressed", themes[index] === theme));
  const chosen = color.toLowerCase();
  const colors = Object.keys(colorChoices);
  swatches.forEach((button, index) => button.setAttribute("aria-pressed", colors[index] === chosen));
  customSwatch.classList.toggle("chosen", !colors.includes(chosen));
  customColor.value = chosen;
  zoomResetButton.textContent = `${Math.round(zoom * 100)}%`;
  zoomOutButton.disabled = zoom <= MIN_ZOOM;
  zoomInButton.disabled = zoom >= MAX_ZOOM;
}

export function renderLook({ theme, color, zoom }) {
  saved = { theme, color, zoom };
  render();
}
