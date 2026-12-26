import {
	BrowserView,
	BrowserWindow,
	Screen,
	Updater,
	Utils,
} from "electrobun/bun";
import { mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname } from "node:path";
import { comboText, sortCombo, triggerProblem } from "../shared/keys.js";
import { cleanZoom, DEFAULT_COLOR, isColor, MAX_ZOOM, MIN_ZOOM, themeNames } from "../shared/look.js";
import type { AppRPC, AppState, Draft, Macro, Result, Settings, Step } from "../shared/types";
import {
	claimSingleInstance,
	HIDDEN_FLAG,
	launchFlag,
	QUIT_FLAG,
	RESTARTED_FLAG,
	setStartWithWindows,
	startGuard,
	startsWithWindows,
	stopGuard,
} from "./startup";
import { choosePath, chooseSaveFile, downloadsFolder } from "./dialogs";
import {
	backupFolder,
	cleanDraft,
	exportFolder,
	isFolder,
	isSameCombo,
	loadDraft,
	loadMacros,
	loadSettings,
	parseMacro,
	readMacroFile,
	saveDraft,
	saveMacros,
	saveSettings,
	writeExport,
} from "./storage";
import { setAskZoom } from "./ask";
import { listApps, openTarget } from "./open";
import { findMacrosWith, runMacro, runsMacro, stopMacro, whenMacroEnds } from "./runner";
import { removeTray, startTray, type TrayItem, updateTray } from "./tray";
import { isTriggerFree, type Shortcut, startTriggers, stopTriggers } from "./triggers";
import { findNewestVersion, isNewer, updateLinks } from "./updates";
import { useSharpText } from "./win32";
import { bringToFront, fillWindow } from "./window";

const WINDOW_WIDTH = 480;
const WINDOW_HEIGHT = 680;
const MIN_FRAME = 200;
const TITLE_BAR = 80;
const OPEN_SHORTCUT = "open";
const FIRST_UPDATE_CHECK_MS = 10_000;
const UPDATE_TIMER_MS = 60 * 60 * 1000;
const UPDATE_EVERY_MS = 24 * UPDATE_TIMER_MS;
const GUARD_DELAY_MS = 60_000;

useSharpText();

const { version, channel } = await Updater.getLocalInfo();
const appName = channel === "stable" ? "EvoKey" : `EvoKey-${channel}`;

const flag = launchFlag();
const isFirstCopy = await claimSingleInstance(
	appName,
	flag === QUIT_FLAG ? "quit" : "show",
	(command) => (command === "quit" ? quit() : showWindow()),
);
if (!isFirstCopy || flag === QUIT_FLAG) Utils.quit();
// If it crashes again right after a restart, it stays closed instead of trying forever.
else setTimeout(startGuard, flag === RESTARTED_FLAG ? GUARD_DELAY_MS : 0);

let { macros, notice } = loadMacros();
const settings = loadSettings();
let startWithWindows = startsWithWindows(appName);
let takenIds = new Set<string>();
let isOpenShortcutTaken = false;
let newestVersion = "";
let updateCheckedAt = 0;
let isRestarted = flag === RESTARTED_FLAG;
let isEditing = false;
let isInDialog = false;
let isExportFolderFound = true;
let lastExport = "";
let lastDeleted: { macro: Macro; index: number } | null = null;
// Why each macro stopped partway the last time it ran.
const problems = new Map<string, string>();
let draft = loadDraft();
let draftTimer: ReturnType<typeof setTimeout> | undefined;
let mainWindow: ReturnType<typeof createWindow> | null = null;

startTray((action) => {
	try {
		if (action === "pause") changeSettings({ paused: !settings.paused });
		else if (action === "download") openLink("download");
		else if (action === "quit") quit();
		else showWindow();
	} catch (error) {
		console.error("Tray action failed:", error);
	}
});

whenMacroEnds(({ id, problem, isFinished }) => {
	if (problem) problems.set(id, problem);
	else if (isFinished) problems.delete(id);
	else return;
	sendState();
});

findMacrosWith(
	(id) => macros.find((macro) => macro.id === id),
	(keys) =>
		isSameCombo(settings.openShortcut, keys)
			? "opens EvoKey"
			: macros
					.filter((macro) => macro.enabled && isSameCombo(macro.trigger, keys))
					.map(({ name }) => `starts "${name}"`)[0],
);

refresh();
// After a crash, the window only comes back by itself if EvoKey needs it to keep running.
if (flag !== HIDDEN_FLAG && !(isRestarted && settings.keepRunning)) showWindow();

