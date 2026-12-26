import { ptr } from "bun:ffi";
import { isModifier, keyCodes } from "../shared/keys.js";
import { user32 } from "./win32";

const INPUT_SIZE = 40;
const INPUT_MOUSE = 0;
const INPUT_KEYBOARD = 1;
const KEY_IS_EXTENDED = 0x0001;
const KEY_UP = 0x0002;
const KEY_IS_CHARACTER = 0x0004;
const MOUSE_WHEEL = 0x0800;
const WHEEL_NOTCH = 120;
const UNUSED_KEY = 0xe8;
const RELEASE_TIMEOUT_MS = 1000;
const CHARACTERS_AT_ONCE = 16;
const TYPING_PAUSE_MS = 10;

// A reason a step couldn't do its job, in words the user can read.
export class StepProblem extends Error {}

export type Input =
	| { kind: "key"; code: number; up: boolean }
	| { kind: "character"; unit: number; up: boolean }
	| { kind: "mouse"; flags: number; wheel?: number };

const extendedKeys = new Set(
	[
		...["Win", "Insert", "Delete", "Home", "End", "Page Up", "Page Down"],
		...["Up", "Down", "Left", "Right", "Print Screen", "Num /"],
		...["Play/Pause", "Next Track", "Previous Track"],
		...["Volume Up", "Volume Down", "Volume Mute"],
	].map(keyCode),
);

// Down and up flags for each mouse button.
const buttons = {
	left: [0x0002, 0x0004],
	right: [0x0008, 0x0010],
	middle: [0x0020, 0x0040],
} as const;

function keyCode(name: string) {
	return (keyCodes as Record<string, number>)[name]!;
}

export function comboInputs(names: string[]): Input[] {
	const codes = names.map(keyCode);
	return [
		...codes.map((code) => ({ kind: "key" as const, code, up: false })),
		...codes.toReversed().map((code) => ({ kind: "key" as const, code, up: true })),
	];
}

// Line breaks and tabs are pressed as keys. Everything else is sent as a character,
// so it comes out right whatever the keyboard layout.
export function textInputs(text: string): Input[] {
	const inputs: Input[] = [];
	const lines = text.replace(/\r\n?/g, "\n");
	for (let index = 0; index < lines.length; index++) {
		const unit = lines.charCodeAt(index);
		if (unit === 10) inputs.push(...comboInputs(["Enter"]));
		else if (unit === 9) inputs.push(...comboInputs(["Tab"]));
		else inputs.push({ kind: "character", unit, up: false }, { kind: "character", unit, up: true });
	}
	return inputs;
}

function clickInputs(button: keyof typeof buttons): Input[] {
	const [down, up] = buttons[button];
	return [
		{ kind: "mouse", flags: down },
		{ kind: "mouse", flags: up },
	];
}

// Lays the inputs out as an array of Win32 INPUT structs (64-bit layout).
export function inputBuffer(inputs: Input[]) {
	const view = new DataView(new ArrayBuffer(INPUT_SIZE * inputs.length));
	inputs.forEach((input, index) => {
		const start = INPUT_SIZE * index;
		if (input.kind === "mouse") {
			view.setUint32(start, INPUT_MOUSE, true);
			view.setInt32(start + 16, input.wheel ?? 0, true);
			view.setUint32(start + 20, input.flags, true);
			return;
		}
		const upFlag = input.up ? KEY_UP : 0;
		view.setUint32(start, INPUT_KEYBOARD, true);
		if (input.kind === "character") {
			view.setUint16(start + 10, input.unit, true);
			view.setUint32(start + 12, KEY_IS_CHARACTER | upFlag, true);
		} else {
			const extendedFlag = extendedKeys.has(input.code) ? KEY_IS_EXTENDED : 0;
			view.setUint16(start + 8, input.code, true);
			view.setUint16(start + 10, user32?.MapVirtualKeyW(input.code, 0) ?? 0, true);
			view.setUint32(start + 12, extendedFlag | upFlag, true);
		}
	});
	return new Uint8Array(view.buffer);
}

function send(inputs: Input[]) {
	if (!user32 || inputs.length === 0) return;
	const sent = user32.SendInput(inputs.length, ptr(inputBuffer(inputs)), INPUT_SIZE);
	if (sent !== inputs.length)
		throw new StepProblem(
			"Windows didn't let EvoKey press keys there. Apps that run as administrator block it.",
		);
}

export function pressKeys(names: string[]) {
	send(comboInputs(names));
}

// Sends a few characters at a time, so slower apps don't miss any.
export async function typeText(text: string, shouldStop = () => false) {
	const inputs = textInputs(text);
	for (let start = 0; start < inputs.length; start += CHARACTERS_AT_ONCE * 2) {
		if (shouldStop()) return;
		send(inputs.slice(start, start + CHARACTERS_AT_ONCE * 2));
		await Bun.sleep(TYPING_PAUSE_MS);
	}
}

export function useMouse(action: string) {
	if (action === "scrollUp") send([{ kind: "mouse", flags: MOUSE_WHEEL, wheel: WHEEL_NOTCH }]);
	else if (action === "scrollDown") send([{ kind: "mouse", flags: MOUSE_WHEEL, wheel: -WHEEL_NOTCH }]);
	else if (action === "double") send([...clickInputs("left"), ...clickInputs("left")]);
	else if (action === "left" || action === "right" || action === "middle") send(clickInputs(action));
}

function heldCodes(names: string[]) {
	const codes = names.map(keyCode);
	if (names.includes("Win")) codes.push(92);
	return codes.filter((code) => user32!.GetAsyncKeyState(code) < 0);
}

export function isHeld(name: string) {
	return user32 !== null && heldCodes([name]).length > 0;
}

// Keys still held from the shortcut would mix with the macro's keys.
export async function waitForRelease(trigger: string[]) {
	if (!user32) return;
	const modifiers = [...new Set([...trigger.filter(isModifier), "Ctrl", "Alt", "Shift", "Win"])];
	if (trigger.includes("Alt") || trigger.includes("Win")) {
		// Letting go of Alt or Win on its own would open a menu in the other app.
		send([
			{ kind: "key", code: UNUSED_KEY, up: false },
			{ kind: "key", code: UNUSED_KEY, up: true },
		]);
	}
	const deadline = Date.now() + RELEASE_TIMEOUT_MS;
	while (heldCodes(modifiers).length > 0 && Date.now() < deadline) {
		await Bun.sleep(10);
	}
	send(heldCodes(modifiers).map((code) => ({ kind: "key" as const, code, up: true })));
}
