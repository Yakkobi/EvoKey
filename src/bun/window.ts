import type { BrowserWindow } from "electrobun/bun";

// A window manager can resize the window before the page is attached to it.
// Changing the size again makes the page fill the window.
export function fillWindow(window: BrowserWindow<any>) {
	window.webview.on("dom-ready", () => {
		const size = window.getSize();
		window.setSize(size.width, size.height - 1);
		window.setSize(size.width, size.height);
	});
}