// Electrobun closes the app after any unexpected error. Once EvoKey has started, one
// error shouldn't stop every macro.
process.removeAllListeners("uncaughtException");
process.on("uncaughtException", (error) => console.error("Unexpected error:", error));

setTimeout(checkForUpdatesNow, FIRST_UPDATE_CHECK_MS);
setInterval(checkForUpdatesNow, UPDATE_TIMER_MS);

function getState(): AppState {
	return {
		version,
		notice,
		newVersion: newVersion(),
		isRestarted,
		macros: macros.map((macro) => ({
			...macro,
			shortcutTaken: takenIds.has(macro.id),
			problem: problems.get(macro.id) ?? "",
		})),
		settings: {
			paused: settings.paused,
			keepRunning: settings.keepRunning,
			startWithWindows,
			exportFolder: settings.exportFolder,
			exportFolderPath:
				settings.exportFolder && isExportFolderFound ? settings.exportFolder : downloadsFolder(),
			trayHintShown: settings.trayHintShown,
			theme: Object.hasOwn(themeNames, settings.theme) ? settings.theme : "black",
			color: isColor(settings.color) ? settings.color.toLowerCase() : DEFAULT_COLOR,
			zoom: cleanZoom(settings.zoom),
			openShortcut: settings.openShortcut,
			openShortcutTaken: isOpenShortcutTaken,
			checkForUpdates: settings.checkForUpdates,
			skippedUpdate: settings.skippedUpdate,
		},
	};
}

function newVersion() {
	return newestVersion && isNewer(newestVersion, version) ? newestVersion : "";
}

function startShortcuts() {
	const shortcuts: Shortcut[] = [];
	// This one works while macros are paused, so they can be turned on again.
	if (settings.openShortcut.length > 0)
		shortcuts.push({ id: OPEN_SHORTCUT, keys: settings.openShortcut, run: openFromShortcut });
	if (!settings.paused)
		for (const macro of macros)
			if (macro.enabled) shortcuts.push({ id: macro.id, keys: macro.trigger, run: () => runMacro(macro) });
	const taken = startTriggers(shortcuts);
	isOpenShortcutTaken = taken.has(OPEN_SHORTCUT);
	if (!settings.paused) takenIds = taken;
}

// Brings the shortcuts, the tray and the window in line with the current state.
function refresh() {
	if (isEditing || isInDialog) stopTriggers();
	else startShortcuts();
	// Without its shortcut, nothing else could stop a macro that repeats without an end.
	if (settings.paused || isEditing) stopMacro();
	setAskZoom(cleanZoom(settings.zoom));

	const update = newVersion();
	const updateItems: TrayItem[] =
		update && update !== settings.skippedUpdate
			? [{ label: `Download EvoKey ${update}`, action: "download" }, "divider"]
			: [];
	updateTray(settings.paused ? "EvoKey (paused)" : "EvoKey", [
		...updateItems,
		{ label: "Open EvoKey", action: "open" },
		{ label: settings.paused ? "Turn macros on" : "Pause macros", action: "pause" },
		"divider",
		{ label: "Quit", action: "quit" },
	]);
	sendState();
}

function sendState() {
	mainWindow?.webview?.rpc?.send.stateChanged(getState());
}

function changeMacroSteps(macro: Macro, change: (step: Step & { type: "macro" }) => Step): Macro {
	return { ...macro, steps: macro.steps.map((step) => (step.type === "macro" ? change(step) : step)) };
}

function setMacros(changed: Macro[]) {
	// Steps that run another macro show its name, which may have changed.
	const names = new Map(changed.map(({ id, name }) => [id, name]));
	const updated = changed.map((macro) =>
		changeMacroSteps(macro, (step) => ({ ...step, name: names.get(step.id) ?? step.name })),
	);
	saveMacros(updated);
	macros = updated;
	refresh();
}

function pressedBy({ steps }: Macro) {
	return steps.flatMap((step) => (step.type === "keys" ? [step.keys] : []));
}

