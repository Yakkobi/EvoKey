import { backend } from "./backend.js";
import { safely, showResult } from "./toast.js";

const tip = document.getElementById("updateTip");
const tipText = document.getElementById("updateTipText");
const restartedTip = document.getElementById("restartedTip");
const trayTip = document.getElementById("trayTip");
const versionText = document.getElementById("version");
const updateText = document.getElementById("updateText");
const updateButton = document.getElementById("updateButton");
let newVersion = "";

async function openLink(link) {
  showResult(await safely(() => backend.openLink({ link })));
}

function onClick(id, action) {
  document.getElementById(id).addEventListener("click", action);
}

onClick("updateTipButton", () => openLink("download"));
onClick("updateNewsButton", () => openLink("news"));
onClick("skipUpdateButton", async () => {
  const result = await safely(() => backend.changeSettings({ skippedUpdate: newVersion }));
  showResult({ message: "Okay. You can still get it at the bottom of Settings.", ...result });
});
onClick("reportButton", () => openLink("problem"));
onClick("trayTipButton", async () =>
  showResult(await safely(() => backend.changeSettings({ trayHintShown: true }))),
);
onClick("restartedTipButton", async () => showResult(await safely(() => backend.hideRestarted())));

updateButton.addEventListener("click", async () => {
  if (newVersion) return openLink("download");
  updateButton.disabled = true;
  showResult(await safely(() => backend.checkForUpdates()));
  updateButton.disabled = false;
});

// Shows one tip at a time on the main menu, so its buttons stay in view.
export function renderTips(state) {
  newVersion = state.newVersion;
  restartedTip.hidden = !state.isRestarted;
  tip.hidden = state.isRestarted || !newVersion || state.settings.skippedUpdate === newVersion;
  // Only matters when closing the window doesn't quit.
  const { trayHintShown, keepRunning } = state.settings;
  trayTip.hidden = trayHintShown || !keepRunning || !restartedTip.hidden || !tip.hidden;
  tipText.textContent = `EvoKey ${newVersion} is out. You have ${state.version}.`;
  versionText.textContent = `EvoKey ${state.version}`;
  updateText.textContent = newVersion
    ? `Version ${newVersion} is out. Your macros and settings stay when you update.`
    : "";
  updateButton.textContent = newVersion ? "Download" : "Check now";
}
