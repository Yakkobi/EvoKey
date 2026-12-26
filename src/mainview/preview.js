import { comboText } from "../shared/keys.js";

// Stands in for the main process when index.html is open in a browser.
// Nothing is saved, and no keys are pressed.
export function previewBackend(onStateChanged) {
  const state = {
    version: "1.1.0",
    notice: "",
    newVersion: "",
    isRestarted: false,
    macros: [
      {
        id: "1",
        name: "Reopen closed tab",
        trigger: ["Ctrl", "Alt", "T"],
        steps: [{ type: "keys", keys: ["Ctrl", "Shift", "T"] }],
        enabled: true,
        shortcutTaken: false,
        problem: "",
      },
      {
        id: "2",
        name: "Email signature",
        trigger: ["Ctrl", "Alt", "S"],
        steps: [{ type: "text", text: "Best regards,\nAlex", how: "paste" }],
        enabled: true,
        shortcutTaken: false,
        problem: "",
      },
      {
        id: "3",
        name: "Start work",
        trigger: ["Ctrl", "Alt", "W"],
        steps: [
          { type: "app", name: "Spotify", target: "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" },
          { type: "wait", seconds: 2 },
          { type: "media", action: "playPause" },
          { type: "website", url: "https://mail.google.com/" },
        ],
        enabled: true,
        shortcutTaken: true,
        problem: "",
      },
      {
        id: "4",
        name: "Look it up",
        trigger: ["Ctrl", "Alt", "G"],
        steps: [{ type: "search", site: "google" }],
        enabled: true,
        shortcutTaken: false,
        problem: "",
      },
      {
        id: "5",
        name: "Quiet time",
        trigger: ["Ctrl", "Alt", "Q"],
        steps: [
          { type: "media", action: "mute" },
          { type: "system", action: "lock" },
        ],
        enabled: false,
        shortcutTaken: false,
        problem: "",
      },
    ],
    settings: {
      paused: false,
      keepRunning: true,
      startWithWindows: false,
      exportFolder: "",
      trayHintShown: false,
      theme: "black",
      color: "#c724ff",
      zoom: 1,
      exportFolderPath: "C:\\Users\\Public\\Downloads",
      openShortcut: [],
      openShortcutTaken: false,
      checkForUpdates: true,
      skippedUpdate: "",
    },
  };

  let deleted;

  function finish(message) {
    onStateChanged(state);
    return { state, message };
  }

  return {
    getState: async () => state,
    setEditing: async () => {},
    listApps: async () => [
      { name: "Calculator", target: "Microsoft.WindowsCalculator_8wekyb3d8bbwe!App" },
      { name: "Notepad", target: "Microsoft.WindowsNotepad_8wekyb3d8bbwe!App" },
      { name: "Spotify", target: "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" },
    ],
    choosePath: async ({ folder }) => (folder ? "C:\\Users\\Public\\Documents" : "C:\\Windows\\notepad.exe"),
    importMacros: async () => finish("Importing only works in the app."),
    exportMacros: async () => finish("Exporting only works in the app."),
    showExport: async () => {},
    showBackups: async () => {},
    keepDraft: async () => {},
    getDraft: async () => null,
    async setMacroEnabled({ id, enabled }) {
      state.macros = state.macros.map((macro) =>
        macro.id === id ? { ...macro, enabled, needsCheck: false } : macro,
      );
      return finish();
    },
    async turnOnImported() {
      state.macros = state.macros.map((macro) =>
        macro.needsCheck ? { ...macro, enabled: true, needsCheck: false } : macro,
      );
      return finish("Your imported macros are on.");
    },
    async saveMacro({ macro }) {
      const old = state.macros.find(({ id }) => id === macro.id);
      const saved = { ...macro, id: macro.id ?? crypto.randomUUID(), enabled: old?.enabled ?? true, problem: "" };
      const index = state.macros.findIndex(({ id }) => id === saved.id);
      if (index === -1) state.macros.push(saved);
      else state.macros[index] = saved;
      return finish(`Saved. Press ${comboText(saved.trigger)} in any app to use it.`);
    },
    async deleteMacro({ id }) {
      const index = state.macros.findIndex((macro) => macro.id === id);
      deleted = { macro: state.macros[index], index };
      state.macros = state.macros.filter((macro) => macro.id !== id);
      return finish();
    },
    async moveMacro({ id, index }) {
      const macro = state.macros.find((other) => other.id === id);
      state.macros = state.macros.filter((other) => other !== macro).toSpliced(index, 0, macro);
      return finish();
    },
    checkForUpdates: async () => finish("You have the newest version."),
    openLink: async () => finish("Links only open in the app."),
    async hideRestarted() {
      state.isRestarted = false;
      return finish();
    },
    async undoDelete() {
      state.macros.splice(deleted.index, 0, deleted.macro);
      return finish(`"${deleted.macro.name}" is back.`);
    },
    async changeSettings(changes) {
      Object.assign(state.settings, changes);
      if ("exportFolder" in changes)
        state.settings.exportFolderPath = changes.exportFolder || "C:\\Users\\Public\\Downloads";
      return finish();
    },
  };
}