function saveMacro(data: unknown) {
	const macro = parseMacro(data);
	const shortcut = comboText(macro.trigger);
	const others = macros.filter(({ id }) => id !== macro.id);
	const sameShortcut = others.find(({ trigger }) => isSameCombo(trigger, macro.trigger));
	if (sameShortcut)
		throw new Error(`"${sameShortcut.name}" already uses ${shortcut}. Pick another shortcut.`);
	// A shortcut pressed by a macro's step would set off the other macro instead of
	// reaching the app.
	const opensEvoKey = "opens EvoKey. Pick other keys, or change that shortcut in Settings.";
	if (isSameCombo(macro.trigger, settings.openShortcut)) throw new Error(`${shortcut} ${opensEvoKey}`);
	if (pressedBy(macro).some((keys) => isSameCombo(keys, settings.openShortcut)))
		throw new Error(`A step presses ${comboText(settings.openShortcut)}, which ${opensEvoKey}`);
	const pressed = others.find(({ trigger }) => pressedBy(macro).some((keys) => isSameCombo(keys, trigger)));
	if (pressed)
		throw new Error(`A step presses ${comboText(pressed.trigger)}, which starts "${pressed.name}". Pick other keys.`);
	const presser = others.find((other) => pressedBy(other).some((keys) => isSameCombo(keys, macro.trigger)));
	if (presser) throw new Error(`"${presser.name}" has a step that presses ${shortcut}. Pick another shortcut.`);
	const looping = macro.steps.find(
		(step) => step.type === "macro" && (step.id === macro.id || runsMacro(step.id, macro.id)),
	);
	if (looping?.type === "macro")
		throw new Error(`"${looping.name}" would end up running this macro again, without an end. Pick another macro.`);
	// A macro whose shortcut another app took later can still be renamed or changed.
	const old = macros.find(({ id }) => id === macro.id);
	const keepsShortcut = old && isSameCombo(old.trigger, macro.trigger);
	if (!keepsShortcut && !isTriggerFree(macro.trigger))
		throw new Error(`Windows or another app already uses ${shortcut}. Pick another shortcut.`);

	// Turning a macro on or off is done in the list, not in the pop-up.
	macro.enabled = old?.enabled ?? true;
	if (old?.needsCheck) macro.needsCheck = true;
	problems.delete(macro.id);
	setMacros(old ? macros.map((other) => (other.id === macro.id ? macro : other)) : [...macros, macro]);
	if (!macro.enabled) return "Saved. It's turned off, so turn it on in the list to use it.";
	return `Saved. Press ${shortcut} in any app to use it.`;
}

function setMacroEnabled(id: string, enabled: boolean) {
	if (!macros.some((macro) => macro.id === id)) throw new Error("That macro isn't there anymore.");
	setMacros(macros.map((macro) => (macro.id === id ? { ...macro, enabled, needsCheck: undefined } : macro)));
	if (!enabled) stopMacro(id);
}

function turnOnImported() {
	setMacros(macros.map((macro) => (macro.needsCheck ? { ...macro, enabled: true, needsCheck: undefined } : macro)));
	return "Your imported macros are on.";
}

function deleteMacro(id: string) {
	const index = macros.findIndex((macro) => macro.id === id);
	if (index === -1) return;
	lastDeleted = { macro: macros[index]!, index };
	problems.delete(id);
	setMacros(macros.filter((macro) => macro.id !== id));
	stopMacro(id);
}

function moveMacro(id: string, index: number) {
	const macro = macros.find((other) => other.id === id);
	if (!macro) throw new Error("That macro isn't there anymore.");
	const others = macros.filter((other) => other !== macro);
	setMacros(others.toSpliced(Math.max(0, Math.min(index, others.length)), 0, macro));
}

// Puts the last deleted macro back where it was.
function undoDelete() {
	if (!lastDeleted) throw new Error("That macro can't be brought back anymore.");
	const { macro, index } = lastDeleted;
	const sameShortcut = macros.find(({ trigger }) => isSameCombo(trigger, macro.trigger));
	if (sameShortcut)
		throw new Error(`"${sameShortcut.name}" uses that shortcut now, so "${macro.name}" can't come back.`);
	if (isSameCombo(settings.openShortcut, macro.trigger))
		throw new Error(`That shortcut opens EvoKey now, so "${macro.name}" can't come back.`);
	lastDeleted = null;
	setMacros(macros.toSpliced(Math.min(index, macros.length), 0, macro));
	return `"${macro.name}" is back.`;
}

