import { type Pointer, ptr } from "bun:ffi";
import { pressKeys } from "./input";
import { user32 } from "./win32";

const MINIMIZE = 6;
const MAXIMIZE = 3;
const RESTORE = 9;
const SYSTEM_COMMAND = 0x0112;
const CLOSE = 0xf060;
const SCREEN_POWER = 0xf170;
const SCREEN_OFF = 2;
const ALL_WINDOWS = 0xffff as unknown as Pointer;
// Letting go of the shortcut would wake the screen right away.
const SCREEN_OFF_DELAY_MS = 500;

// The desktop and the taskbar count as windows too, but shouldn't be closed.
const shellWindows = new Set(["Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd"]);

function activeWindow() {
	const window = user32!.GetForegroundWindow();
	if (!window) return null;
	const name = new Uint16Array(64);
	const length = user32!.GetClassNameW(window, ptr(name), name.length);
	const className = Buffer.from(name.buffer, 0, length * 2).toString("utf16le");
	return shellWindows.has(className) ? null : window;
}

const keyActions: Record<string, string[]> = {
	desktop: ["Win", "D"],
	screenshot: ["Win", "Shift", "S"],
	explorer: ["Win", "E"],
	taskManager: ["Ctrl", "Shift", "Esc"],
};

export async function runSystemAction(action: string) {
	if (!user32) return;
	const keys = keyActions[action];
	if (keys) return pressKeys(keys);

	if (action === "lock") {
		user32.LockWorkStation();
	} else if (action === "screenOff") {
		await Bun.sleep(SCREEN_OFF_DELAY_MS);
		user32.PostMessageW(ALL_WINDOWS, SYSTEM_COMMAND, SCREEN_POWER, SCREEN_OFF);
	} else {
		const window = activeWindow();
		if (!window) return;
		if (action === "minimize") user32.ShowWindowAsync(window, MINIMIZE);
		else if (action === "maximize")
			user32.ShowWindowAsync(window, user32.IsZoomed(window) ? RESTORE : MAXIMIZE);
		else if (action === "close") user32.PostMessageW(window, SYSTEM_COMMAND, CLOSE, 0);
	}
}
