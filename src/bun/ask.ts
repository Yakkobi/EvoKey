import type { Pointer } from "bun:ffi";
import { BrowserView, BrowserWindow, Screen } from "electrobun/bun";
import type { AskRPC } from "../shared/types";
import { StepProblem } from "./input";
import { kernel32, user32 } from "./win32";
import { fillWindow } from "./window";

const WIDTH = 400;
const HEIGHT = 190;
const HEIGHT_PER_QUESTION = 74;
const CHECK_MS = 50;
const FOCUS_TIMEOUT_MS = 1000;

// Windows only lets the app in front choose the next one. Joining that app's
// input for a moment counts as being in front.
function bringToFront(window: Pointer) {
	const front = user32!.GetForegroundWindow();
	if (front === window) return;
	const own = kernel32!.GetCurrentThreadId();
	const other = front ? user32!.GetWindowThreadProcessId(front, null) : 0;
	const isJoined = other !== 0 && other !== own && user32!.AttachThreadInput(own, other, true);
	user32!.SetForegroundWindow(window);
	if (isJoined) user32!.AttachThreadInput(own, other, false);
}

// The middle of the screen the mouse is on.
function centeredFrame(count: number, zoom: number) {
	const displays = Screen.getAllDisplays();
	const cursor = Screen.getCursorScreenPoint();
	const { workArea, scaleFactor } =
		displays.find(
			({ bounds }) =>
				cursor.x >= bounds.x &&
				cursor.x < bounds.x + bounds.width &&
				cursor.y >= bounds.y &&
				cursor.y < bounds.y + bounds.height,
		) ?? Screen.getPrimaryDisplay();
	const size = scaleFactor * zoom;
	const width = Math.min(Math.round(WIDTH * size), workArea.width);
	const height = Math.min(Math.round((HEIGHT + HEIGHT_PER_QUESTION * count) * size), Math.round(workArea.height * 0.9));
	return {
		width,
		height,
		x: workArea.x + Math.round((workArea.width - width) / 2),
		y: workArea.y + Math.round((workArea.height - height) / 2),
	};
}

let zoom = 1;

export function setAskZoom(value: number) {
	zoom = value;
}

// Asks the questions in a small window, then goes back to the app that was in
// use. Returns null if it was cancelled.
export async function ask(name: string, questions: string[], shouldStop: () => boolean) {
	const previous = user32!.GetForegroundWindow();
	let answers: string[] | null | undefined;
	let isClosed = false;

	const rpc = BrowserView.defineRPC<AskRPC>({
		handlers: {
			requests: {
				getQuestions: () => ({ name, questions }),
				answer: ({ answers: given }) => {
					answers = Array.isArray(given) ? questions.map((_, index) => String(given[index] ?? "")) : null;
				},
			},
			messages: {},
		},
	});
	const window = new BrowserWindow({
		title: `EvoKey: ${name}`,
		url: "views://mainview/ask/index.html",
		frame: centeredFrame(questions.length, zoom),
		rpc,
	});
	window.on("close", () => (isClosed = true));
	fillWindow(window);
	window.setAlwaysOnTop(true);
	window.activate();
	bringToFront(window.ptr);

	while (answers === undefined && !isClosed && !shouldStop()) await Bun.sleep(CHECK_MS);
	// Lets the page's last request get its reply before the page goes away.
	await Bun.sleep(CHECK_MS);
	// Before closing, while EvoKey is still in front and may choose the next app.
	if (previous) bringToFront(previous);
	if (!isClosed) window.close();
	if (!answers) return null;

	const deadline = Date.now() + FOCUS_TIMEOUT_MS;
	while (previous && user32!.GetForegroundWindow() !== previous) {
		if (Date.now() > deadline)
			throw new StepProblem("EvoKey couldn't go back to the app you were using. Click it and try again.");
		await Bun.sleep(CHECK_MS);
	}
	// Gives the app a moment to put the cursor back where it was.
	await Bun.sleep(CHECK_MS * 2);
	return answers;
}
