// Puts the look from last time in place before the page shows,
// so it doesn't flash the default colors first. theme.js saves it.
try {
  const saved = JSON.parse(localStorage.getItem("evokey-look"));
  const { style } = document.documentElement;
  for (const [name, value] of Object.entries(saved.variables)) style.setProperty(name, value);
  style.setProperty("--zoom", saved.zoom);
  style.zoom = saved.zoom;
} catch {}
