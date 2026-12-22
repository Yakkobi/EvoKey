import { GlobalShortcut } from "electrobun/bun";
import type { Macro } from "../shared/types";
import { runMacro } from "./runner";

const registered = new Set<string>();

function accelerator(trigger: string[]) {
	return trigger.join("+").replaceAll(" ", "");
}

export function stopTriggers() {
	// Not unregisterAll(): it finishes late and would block registering again.
	for (const shortcut of registered) GlobalShortcut.unregister(shortcut);
	registered.clear();
}

// Returns the ids of macros whose shortcut belongs to Windows or another app.
export function startTriggers(macros: Macro[]) {
	stopTriggers();
	const taken = new Set<string>();
	for (const macro of macros) {
		if (!macro.enabled) continue;
		const shortcut = accelerator(macro.trigger);
		if (GlobalShortcut.register(shortcut, () => runMacro(macro))) {
			registered.add(shortcut);
		} else {
			taken.add(macro.id);
		}
	}
	return taken;
}

export function isTriggerFree(trigger: string[]) {
	const shortcut = accelerator(trigger);
	if (registered.has(shortcut)) return true;
	const isFree = GlobalShortcut.register(shortcut, () => {});
	if (isFree) GlobalShortcut.unregister(shortcut);
	return isFree;
}
