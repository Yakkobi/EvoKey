import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Utils } from "electrobun/bun";
import { downloadsFolder } from "./dialogs";
import { sortCombo, triggerProblem } from "../shared/keys.js";
import { DEFAULT_COLOR } from "../shared/look.js";
import { cleanStep, MAX_STEPS, placeProblem, stepTypes } from "../shared/steps.js";
import type { Draft, Macro, Step } from "../shared/types";

const FILE_VERSION = 2;
const MAX_NAME_LENGTH = 40;
const folder = Utils.paths.userData;
const macrosPath = join(folder, "macros.json");
const settingsPath = join(folder, "settings.json");
const draftPath = join(folder, "unsaved-macro.json");
export const backupFolder = join(folder, "backups");
const BACKUPS_KEPT = 10;
const MAX_DRAFT_LENGTH = 500_000;
const RENAME_ATTEMPTS = 6;
const RENAME_RETRY_MS = 50;

export type SavedSettings = {
	paused: boolean;
	keepRunning: boolean;
	trayHintShown: boolean;
	// Where the Save As dialog starts when exporting. Empty means Downloads.
	exportFolder: string;
	theme: string;
	color: string;
	zoom: number;
	// Opens EvoKey from any app. Empty means there is none.
	openShortcut: string[];
	checkForUpdates: boolean;
	// The new version the user chose to leave for later.
	skippedUpdate: string;
	// Where the window was last, so it opens there again.
	window: { x: number; y: number; width: number; height: number } | null;
};

const defaultSettings: SavedSettings = {
	paused: false,
	keepRunning: true,
	trayHintShown: false,
	exportFolder: "",
	theme: "black",
	color: DEFAULT_COLOR,
	zoom: 1,
	openShortcut: [],
	checkForUpdates: true,
	skippedUpdate: "",
	window: null,
};

// Writes to a second file first, so a crash can't leave a half-written one.
function writeJson(path: string, data: unknown) {
	mkdirSync(folder, { recursive: true });
	writeFileSync(`${path}.tmp`, JSON.stringify(data, null, 2));
	for (let attempt = 1; ; attempt++) {
		try {
			return renameSync(`${path}.tmp`, path);
		} catch (error) {
			// Antivirus and backup programs can have the old file open for a moment.
			if (attempt === RENAME_ATTEMPTS) throw error;
			Bun.sleepSync(RENAME_RETRY_MS);
		}
	}
}

// Turns untrusted data into a macro, or throws an error the user can read.
export function parseMacro(data: any): Macro {
	const name = String(data?.name ?? "")
		.trim()
		.slice(0, MAX_NAME_LENGTH);
	if (!name) throw new Error("Give your macro a name.");

	const trigger = sortCombo(Array.isArray(data.trigger) ? data.trigger : []);
	const problem = triggerProblem(trigger);
	if (problem) throw new Error(`Shortcut: ${problem}`);

	if (!Array.isArray(data.steps) || data.steps.length === 0)
		throw new Error("Add at least one step, so EvoKey knows what to do.");
	if (data.steps.length > MAX_STEPS)
		throw new Error(`A macro can have up to ${MAX_STEPS} steps.`);
	const steps = data.steps.map((step: unknown, index: number) => {
		try {
			const cleaned = cleanStep(step);
			const problem = placeProblem(data.steps.with(index, cleaned), index);
			if (problem) throw new Error(problem);
			return cleaned;
		} catch (error) {
			const label = stepTypes[(step as Step)?.type]?.label;
			const which = label ? `Step ${index + 1} (${label})` : `Step ${index + 1}`;
			throw new Error(`${which}: ${(error as Error).message}`);
		}
	}) as Step[];

	if (steps.some((step) => step.type === "keys" && isSameCombo(step.keys, trigger)))
		throw new Error("A step can't press the same keys as the shortcut.");

	const id = typeof data.id === "string" && data.id ? data.id : crypto.randomUUID();
	const enabled = data.enabled !== false;
	const macro: Macro = { id, name, trigger, steps, enabled };
	if (!enabled && data.needsCheck === true) macro.needsCheck = true;
	return macro;
}

export function isSameCombo(a: string[], b: string[]) {
	return a.join() === b.join();
}

// Keeps every macro it can read. One it can't read doesn't hide the others.
export function readMacroFile(text: string) {
	// Some editors put an invisible mark at the start of a file.
	const data = JSON.parse(text.replace(/^\uFEFF/, ""));
	if (!Array.isArray(data?.macros)) throw new Error("No macros in this file.");
	const macros: Macro[] = [];
	const problems: string[] = [];
	for (const item of data.macros) {
		try {
			const macro = parseMacro(item);
			// Two macros with one id would be edited and deleted together.
			if (macros.some(({ id }) => id === macro.id)) macro.id = crypto.randomUUID();
			macros.push(macro);
		} catch (error) {
			const name = typeof item?.name === "string" && item.name.trim() ? `"${item.name.trim()}"` : "A macro";
			problems.push(`${name}: ${(error as Error).message}`);
		}
	}
	return { macros, problems };
}

