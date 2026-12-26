import type { Pointer } from "bun:ffi";
import { Tray } from "electrobun/bun";
import { user32, wideText } from "./win32";

const TASKBAR_CHECK_MS = 5000;

export type TrayItem = { label: string; action: string } | "divider";

function findTaskbar(): Pointer | null {
	return user32?.FindWindowW(wideText("Shell_TrayWnd"), null) ?? null;
}

let tray: Tray | undefined;
let taskbar: Pointer | null = null;
let newTaskbar: Pointer | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

// When Windows Explorer restarts, it makes a new taskbar without the old icons. The
// taskbar can also be too busy to take the icon while Windows starts.
function checkTaskbar() {
	const current = findTaskbar();
	if (!tray || !current || (current === taskbar && tray.ptr)) return;
	// A new taskbar gets until the next check to be ready for icons.
	if (current !== taskbar && current !== newTaskbar) {
		newTaskbar = current;
		return;
	}
	taskbar = current;
	tray.setVisible(false);
	tray.setVisible(true);
}

export function startTray(onAction: (action: string) => void) {
	taskbar = findTaskbar();
	tray = new Tray({
		title: "EvoKey",
		image: "views://mainview/Assets/evokey.ico",
		width: 32,
		height: 32,
	});
	tray.on("tray-clicked", (event) => onAction((event as { data: { action: string } }).data.action));
	timer = setInterval(checkTaskbar, TASKBAR_CHECK_MS);
}

export function updateTray(title: string, items: TrayItem[]) {
	tray?.setTitle(title);
	tray?.setMenu(items.map((item) => (item === "divider" ? { type: "divider" } : { type: "normal", ...item })));
}

export function removeTray() {
	clearInterval(timer);
	tray?.remove();
}
