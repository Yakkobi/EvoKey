import { type Pointer, ptr, toArrayBuffer } from "bun:ffi";
import { pressKeys, StepProblem } from "./input";
import { kernel32, user32, wideText } from "./win32";

const UNICODE_TEXT = 13;
const MOVEABLE_MEMORY = 0x0002;
const OPEN_ATTEMPTS = 20;
const OPEN_RETRY_MS = 25;
const COPY_TIMEOUT_MS = 800;
// Time for the other app to read the clipboard before it's put back.
const PASTE_SETTLE_MS = 400;
const MAX_SAVED_BYTES = 256 * 1024 * 1024;

// Formats that hold a drawing handle instead of memory can't be copied byte by byte.
// Windows makes most of them again from the formats that are kept.
const handleFormats = new Set([2, 3, 9, 14, 0x80, 0x82, 0x83, 0x8e]);
const isPrivateFormat = (format: number) => format >= 0x200 && format <= 0x3ff;

let hideFormat = 0;

// Data in this format keeps Windows' clipboard history and clipboard apps from
// recording what EvoKey puts there for a moment.
function hiddenFormat() {
	hideFormat ||= user32!.RegisterClipboardFormatW(
		ptr(wideText("ExcludeClipboardContentFromMonitorProcessing")),
	);
	return hideFormat;
}

export type SavedClipboard = { format: number; bytes: Uint8Array }[];

// Another app can have the clipboard open for a moment, so this tries a few times.
// It has no window, so Windows never sends it clipboard messages it would have to answer.
async function openClipboard() {
	for (let attempt = 0; attempt < OPEN_ATTEMPTS; attempt++) {
		if (user32!.OpenClipboard(null)) return true;
		await Bun.sleep(OPEN_RETRY_MS);
	}
	console.error("The clipboard is busy.");
	return false;
}

async function withClipboard<T>(action: () => T): Promise<T | null> {
	if (!user32 || !(await openClipboard())) return null;
	try {
		return action();
	} finally {
		user32.CloseClipboard();
	}
}

function readMemory(handle: Pointer) {
	const size = Number(kernel32!.GlobalSize(handle));
	const address = kernel32!.GlobalLock(handle);
	if (!address) return null;
	try {
		return new Uint8Array(toArrayBuffer(address, 0, size)).slice();
	} finally {
		kernel32!.GlobalUnlock(handle);
	}
}

// Windows owns the memory once it's on the clipboard, so it's only freed if that fails.
function putOnClipboard(format: number, bytes: Uint8Array) {
	const handle = kernel32!.GlobalAlloc(MOVEABLE_MEMORY, Math.max(bytes.length, 1));
	if (!handle) return false;
	const address = kernel32!.GlobalLock(handle);
	if (!address) {
		kernel32!.GlobalFree(handle);
		return false;
	}
	if (bytes.length > 0) kernel32!.RtlMoveMemory(address, ptr(bytes), bytes.length);
	kernel32!.GlobalUnlock(handle);
	if (user32!.SetClipboardData(format, handle)) return true;
	kernel32!.GlobalFree(handle);
	return false;
}

function fill(items: SavedClipboard, isHidden = true) {
	user32!.EmptyClipboard();
	for (const { format, bytes } of items) putOnClipboard(format, bytes);
	if (isHidden) putOnClipboard(hiddenFormat(), new Uint8Array(4));
}

function textBytes(text: string) {
	return new Uint8Array(wideText(text.replace(/\r?\n/g, "\r\n")).buffer);
}

export function clipboardVersion() {
	return user32?.GetClipboardSequenceNumber() ?? 0;
}

// Keeps a copy of everything on the clipboard, so it can be put back later.
export function saveClipboard() {
	return withClipboard(() => {
		const items: SavedClipboard = [];
		let total = 0;
		for (let format = user32!.EnumClipboardFormats(0); format; format = user32!.EnumClipboardFormats(format)) {
			if (handleFormats.has(format) || isPrivateFormat(format)) continue;
			const handle = user32!.GetClipboardData(format);
			const bytes = handle ? readMemory(handle) : null;
			if (!bytes) continue;
			total += bytes.length;
			if (total > MAX_SAVED_BYTES) break;
			items.push({ format, bytes });
		}
		return items;
	});
}

export async function restoreClipboard(saved: SavedClipboard | null) {
	if (saved) await withClipboard(() => fill(saved));
}

// Hidden text is only there for a moment. Text the user asked to copy isn't hidden.
export async function writeText(text: string, isHidden = true) {
	const written = await withClipboard(() => {
		fill([{ format: UNICODE_TEXT, bytes: textBytes(text) }], isHidden);
		return true;
	});
	return written === true;
}

export function readText() {
	return withClipboard(() => {
		const handle = user32!.GetClipboardData(UNICODE_TEXT);
		const bytes = handle ? readMemory(handle) : null;
		if (!bytes) return null;
		const text = Buffer.from(bytes.buffer).toString("utf16le");
		const end = text.indexOf("\0");
		return end === -1 ? text : text.slice(0, end);
	});
}

// Presses keys that make the app change the clipboard, such as Ctrl + C, and waits
// until it has. Returns false if nothing changed in time.
export async function pressAndWaitForClipboard(keys: string[]) {
	const before = clipboardVersion();
	pressKeys(keys);
	const deadline = Date.now() + COPY_TIMEOUT_MS;
	while (Date.now() < deadline) {
		await Bun.sleep(20);
		if (clipboardVersion() !== before) {
			// Some apps add more formats right after the first one.
			await Bun.sleep(30);
			return true;
		}
	}
	return false;
}

// Copies the selected text and puts the clipboard back the way it was.
export async function copySelection() {
	const saved = await saveClipboard();
	if (!(await pressAndWaitForClipboard(["Ctrl", "C"]))) return null;
	const text = await readText();
	await restoreClipboard(saved);
	return text;
}

// Pastes text with Ctrl + V, then puts back what was on the clipboard, unless
// something else changed the clipboard in the meantime.
export async function pasteText(text: string) {
	const saved = await saveClipboard();
	if (!(await writeText(text)))
		throw new StepProblem("Another app was using the clipboard, so EvoKey couldn't paste. Try again.");
	const ours = clipboardVersion();
	pressKeys(["Ctrl", "V"]);
	await Bun.sleep(PASTE_SETTLE_MS);
	if (clipboardVersion() === ours) await restoreClipboard(saved);
}

// Returns false if there's no text on the clipboard.
export async function pastePlainText() {
	const text = await readText();
	if (!text) return false;
	await pasteText(text);
	return true;
}

// Returns false if no text could be copied.
export async function changeSelection(change: (text: string) => string) {
	const text = await copySelection();
	if (!text) return false;
	await pasteText(change(text));
	return true;
}
