import { ptr } from "bun:ffi";
import { dirname } from "node:path";
import { isFullPath } from "../shared/steps.js";
import type { App } from "../shared/types";
import { shell32, useCom, wideText } from "./win32";

const SHOW_NORMAL = 1;
const LIST_CACHE_MS = 2 * 60 * 1000;
const docFiles = /\.(chm|txt|pdf|html?|rtf|md|url)$/i;

// Uses Windows' own way of opening things, so a program it starts keeps running
// after EvoKey quits. Programs Bun starts itself would close with EvoKey.
function shellOpen(target: string, parameters = "") {
	if (!shell32) return false;
	useCom();
	// As in File Explorer, a program starts in its own folder. Some can't find their files otherwise.
	const folder = isFullPath(target) ? dirname(target) : "";
	const result = Number(
		shell32.ShellExecuteW(
			null,
			null,
			ptr(wideText(target)),
			parameters ? ptr(wideText(parameters)) : null,
			folder ? ptr(wideText(folder)) : null,
			SHOW_NORMAL,
		),
	);
	// Windows returns a number above 32 when it worked.
	if (result <= 32) console.error(`Couldn't open ${target} (error ${result}).`);
	return result > 32;
}

// Fills in parts like %USERPROFILE%.
export function expandPath(path: string) {
	return path.replace(/%([^%]+)%/g, (whole, name: string) => process.env[name] ?? whole);
}

// Parts like %USERPROFILE% are filled in, except in web addresses, where % has another meaning.
export function openTarget(target: string, parameters = "", isPath = true) {
	return shellOpen(isPath ? expandPath(target) : target, parameters);
}

// Apps from the Start menu are opened by their id, which also works for Store apps.
export function openApp(target: string) {
	return shellOpen(isFullPath(target) ? expandPath(target) : `shell:AppsFolder\\${target}`);
}

let cachedApps: { time: number; apps: Promise<App[]> } | null = null;

async function readStartMenu(): Promise<App[]> {
	const script =
		"[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-StartApps | Select-Object Name, AppID | ConvertTo-Json -Compress";
	const shell = Bun.spawn(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], {
		windowsHide: true,
		stdout: "pipe",
		stderr: "ignore",
	});
	const output = await new Response(shell.stdout).text();
	const found = [JSON.parse(output || "[]")].flat() as { Name?: string; AppID?: string }[];
	const apps = new Map<string, App>();
	for (const { Name: name, AppID: target } of found) {
		if (!name || !target || /^uninstall/i.test(name)) continue;
		if (docFiles.test(target) || /^https?:/i.test(target)) continue;
		if (!apps.has(name.toLowerCase())) apps.set(name.toLowerCase(), { name, target });
	}
	return [...apps.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Reading the Start menu takes a few seconds, so the list is kept for a while.
export function listApps() {
	if (!cachedApps || Date.now() - cachedApps.time > LIST_CACHE_MS) {
		const apps = readStartMenu().catch((error) => {
			console.error("Couldn't list the apps:", error);
			cachedApps = null;
			return [];
		});
		cachedApps = { time: Date.now(), apps };
	}
	return cachedApps.apps;
}
