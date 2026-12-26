import { comboText } from "../shared/keys.js";
import { findPlaceholders, replacePlaceholders } from "../shared/placeholders.js";
import { changeText, formatDate, searchUrl, textsToFill } from "../shared/steps.js";
import type { Macro, Step } from "../shared/types";
import { ask } from "./ask";
import {
	changeSelection,
	copySelection,
	pastePlainText,
	pasteText,
	pressAndWaitForClipboard,
	readText,
	writeText,
} from "./clipboard";
import { isHeld, pressKeys, StepProblem, typeText, useMouse, waitForRelease } from "./input";
import { openApp, openTarget } from "./open";
import { runScript } from "./scripts";
import { runSystemAction } from "./system";
import { isWindows } from "./win32";

const STEP_DELAY_MS = 50;
const WAIT_CHECK_MS = 100;
// Shortcut presses this soon after a macro starts are still from starting it.
const STOP_GRACE_MS = 250;
const KEY_CHECK_MS = 10;
// While a key is held, Windows repeats it at least this often, even at its slowest setting.
const LONGEST_REPEAT_MS = 1300;

const notSelected = "No text was selected, or the app didn't let EvoKey copy it.";

// What one run of a macro remembers. Macros it runs as a step share it.
type Run = {
	answers: Map<string, string>;
	// What the last script or command printed.
	result: string;
	// The macros running right now, from the first to the innermost.
	macros: string[];
};

// Says which step went wrong, once the steps are inside each other.
class StepFailure extends Error {
	constructor(
		readonly index: number,
		readonly count: number,
		readonly reason: string,
	) {
		super(reason);
	}
}

let findMacro = (_id: string): Macro | undefined => undefined;
let findStartedBy = (_keys: string[]): Macro | undefined => undefined;

// startedBy finds the macro that's on and has these keys as its shortcut.
export function findMacrosWith(find: typeof findMacro, startedBy: typeof findStartedBy) {
	findMacro = find;
	findStartedBy = startedBy;
}

// Whether running one macro also runs the other, directly or through more macros.
export function runsMacro(id: string, otherId: string, seen = new Set<string>()): boolean {
	if (seen.has(id)) return false;
	seen.add(id);
	const steps = findMacro(id)?.steps ?? [];
	return steps.some((step) => step.type === "macro" && (step.id === otherId || runsMacro(step.id, otherId, seen)));
}

const mediaKeys: Record<string, string> = {
	playPause: "Play/Pause",
	next: "Next Track",
	previous: "Previous Track",
	volumeUp: "Volume Up",
	volumeDown: "Volume Down",
	mute: "Volume Mute",
};

function check(isDone: boolean, problem: string) {
	if (!isDone) throw new StepProblem(problem);
}

async function useClipboard(action: string) {
	if (action === "copy") check(await pressAndWaitForClipboard(["Ctrl", "C"]), "Nothing was copied. Select some text first.");
	else if (action === "cut") check(await pressAndWaitForClipboard(["Ctrl", "X"]), "Nothing was cut. Select some text first.");
	else if (action === "paste") pressKeys(["Ctrl", "V"]);
	else check(await pastePlainText(), "There was no text on the clipboard to paste.");
}

// Every question a macro asks, so they can all be asked before it starts.
function findQuestions(steps: Step[], seen = new Set<string>()): string[] {
	const questions = steps.flatMap((step) => {
		if (step.type === "macro") {
			if (seen.has(step.id)) return [];
			seen.add(step.id);
			return findQuestions(findMacro(step.id)?.steps ?? [], seen);
		}
		return textsToFill(step).flatMap((text) =>
			findPlaceholders(text).flatMap((found) => (found.name === "ask" ? [found.question!] : [])),
		);
	});
	return [...new Set(questions)];
}