export function macroFileText(macros: Macro[]) {
	return JSON.stringify({ version: FILE_VERSION, macros }, null, 2);
}

// Saving later would replace macros that were left out, so the file is copied first.
function keepCopy() {
	const copyPath = join(folder, `macros-damaged-${Date.now()}.json`);
	try {
		copyFileSync(macrosPath, copyPath);
		return ` A copy of the file was kept at ${copyPath}`;
	} catch (error) {
		console.error("Could not copy macros.json:", error);
		return "";
	}
}

export function loadMacros(): { macros: Macro[]; notice: string } {
	if (!existsSync(macrosPath)) return { macros: [], notice: "" };
	try {
		const { macros, problems } = readMacroFile(readFileSync(macrosPath, "utf8"));
		if (problems.length === 0) return { macros, notice: "" };
		console.error("Left out of macros.json:", problems);
		const count = problems.length === 1 ? "1 saved macro" : `${problems.length} saved macros`;
		return { macros, notice: `${count} couldn't be loaded. ${problems[0]}${keepCopy()}` };
	} catch (error) {
		console.error("Could not read macros.json:", error);
		return { macros: [], notice: `Your saved macros couldn't be read.${keepCopy()}` };
	}
}

// Before the first change of each day, the macros as they were are copied to the
// backups folder. The newest few are kept.
function backUpMacros() {
	try {
		if (!existsSync(macrosPath)) return;
		const date = new Date();
		const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
			.map((part) => String(part).padStart(2, "0"))
			.join("-");
		const backupPath = join(backupFolder, `macros-${day}.json`);
		if (existsSync(backupPath)) return;
		mkdirSync(backupFolder, { recursive: true });
		copyFileSync(macrosPath, backupPath);
		const backups = readdirSync(backupFolder)
			.filter((name) => /^macros-\d{4}-\d{2}-\d{2}\.json$/.test(name))
			.sort();
		for (const old of backups.slice(0, -BACKUPS_KEPT)) rmSync(join(backupFolder, old));
	} catch (error) {
		console.error("Could not back up macros.json:", error);
	}
}

export function saveMacros(macros: Macro[]) {
	backUpMacros();
	try {
		writeJson(macrosPath, { version: FILE_VERSION, macros });
	} catch (error) {
		console.error("Could not save macros.json:", error);
		throw new Error("EvoKey couldn't save that. Your disk may be full, or another app is using the file. Try again.");
	}
}

// Changes in the macro pop-up are kept here until they're saved or thrown away,
// so closing the window or quitting doesn't lose them.
export function cleanDraft(data: any): Draft | null {
	if (!data || typeof data !== "object" || !Array.isArray(data.steps) || !Array.isArray(data.trigger))
		return null;
	if (JSON.stringify(data).length > MAX_DRAFT_LENGTH) return null;
	return {
		id: typeof data.id === "string" ? data.id : undefined,
		name: typeof data.name === "string" ? data.name : "",
		trigger: data.trigger.filter((key: unknown) => typeof key === "string"),
		steps: data.steps.filter((step: any) => Object.hasOwn(stepTypes, step?.type)),
	};
}

export function loadDraft() {
	try {
		return existsSync(draftPath) ? cleanDraft(JSON.parse(readFileSync(draftPath, "utf8"))) : null;
	} catch (error) {
		console.error("Could not read the unsaved macro:", error);
		return null;
	}
}

export function saveDraft(draft: Draft | null) {
	if (draft) writeJson(draftPath, draft);
	else rmSync(draftPath, { force: true });
}

// Keeps only values of the right type, so a damaged file can't break anything.
export function loadSettings(): SavedSettings {
	const settings: Record<string, unknown> = { ...defaultSettings };
	try {
		const saved = JSON.parse(readFileSync(settingsPath, "utf8"));
		for (const [key, value] of Object.entries(defaultSettings))
			if (typeof saved?.[key] === typeof value) settings[key] = saved[key];
	} catch {}
	const openShortcut = sortCombo(Array.isArray(settings["openShortcut"]) ? settings["openShortcut"] : []);
	settings["openShortcut"] = triggerProblem(openShortcut) ? [] : openShortcut;
	return settings as SavedSettings;
}

export function saveSettings(settings: SavedSettings) {
	writeJson(settingsPath, settings);
}

export function isFolder(path: string) {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

// Falls back to Downloads if the chosen folder was deleted or its drive is gone.
export function exportFolder(settings: SavedSettings) {
	return settings.exportFolder && isFolder(settings.exportFolder)
		? settings.exportFolder
		: downloadsFolder();
}

export function writeExport(path: string, macros: Macro[]) {
	writeFileSync(path, macroFileText(macros));
}
