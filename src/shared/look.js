// The choices in Settings for how EvoKey looks. Both sides use them.

export const themeNames = { black: "Black", graphite: "Graphite", light: "Light" };

// The purple the logo and the default look were drawn with.
export const DEFAULT_COLOR = "#c724ff";

export const colorChoices = {
  "#c724ff": "Purple",
  "#3d8bff": "Blue",
  "#14c4b4": "Teal",
  "#3cc95a": "Green",
  "#ff8a1f": "Orange",
  "#ff3d5a": "Red",
  "#ff4fae": "Pink",
};

export const MIN_ZOOM = 0.7;
export const MAX_ZOOM = 1.6;
export const ZOOM_STEP = 0.1;

export function isColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function cleanZoom(value) {
  const zoom = Math.round(Number(value) * 100) / 100;
  return zoom >= MIN_ZOOM && zoom <= MAX_ZOOM ? zoom : 1;
}