async function fill(text: string, run: Run, change = (value: string) => value) {
	const names = new Set(findPlaceholders(text).map(({ name }) => name));
	const values: Record<string, string> = { result: run.result };
	if (names.has("clipboard")) {
		values["clipboard"] = (await readText()) ?? "";
		check(values["clipboard"] !== "", "There was no text on the clipboard to use.");
	}
	if (names.has("selected")) {
		values["selected"] = (await copySelection()) ?? "";
		check(values["selected"] !== "", notSelected);
	}
	return replacePlaceholders(text, ({ name, format, question }) =>
		change(
			name === "date"
				? formatDate(format!)
				: name === "ask"
					? (run.answers.get(question!) ?? "")
					: (values[name] ?? ""),
		),
	);
}

async function enterText(text: string, how: "paste" | "type") {
	if (how === "type") return typeText(text, () => isStopping);
	return pasteText(text);
}

// The app never gets keys that start a macro. Saving a macro refuses those, but one
// that was imported can still have them.
function pressForApp(keys: string[]) {
	const other = findStartedBy(keys);
	if (other) throw new StepProblem(`${comboText(keys)} starts "${other.name}", so it can't be pressed here. Pick other keys.`);
	pressKeys(keys);
}

async function useScript(step: Extract<Step, { type: "script" | "command" }>, run: Run) {
	const printed = await runScript(step, await fill(step.input, run), () => isStopping);
	if (printed === null || isStopping) return;
	run.result = printed;
	if (step.then === "wait") return;
	check(printed !== "", `The ${step.type} worked, but it didn't print anything.`);
	if (step.then === "paste") return enterText(printed, "paste");
	check(await writeText(printed, false), "Another app was using the clipboard, so EvoKey couldn't copy. Try again.");
}

// A macro that's turned off isn't run by others either. Imported macros that can
// start programs arrive turned off, and this keeps them from starting that way.
async function runOtherMacro({ id, name }: { id: string; name: string }, run: Run) {
	const macro = findMacro(id);
	if (!macro) throw new StepProblem(`The macro "${name}" isn't there anymore.`);
	if (!macro.enabled) throw new StepProblem(`The macro "${macro.name}" is turned off.`);
	if (run.macros.includes(id)) throw new StepProblem(`"${macro.name}" would run itself again, without an end.`);
	run.macros.push(id);
	try {
		await runSteps(macro.steps, 0, macro.steps.length, run);
	} catch (error) {
		if (!(error instanceof StepFailure)) throw error;
		throw new StepProblem(`In "${macro.name}", step ${error.index + 1}: ${error.reason}`);
	} finally {
		run.macros.pop();
	}
}

async function runSteps(steps: Step[], start: number, end: number, run: Run) {
	for (let index = start; index < end && !isStopping; index++) {
		const step = steps[index]!;
		if (step.type === "repeat") {
			// The steps above have already run once.
			const from = step.last === 0 ? 0 : Math.max(0, index - step.last);
			for (let time = 1; !isStopping && (step.times === 0 || time < step.times); time++) {
				await runSteps(steps, from, index, run);
				await Bun.sleep(0);
			}
			continue;
		}
		try {
			await runStep(step, run);
		} catch (error) {
			if (!(error instanceof StepProblem)) console.error("A macro step failed:", error);
			const reason = error instanceof StepProblem ? error.message : "Something went wrong in this step.";
			throw new StepFailure(index, steps.length, reason);
		}
		await Bun.sleep(STEP_DELAY_MS);
	}
}

async function runStep(step: Exclude<Step, { type: "repeat" }>, run: Run) {
	switch (step.type) {
		case "keys":
			return pressForApp(step.keys);
		case "text":
			return enterText(step.fill ? await fill(step.text, run) : step.text, step.how);
		case "date":
			return typeText(formatDate(step.format));
		case "clipboard":
			return useClipboard(step.action);
		case "change":
			return check(await changeSelection((text) => changeText(step.change, text)), notSelected);
		case "search":
			return check(
				openTarget(searchUrl(step.site, (await copySelection()) ?? "")),
				"EvoKey couldn't open your web browser.",
			);
		case "app":
			return check(
				openApp(step.target),
				`EvoKey couldn't open ${step.name || "the app"}. It may have been uninstalled or moved.`,
			);
		case "website": {
			const url = await fill(step.url, run, (value) => encodeURIComponent(value.trim().toWellFormed()));
			return check(openTarget(url, "", false), `EvoKey couldn't open ${step.url}.`);
		}
		case "file":
			return check(
				openTarget(step.path),
				`EvoKey couldn't open ${step.path}. It may have been moved, renamed or deleted.`,
			);
		case "media":
			return pressKeys([mediaKeys[step.action]!]);
		case "system":
			return runSystemAction(step.action);
		case "mouse":
			return useMouse(step.action);
		case "wait":
			return waitUnlessStopped(step.seconds * 1000);
		case "macro":
			return runOtherMacro(step, run);
		case "script":
		case "command":
			return useScript(step, run);
	}
}

