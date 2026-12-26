import { dlopen } from "bun:ffi";

export const isWindows = process.platform === "win32";

// Each is null on other systems, so callers can check before they call Windows.
export const user32 = isWindows
	? dlopen("user32.dll", {
			SetProcessDpiAwarenessContext: { args: ["i64"], returns: "bool" },
			SendInput: { args: ["u32", "ptr", "i32"], returns: "u32" },
			GetAsyncKeyState: { args: ["i32"], returns: "i16" },
			MapVirtualKeyW: { args: ["u32", "u32"], returns: "u32" },
			OpenClipboard: { args: ["ptr"], returns: "bool" },
			CloseClipboard: { args: [], returns: "bool" },
			EmptyClipboard: { args: [], returns: "bool" },
			GetClipboardData: { args: ["u32"], returns: "ptr" },
			SetClipboardData: { args: ["u32", "ptr"], returns: "ptr" },
			EnumClipboardFormats: { args: ["u32"], returns: "u32" },
			GetClipboardSequenceNumber: { args: [], returns: "u32" },
			RegisterClipboardFormatW: { args: ["ptr"], returns: "u32" },
			GetForegroundWindow: { args: [], returns: "ptr" },
			FindWindowW: { args: ["ptr", "ptr"], returns: "ptr" },
			GetClassNameW: { args: ["ptr", "ptr", "i32"], returns: "i32" },
			ShowWindowAsync: { args: ["ptr", "i32"], returns: "bool" },
			IsZoomed: { args: ["ptr"], returns: "bool" },
			PostMessageW: { args: ["ptr", "u32", "u64", "i64"], returns: "bool" },
			LockWorkStation: { args: [], returns: "bool" },
			SetForegroundWindow: { args: ["ptr"], returns: "bool" },
			GetWindowThreadProcessId: { args: ["ptr", "ptr"], returns: "u32" },
			AttachThreadInput: { args: ["u32", "u32", "bool"], returns: "bool" },
		}).symbols
	: null;

export const kernel32 = isWindows
	? dlopen("kernel32.dll", {
			GlobalAlloc: { args: ["u32", "u64"], returns: "ptr" },
			GlobalLock: { args: ["ptr"], returns: "ptr" },
			GlobalUnlock: { args: ["ptr"], returns: "bool" },
			GlobalSize: { args: ["ptr"], returns: "u64" },
			GlobalFree: { args: ["ptr"], returns: "ptr" },
			GetCurrentThreadId: { args: [], returns: "u32" },
			CreateFileW: { args: ["ptr", "u32", "u32", "ptr", "u32", "u32", "ptr"], returns: "i64" },
			SetEnvironmentVariableW: { args: ["ptr", "ptr"], returns: "bool" },
			CloseHandle: { args: ["i64"], returns: "bool" },
			CreateProcessW: {
				args: ["ptr", "ptr", "ptr", "ptr", "bool", "u32", "ptr", "ptr", "ptr", "ptr"],
				returns: "bool",
			},
			WaitForSingleObject: { args: ["i64", "u32"], returns: "u32" },
			GetExitCodeProcess: { args: ["i64", "ptr"], returns: "bool" },
			RtlMoveMemory: { args: ["ptr", "ptr", "u64"], returns: "void" },
		}).symbols
	: null;

export const shell32 = isWindows
	? dlopen("shell32.dll", {
			ShellExecuteW: { args: ["ptr", "ptr", "ptr", "ptr", "ptr", "i32"], returns: "ptr" },
			SHGetKnownFolderPath: { args: ["ptr", "u32", "ptr", "ptr"], returns: "i32" },
		}).symbols
	: null;

export const ole32 = isWindows
	? dlopen("ole32.dll", {
			CoInitializeEx: { args: ["ptr", "u32"], returns: "i32" },
			CoTaskMemFree: { args: ["ptr"], returns: "void" },
		}).symbols
	: null;

export const comdlg32 = isWindows
	? dlopen("comdlg32.dll", {
			GetSaveFileNameW: { args: ["ptr"], returns: "bool" },
		}).symbols
	: null;

const SINGLE_THREADED = 0x2;
const NO_OLD_DDE = 0x4;
let isComReady = false;

// Windows' shell and its dialogs expect COM to be set up on the thread that calls them.
export function useCom() {
	if (isComReady) return;
	ole32?.CoInitializeEx(null, SINGLE_THREADED | NO_OLD_DDE);
	isComReady = true;
}

const KEPT_TEXTS = 32;
const keptTexts: Uint16Array[] = [];

// Windows expects text as UTF-16 that ends with a zero. It only gets the address, which
// doesn't stop memory cleanup from taking the text away first, so the latest ones are kept.
export function wideText(text: string) {
	const units = new Uint16Array(text.length + 1);
	for (let index = 0; index < text.length; index++) units[index] = text.charCodeAt(index);
	keptTexts.push(units);
	if (keptTexts.length > KEPT_TEXTS) keptTexts.shift();
	return units;
}

const PER_MONITOR_AWARE_V2 = -4n;

// Without this, Windows stretches the window on scaled displays and text is blurry.
// It has to run before the first window opens.
export function useSharpText() {
	user32?.SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2);
}
