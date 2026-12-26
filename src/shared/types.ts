import type { RPCSchema } from "electrobun/bun";

export type Step =
	| { type: "keys"; keys: string[] }
	| { type: "text"; text: string; how: "paste" | "type"; fill: boolean }
	| { type: "date"; format: string }
	| { type: "clipboard"; action: string }
	| { type: "change"; change: string }
	| { type: "search"; site: string }
	| { type: "app"; name: string; target: string }
	| { type: "website"; url: string }
	| { type: "file"; path: string }
	| { type: "media"; action: string }
	| { type: "system"; action: string }
	| { type: "mouse"; action: string }
	| { type: "wait"; seconds: number }
	// last is how many steps above to repeat, and 0 means all of them.
	// times is how often they run in total, and 0 means until the macro is stopped.
	| { type: "repeat"; last: number; times: number }
	| { type: "macro"; id: string; name: string }
	| { type: "script"; path: string; args: string; input: string; then: AfterStart }
	| { type: "command"; shell: "cmd" | "powershell"; command: string; input: string; then: AfterStart };

export type AfterStart = "start" | "wait" | "paste" | "copy";

export type Macro = {
	id: string;
	name: string;
	trigger: string[];
	steps: Step[];
	// A macro that's turned off keeps its shortcut but doesn't use it.
	enabled: boolean;
	// Imported, and not turned on since. It arrives turned off, so it can be checked first.
	needsCheck?: boolean;
};

// What's in the macro pop-up but not saved yet. Steps may still be unfinished.
export type Draft = { id?: string; name: string; trigger: string[]; steps: unknown[] };

export type Settings = {
	paused: boolean;
	keepRunning: boolean;
	startWithWindows: boolean;
	// Empty means Downloads.
	exportFolder: string;
	// The tip about the system tray was dismissed.
	trayHintShown: boolean;
	theme: string;
	// A color like #c724ff.
	color: string;
	zoom: number;
	// Opens EvoKey from any app. Empty means there is none.
	openShortcut: string[];
	checkForUpdates: boolean;
	// The new version the user chose to leave for later.
	skippedUpdate: string;
};

export type SettingsState = Settings & {
	// The folder exports start in, after falling back to Downloads.
	exportFolderPath: string;
	openShortcutTaken: boolean;
};

export type AppState = {
	version: string;
	// problem says why the macro stopped partway the last time it ran.
	macros: (Macro & { shortcutTaken: boolean; problem: string })[];
	settings: SettingsState;
	notice: string;
	// The number of a newer version, or empty.
	newVersion: string;
	// EvoKey crashed and started again by itself.
	isRestarted: boolean;
};

export type App = { name: string; target: string };

export type Result = { state: AppState; message?: string; error?: string };

// The small window that asks for {ask} answers while a macro runs.
export type AskRPC = {
	bun: RPCSchema<{
		requests: {
			getQuestions: { params: undefined; response: { name: string; questions: string[] } };
			// null means it was cancelled.
			answer: { params: { answers: string[] | null }; response: void };
		};
		messages: {};
	}>;
	webview: RPCSchema<{ requests: {}; messages: {} }>;
};

export type AppRPC = {
	bun: RPCSchema<{
		requests: {
			getState: { params: undefined; response: AppState };
			saveMacro: { params: { macro: unknown }; response: Result };
			deleteMacro: { params: { id: string }; response: Result };
			undoDelete: { params: undefined; response: Result };
			// Moves a macro to another place in the list, counted from 0.
			moveMacro: { params: { id: string; index: number }; response: Result };
			turnOnImported: { params: undefined; response: Result };
			setMacroEnabled: { params: { id: string; enabled: boolean }; response: Result };
			keepDraft: { params: { draft: Draft | null }; response: void };
			getDraft: { params: undefined; response: Draft | null };
			showBackups: { params: undefined; response: void };
			importMacros: { params: { text: string }; response: Result };
			exportMacros: { params: undefined; response: Result };
			showExport: { params: undefined; response: void };
			checkForUpdates: { params: undefined; response: Result };
			openLink: { params: { link: "download" | "news" | "problem" }; response: Result };
			hideRestarted: { params: undefined; response: Result };
			changeSettings: { params: Partial<Settings>; response: Result };
			setEditing: { params: { editing: boolean }; response: void };
			listApps: { params: undefined; response: App[] };
			choosePath: { params: { folder: boolean; start?: string }; response: string };
		};
		messages: {};
	}>;
	webview: RPCSchema<{
		requests: {};
		messages: { stateChanged: AppState };
	}>;
};