let isRunning = false;
let isStopping = false;
let canStopAt = Infinity;
// The macros running right now, from the first to the innermost.
let running: string[] = [];

export type RunResult = { id: string; problem: string; isFinished: boolean };
let reportResult = (_result: RunResult) => {};

// Tells the main process how each run went, so a macro that stops partway can say why.
export function whenMacroEnds(listener: (result: RunResult) => void) {
	reportResult = listener;
}

async function waitUnlessStopped(milliseconds: number) {
	const end = Date.now() + milliseconds;
	while (!isStopping && Date.now() < end) await Bun.sleep(Math.min(WAIT_CHECK_MS, end - Date.now()));
}

// Stops the macro that's running, such as in a long wait or a repeat without an end.
// With an id, only if it's that macro or one that runs it.
export function stopMacro(id?: string) {
	if (isRunning && (!id || running.includes(id))) isStopping = true;
}

let heldKey = "";
let lastPressAt = 0;

async function watchKey(key: string) {
	heldKey = key;
	// Without repeats, the key was let go where Windows doesn't tell apps, such as on
	// the lock screen.
	while (heldKey === key && isHeld(key) && Date.now() - lastPressAt < LONGEST_REPEAT_MS)
		await Bun.sleep(KEY_CHECK_MS);
	if (heldKey === key) heldKey = "";
}

// Whether Windows is repeating a shortcut because its key is still held down. Only the
// first press should count, or holding F8 would stop its macro and start it again.
function isRepeat(trigger: string[]) {
	const key = trigger.at(-1)!;
	lastPressAt = Date.now();
	if (key === heldKey) return true;
	void watchKey(key);
	return false;
}

function describeProblem(error: unknown) {
	if (error instanceof StepFailure && error.count > 1)
		return `Last time, it stopped at step ${error.index + 1}. ${error.reason}`;
	if (error instanceof StepFailure || error instanceof StepProblem)
		return `Last time, it didn't work. ${error.message}`;
	console.error("A macro failed:", error);
	return "Last time, it didn't work. Something went wrong.";
}

export async function runMacro({ id, name, trigger, steps }: Macro) {
	if (!isWindows || isRepeat(trigger)) return;
	// Pressing a shortcut while a macro runs stops it, instead of starting another.
	// That also stops macros from setting each other off in a loop.
	if (isRunning) {
		if (Date.now() >= canStopAt) stopMacro();
		return;
	}
	isRunning = true;
	isStopping = false;
	canStopAt = Infinity;
	running = [id];
	try {
		await waitForRelease(trigger);
		canStopAt = Date.now() + STOP_GRACE_MS;
		const questions = findQuestions(steps, new Set([id]));
		const answers = questions.length > 0 ? await ask(name, questions, () => isStopping) : [];
		// Cancelled, so nothing should happen.
		if (!answers) return reportResult({ id, problem: "", isFinished: false });
		const run: Run = {
			answers: new Map(questions.map((question, index) => [question, answers[index] ?? ""])),
			result: "",
			macros: running,
		};
		await runSteps(steps, 0, steps.length, run);
		reportResult({ id, problem: "", isFinished: !isStopping });
	} catch (error) {
		reportResult({ id, problem: describeProblem(error), isFinished: false });
	} finally {
		isRunning = false;
		canStopAt = Infinity;
	}
}
