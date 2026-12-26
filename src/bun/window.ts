import type { Pointer } from "bun:ffi";
import type { BrowserWindow } from "electrobun/bun";
import { kernel32, user32 } from "./win32";

// A window manager can resize the window before the page is attached to it.
// Changing the size again makes the page fill the window.
export function fillWindow(window: BrowserWindow<any>) {
	window.webview.on("dom-ready", () => {
		const size = window.getSize();
		window.setSize(size.width, size.height - 1);
		window.setSize(size.width, size.height);
	});
}

// Windows only lets the app in front choose the next one. Joining that app's
// input for a moment counts as being in front.
export function bringToFront(window: Pointer) {
	const front = user32!.GetForegroundWindow();
	if (front === window) return;
	const own = kernel32!.GetCurrentThreadId();
	const other = front ? user32!.GetWindowThreadProcessId(front, null) : 0;
	const isJoined = other !== 0 && other !== own && user32!.AttachThreadInput(own, other, true);
	user32!.SetForegroundWindow(window);
	if (isJoined) user32!.AttachThreadInput(own, other, false);
}