function importMacros(text: string) {
	let found: Macro[];
	let problems: string[];
	try {
		({ macros: found, problems } = readMacroFile(text));
	} catch (error) {
		console.error("Import failed:", error);
		throw new Error("That file doesn't contain EvoKey macros.");
	}
	if (found.length === 0 && problems.length > 0)
		throw new Error(`EvoKey couldn't use the macros in that file. ${problems[0]}`);
	const merged = [...macros];
	// Added macros get new ids, so steps that run another macro have to follow.
	const newIds = new Map<string, string>();
	for (const macro of found) {
		const duplicate = merged.find(({ trigger }) => isSameCombo(trigger, macro.trigger));
		if (duplicate) {
			if (duplicate.name === macro.name) newIds.set(macro.id, duplicate.id);
			continue;
		}
		if (isSameCombo(settings.openShortcut, macro.trigger)) continue;
		const id = crypto.randomUUID();
		newIds.set(macro.id, id);
		// Any step can be misused in a macro from someone else, even plain key presses and
		// text, so every imported macro arrives turned off until the user has checked it.
		const needsCheck = macro.enabled || macro.needsCheck === true;
		merged.push({ ...macro, id, enabled: false, needsCheck });
	}
	const newMacros = merged
		.slice(macros.length)
		.map((macro) => changeMacroSteps(macro, (step) => ({ ...step, id: newIds.get(step.id) ?? step.id })));
	const added = newMacros.length;
	const skipped = found.length - added;
	if (added > 0) setMacros([...macros, ...newMacros]);

	const messages = [`Added ${added} ${added === 1 ? "macro" : "macros"}.`];
	if (skipped > 0) messages.push(`Skipped ${skipped} because you already use the same shortcut.`);
	if (problems.length === 1) messages.push(`Skipped 1 that EvoKey couldn't use. ${problems[0]}`);
	else if (problems.length > 1)
		messages.push(`Skipped ${problems.length} that EvoKey couldn't use. The first: ${problems[0]}`);
	const off = newMacros.filter(({ needsCheck }) => needsCheck).length;
	if (off > 0)
		messages.push(off === 1 ? "It's turned off until you've checked it." : "They're turned off until you've checked them.");
	return messages.join(" ");
}

// Windows dialogs keep EvoKey busy until they close. Shortcuts pressed meanwhile
// would wait and then go off, so they're off and reach other apps as usual.
async function whileInDialog<T>(show: () => T | Promise<T>) {
	isInDialog = true;
	refresh();
	try {
		return await show();
	} finally {
		isInDialog = false;
		refresh();
	}
}

// Checks the export folder without waiting, since a network drive can take a while.
async function checkExportFolder() {
	const found = settings.exportFolder
		? await stat(settings.exportFolder).then(
				(info) => info.isDirectory(),
				() => false,
			)
		: true;
	if (found === isExportFolderFound) return;
	isExportFolderFound = found;
	refresh();
}

async function exportMacros() {
	if (macros.length === 0) throw new Error("There are no macros to export yet.");
	const folder = exportFolder(settings);
	isExportFolderFound = !settings.exportFolder || folder === settings.exportFolder;
	const path = await whileInDialog(() =>
		chooseSaveFile({ title: "Export macros", folder, fileName: "EvoKey macros.json" }),
	);
	if (!path) return;
	try {
		writeExport(path, macros);
	} catch (error) {
		console.error("Export failed:", error);
		throw new Error("Windows didn't let EvoKey save there. Try another folder.");
	}
	lastExport = path;
	const count = macros.length === 1 ? "1 macro" : `${macros.length} macros`;
	return `Exported ${count} to "${basename(path)}" in ${basename(dirname(path)) || dirname(path)}.`;
}

function cleanOpenShortcut(names: string[]) {
	const keys = sortCombo(names);
	if (keys.length === 0) return keys;
	const problem = triggerProblem(keys);
	if (problem) throw new Error(problem);
	const shortcut = comboText(keys);
	const same = macros.find(({ trigger }) => isSameCombo(trigger, keys));
	if (same) throw new Error(`"${same.name}" already uses ${shortcut}. Pick another shortcut.`);
	const presser = macros.find((macro) => pressedBy(macro).some((pressed) => isSameCombo(pressed, keys)));
	if (presser) throw new Error(`"${presser.name}" has a step that presses ${shortcut}. Pick another shortcut.`);
	if (!isSameCombo(keys, settings.openShortcut) && !isTriggerFree(keys))
		throw new Error(`Windows or another app already uses ${shortcut}. Pick another shortcut.`);
	return keys;
}

