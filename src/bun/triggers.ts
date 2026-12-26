import { GlobalShortcut } from "electrobun/bun";

export type Shortcut = { id: string; keys: string[]; run: () => void };

const registered = new Set<string>();

function accelerator(keys: string[]) {
	return keys.join("+").replaceAll(" ", "");
}

export function stopTriggers() {
	// Not unregisterAll(): it finishes late and would block registering again.
	for (const shortcut of registered) GlobalShortcut.unregister(shortcut);
	registered.clear();
}

// Returns the ids of shortcuts that belong to Windows or another app.
export function startTriggers(shortcuts: Shortcut[]) {
	stopTriggers();
	const taken = new Set<string>();
	for (const { id, keys, run } of shortcuts) {
		const shortcut = accelerator(keys);
		if (GlobalShortcut.register(shortcut, run)) registered.add(shortcut);
		else taken.add(id);
	}
	return taken;
}

export function isTriggerFree(keys: string[]) {
	const shortcut = accelerator(keys);
	if (registered.has(shortcut)) return true;
	const isFree = GlobalShortcut.register(shortcut, () => {});
	if (isFree) GlobalShortcut.unregister(shortcut);
	return isFree;
}
