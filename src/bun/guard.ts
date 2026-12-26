// Runs beside EvoKey as its own small program. It waits until EvoKey closes, and starts
// it again if it crashed. It's copied as it is, so it can't use EvoKey's other files.
import { dlopen, ptr } from "bun:ffi";
import { join } from "node:path";

const READ_AND_WAIT = 0x101000;
const FOREVER = 0xffffffff;
const SHUTTING_DOWN = 0x2000;
const RESTART_DELAY_MS = 1500;
// Closed as usual, ended in Task Manager, stopped with Ctrl + C or by Windows signing out.
const wantedCodes = [0, 1, 0xc000013a, 0x40010004];

const kernel32 = dlopen("kernel32.dll", {
	OpenProcess: { args: ["u32", "bool", "u32"], returns: "u64" },
	WaitForSingleObject: { args: ["u64", "u32"], returns: "u32" },
	GetExitCodeProcess: { args: ["u64", "ptr"], returns: "bool" },
	GetCurrentProcess: { args: [], returns: "i64" },
	SetProcessWorkingSetSize: { args: ["i64", "i64", "i64"], returns: "bool" },
}).symbols;
const user32 = dlopen("user32.dll", { GetSystemMetrics: { args: ["i32"], returns: "i32" } }).symbols;

const [processId, restartFlag] = process.argv.slice(2);
const evokey = kernel32.OpenProcess(READ_AND_WAIT, false, Number(processId));
if (!evokey || !restartFlag) process.exit();

// Gives the memory used for starting up back to Windows.
kernel32.SetProcessWorkingSetSize(kernel32.GetCurrentProcess(), -1, -1);
kernel32.WaitForSingleObject(evokey, FOREVER);

const code = new Uint32Array(1);
kernel32.GetExitCodeProcess(evokey, ptr(code));
if (!wantedCodes.includes(code[0]!)) {
	await Bun.sleep(RESTART_DELAY_MS);
	if (!user32.GetSystemMetrics(SHUTTING_DOWN)) {
		const launcher = join(process.execPath, "..", "launcher.exe");
		Bun.spawn([launcher, restartFlag], { detached: true, stdio: ["ignore", "ignore", "ignore"] }).unref();
	}
}
process.exit();