function changeSettings(changes: Partial<Settings>) {
	if (typeof changes.startWithWindows === "boolean") {
		if (!setStartWithWindows(appName, changes.startWithWindows))
			throw new Error("Windows didn't allow that change.");
		startWithWindows = changes.startWithWindows;
	}
	if (typeof changes.paused === "boolean") settings.paused = changes.paused;
	if (typeof changes.keepRunning === "boolean") settings.keepRunning = changes.keepRunning;
	if (typeof changes.exportFolder === "string") {
		if (changes.exportFolder && !isFolder(changes.exportFolder))
			throw new Error("That folder couldn't be found. Choose another one.");
		settings.exportFolder = changes.exportFolder;
		isExportFolderFound = true;
	}
	if (changes.trayHintShown === true) settings.trayHintShown = true;
	if (Array.isArray(changes.openShortcut)) settings.openShortcut = cleanOpenShortcut(changes.openShortcut);
	if (typeof changes.checkForUpdates === "boolean") {
		settings.checkForUpdates = changes.checkForUpdates;
		void checkForUpdatesNow();
	}
	if (typeof changes.skippedUpdate === "string") settings.skippedUpdate = changes.skippedUpdate;
	if (typeof changes.theme === "string") {
		if (!Object.hasOwn(themeNames, changes.theme)) throw new Error("EvoKey doesn't have that theme.");
		settings.theme = changes.theme;
	}
	if (typeof changes.color === "string") {
		if (!isColor(changes.color)) throw new Error("EvoKey couldn't use that color.");
		settings.color = changes.color.toLowerCase();
	}
	if (typeof changes.zoom === "number") {
		if (!(changes.zoom >= MIN_ZOOM && changes.zoom <= MAX_ZOOM)) throw new Error("That size isn't available.");
		settings.zoom = cleanZoom(changes.zoom);
	}
	void checkExportFolder();
	try {
		saveSettings(settings);
	} catch (error) {
		console.error("Could not save settings:", error);
		throw new Error("EvoKey couldn't save this change, so it only lasts until EvoKey closes.");
	} finally {
		refresh();
	}
}

// Saved a moment later, since the pop-up sends every change while the user types.
function keepDraft(changed: unknown) {
	draft = cleanDraft(changed);
	clearTimeout(draftTimer);
	draftTimer = setTimeout(saveDraftNow, 1000);
}

function saveDraftNow() {
	clearTimeout(draftTimer);
	draftTimer = undefined;
	try {
		saveDraft(draft);
	} catch (error) {
		console.error("Could not save the unsaved macro:", error);
	}
}

async function readNewestVersion() {
	updateCheckedAt = Date.now();
	newestVersion = await findNewestVersion();
	refresh();
}

// At the start and once a day after that. Without internet, it tries again an hour later.
async function checkForUpdatesNow() {
	if (!settings.checkForUpdates || Date.now() - updateCheckedAt < UPDATE_EVERY_MS) return;
	try {
		await readNewestVersion();
	} catch (error) {
		updateCheckedAt = 0;
		console.error("Could not check for a new version:", error);
	}
}

async function checkForUpdates() {
	try {
		await readNewestVersion();
	} catch (error) {
		console.error("Could not check for a new version:", error);
		throw new Error("EvoKey couldn't reach GitHub. Check your internet connection and try again.");
	}
	return newVersion() ? `EvoKey ${newVersion()} is out.` : "You have the newest version.";
}

function openLink(link: unknown) {
	const url = Object.hasOwn(updateLinks, String(link)) && updateLinks[link as keyof typeof updateLinks];
	if (!url || !openTarget(url, "", false)) throw new Error("EvoKey couldn't open your web browser.");
	if (link === "download") return "Your browser is downloading it. When it's done, open the file to update.";
}

function hideRestarted() {
	isRestarted = false;
	sendState();
}

function showBackups() {
	mkdirSync(backupFolder, { recursive: true });
	Utils.openPath(backupFolder);
}

function setEditing(editing: boolean) {
	if (isEditing === editing) return;
	isEditing = editing;
	refresh();
}

// Sends problems back to the window as text it can show.
async function attempt(action: () => string | void | Promise<string | void>): Promise<Result> {
	try {
		const message = (await action()) || undefined;
		return { state: getState(), message };
	} catch (error) {
		return { state: getState(), error: (error as Error).message };
	}
}

type Frame = { x: number; y: number; width: number; height: number };

function centeredFrame(): Frame {
	const { workArea, scaleFactor } = Screen.getPrimaryDisplay();
	const width = Math.min(Math.round(WINDOW_WIDTH * scaleFactor), workArea.width);
	const height = Math.min(Math.round(WINDOW_HEIGHT * scaleFactor), workArea.height);
	return {
		width,
		height,
		x: workArea.x + Math.round((workArea.width - width) / 2),
		y: workArea.y + Math.round((workArea.height - height) / 2),
	};
}

// The window opens where it was last, as long as its title bar is still on a
// screen. A monitor may have been unplugged since.
function savedFrame(): Frame | null {
	const frame = settings.window;
	if (!frame || ![frame.x, frame.y, frame.width, frame.height].every(Number.isFinite)) return null;
	if (frame.width < MIN_FRAME || frame.height < MIN_FRAME) return null;
	const isOnScreen = Screen.getAllDisplays().some(
		({ workArea }) =>
			frame.x + TITLE_BAR < workArea.x + workArea.width &&
			frame.x + frame.width - TITLE_BAR > workArea.x &&
			frame.y >= workArea.y - TITLE_BAR / 2 &&
			frame.y + TITLE_BAR / 2 < workArea.y + workArea.height,
	);
	return isOnScreen ? frame : null;
}

let frameTimer: ReturnType<typeof setTimeout> | undefined;

function saveFrame() {
	clearTimeout(frameTimer);
	frameTimer = undefined;
	try {
		saveSettings(settings);
	} catch (error) {
		console.error("Could not save the window's place:", error);
	}
}

// Saved once the window stops moving. A minimized window reports a far-off place.
function rememberFrame({ x, y, width, height }: Frame) {
	if (x <= -30000 || width < MIN_FRAME || height < MIN_FRAME) return;
	settings.window = { x, y, width, height };
	clearTimeout(frameTimer);
	frameTimer = setTimeout(saveFrame, 800);
}

function createWindow() {
	const rpc = BrowserView.defineRPC<AppRPC>({
		handlers: {
			requests: {
				getState,
				saveMacro: ({ macro }) => attempt(() => saveMacro(macro)),
				deleteMacro: ({ id }) => attempt(() => deleteMacro(id)),
				undoDelete: () => attempt(undoDelete),
				moveMacro: ({ id, index }) => attempt(() => moveMacro(id, index)),
				turnOnImported: () => attempt(turnOnImported),
				checkForUpdates: () => attempt(checkForUpdates),
				openLink: ({ link }) => attempt(() => openLink(link)),
				hideRestarted: () => attempt(hideRestarted),
				setMacroEnabled: ({ id, enabled }) => attempt(() => setMacroEnabled(id, enabled === true)),
				keepDraft: ({ draft: changed }) => keepDraft(changed),
				getDraft: (): Draft | null => draft,
				showBackups: () => showBackups(),
				importMacros: ({ text }) => attempt(() => importMacros(text)),
				exportMacros: () => attempt(exportMacros),
				showExport: () => {
					if (lastExport) Utils.showItemInFolder(lastExport);
				},
				changeSettings: (changes) => attempt(() => changeSettings(changes)),
				setEditing: ({ editing }) => setEditing(editing),
				listApps: () => listApps(),
				choosePath: ({ folder, start }) =>
					whileInDialog(() => choosePath(folder, start && isFolder(start) ? start : homedir())),
			},
			messages: {},
		},
	});

	const frame = savedFrame() ?? centeredFrame();
	const window = new BrowserWindow({ title: "EvoKey", url: "views://mainview/index.html", frame, rpc });
	// Electrobun's resize event only has the size of the inside, so the frame is read from Windows.
	window.on("resize", () => rememberFrame(window.getFrame()));
	window.on("move", () => rememberFrame(window.getFrame()));
	fillWindow(window);
	return window;
}

function showWindow() {
	if (mainWindow) {
		if (mainWindow.isMinimized()) mainWindow.unminimize();
		mainWindow.activate();
		return;
	}
	mainWindow = createWindow();
	mainWindow.on("close", handleWindowClosed);
	void checkExportFolder();
}

function openFromShortcut() {
	showWindow();
	if (mainWindow) bringToFront(mainWindow.ptr);
}

// The window explains the tray before it's closed the first time, since Windows
// doesn't show Electrobun's notifications.
function handleWindowClosed() {
	mainWindow = null;
	if (frameTimer) saveFrame();
	if (draftTimer) saveDraftNow();
	setEditing(false);
	if (!settings.keepRunning) quit();
}

function quit() {
	if (draftTimer) saveDraftNow();
	if (frameTimer) saveFrame();
	stopTriggers();
	stopGuard();
	removeTray();
	Utils.quit();
}
