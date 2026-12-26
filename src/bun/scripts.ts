import { ptr } from "bun:ffi";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { isKnownScript } from "../shared/steps.js";
import type { Step } from "../shared/types";
import { StepProblem } from "./input";
import { expandPath, openTarget } from "./open";
import { kernel32, wideText } from "./win32";

const GENERIC_READ = 0x80000000;
const GENERIC_WRITE = 0x40000000;
const SHARE_ALL = 0x7;
const CREATE_ALWAYS = 2;
const OPEN_EXISTING = 3;
const TEMPORARY = 0x100;
const DELETE_WHEN_CLOSED = 0x04000000;
const INVALID_HANDLE = -1n;
const NO_WINDOW = 0x08000000;
const USE_HANDLES = 0x100;
const STARTUP_INFO_SIZE = 104;
const CHECK_MS = 25;
const MAX_ERROR_LENGTH = 200;
const MAX_COMMAND_LENGTH = 8000;

const systemFolder = join(process.env["SystemRoot"] ?? "C:\\Windows", "System32");
const cmd = join(systemFolder, "cmd.exe");
const powershell = `"${join(systemFolder, "WindowsPowerShell", "v1.0", "powershell.exe")}" -NoProfile -ExecutionPolicy Bypass`;

// Code page 65001 is UTF-8, so accents and emoji survive in both directions. Command
// Prompt only uses it if it was set before it started, so there's one inside the other.
// The command is in a variable, so only the inner one reads its symbols.
const VARIABLE = "EVOKEY_COMMAND";
const commandLine = `"${cmd}" /d /v:on /s /c ""${join(systemFolder, "chcp.com")}" 65001 <nul >nul 2>nul & "${cmd}" /d /v:off /s /c "!${VARIABLE}!""`;

type ScriptStep = Extract<Step, { type: "script" | "command" }>;

// Opens a file so that a started program can use it as its input or output.
function openFile(path: string, access: number, creation: number, flags = 0) {
	const security = new DataView(new ArrayBuffer(24));
	security.setUint32(0, 24, true);
	// Lets the program that's started use the handle.
	security.setInt32(16, 1, true);
	const handle = BigInt(
		kernel32!.CreateFileW(
			ptr(wideText(path)),
			access,
			SHARE_ALL,
			ptr(new Uint8Array(security.buffer)),
			creation,
			flags,
			null,
		),
	);
	if (handle === INVALID_HANDLE) throw new Error(`Could not open ${path}.`);
	return handle;
}

// Programs that Bun starts itself close when EvoKey quits, along with everything
// they started. Ones started this way keep running.
function startProcess(command: string, folder: string, handles: bigint[]) {
	const startup = new DataView(new ArrayBuffer(STARTUP_INFO_SIZE));
	startup.setUint32(0, STARTUP_INFO_SIZE, true);
	startup.setUint32(60, USE_HANDLES, true);
	handles.forEach((handle, index) => startup.setBigInt64(80 + index * 8, handle, true));
	const started = new DataView(new ArrayBuffer(24));
	kernel32!.SetEnvironmentVariableW(ptr(wideText(VARIABLE)), ptr(wideText(command)));
	const isStarted = kernel32!.CreateProcessW(
		ptr(wideText(cmd)),
		ptr(wideText(commandLine)),
		null,
		null,
		true,
		NO_WINDOW,
		null,
		ptr(wideText(folder)),
		ptr(new Uint8Array(startup.buffer)),
		ptr(new Uint8Array(started.buffer)),
	);
	kernel32!.SetEnvironmentVariableW(ptr(wideText(VARIABLE)), null);
	if (!isStarted) return null;
	kernel32!.CloseHandle(started.getBigInt64(8, true));
	return { handle: started.getBigInt64(0, true), id: started.getUint32(16, true) };
}

function exitCode(handle: bigint) {
	const code = new Uint32Array(1);
	kernel32!.GetExitCodeProcess(handle, ptr(code));
	return code[0]! | 0;
}

function findProgram(names: string[], problem: string) {
	for (const name of names) {
		const path = Bun.which(name);
		if (path) return `"${path}"`;
	}
	throw new StepProblem(problem);
}

function scriptCommand(path: string, args: string) {
	const file = `"${path}" ${args}`.trim();
	switch (extname(path).toLowerCase()) {
		case ".ps1":
			return `${powershell} -File ${file}`;
		case ".bat":
		case ".cmd":
			return `call ${file}`;
		case ".py":
		case ".pyw":
			return `set PYTHONUTF8=1& ${findProgram(["py", "python"], "This script needs Python, and EvoKey couldn't find it on this PC.")} ${file}`;
		case ".js":
		case ".mjs":
		case ".cjs":
			return `${findProgram(["node"], "This script needs Node.js, and EvoKey couldn't find it on this PC.")} ${file}`;
		case ".vbs":
		case ".wsf":
			return `"${join(systemFolder, "cscript.exe")}" //nologo ${file}`;
		default:
			return file;
	}
}

// Command Prompt can only be given one line. More lines go in a batch file, so variables,
// if and comments work as they do in one.
function batchFile(command: string) {
	const lines = command.split(/\r?\n/);
	return lines.filter((line) => line.trim()).length > 1 ? ["@echo off", ...lines, ""].join("\r\n") : "";
}

function shellCommand({ shell, command }: Extract<Step, { type: "command" }>) {
	if (shell === "powershell") {
		// Encoded, so quotes and symbols in it reach PowerShell exactly as typed. Its own
		// option for this, -EncodedCommand, turns error messages into XML.
		// It also fails if its last line did, as PowerShell itself would.
		const code = Buffer.from(`${command}\nif (-not $?) { exit 1 }`, "utf16le").toString("base64");
		const decoded = `[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('${code}'))`;
		return `${powershell} -Command "$input | . ([ScriptBlock]::Create(${decoded}))"`;
	}
	return command.trim();
}

function deleteFile(path: string) {
	try {
		rmSync(path, { force: true });
	} catch (error) {
		console.error(`Couldn't delete ${path}:`, error);
	}
}

function readText(path: string) {
	return readFileSync(path, "utf8").replace(/^\uFEFF/, "");
}

function failure(what: string, code: number, errors: string) {
	const firstLine = errors.split(/\r?\n/).find((line) => line.trim())?.trim() ?? "";
	const reason = firstLine.length > MAX_ERROR_LENGTH ? `${firstLine.slice(0, MAX_ERROR_LENGTH)}…` : firstLine;
	return new StepProblem(`The ${what} ended with error ${code}.${reason ? ` It said: ${reason}` : ""}`);
}

// Runs a script or command without a window. The input is given to it as its
// standard input. Returns what it printed, or null if it wasn't waited for or was stopped.
export async function runScript(step: ScriptStep, input: string, shouldStop: () => boolean) {
	if (!kernel32) return null;
	const what = step.type;
	const path = step.type === "script" ? expandPath(step.path) : "";
	if (step.type === "script") {
		if (!existsSync(path))
			throw new StepProblem(`EvoKey couldn't find ${path}. It may have been moved, renamed or deleted.`);
		if (!isKnownScript(path)) {
			if (!openTarget(path, step.args)) throw new StepProblem(`Windows couldn't open ${path}.`);
			return null;
		}
	}

	const isWaiting = step.then !== "start";
	const folder = join(tmpdir(), "EvoKey");
	const base = join(folder, crypto.randomUUID());
	const batch = step.type === "command" && step.shell === "cmd" ? batchFile(step.command) : "";
	const batchPath = `${base}.cmd`;
	let command = step.type === "script" ? scriptCommand(path, step.args) : shellCommand(step);
	// Without waiting for it, EvoKey can't tell when it's done, so the file is deleted by
	// Command Prompt. The one inside keeps exit from skipping that.
	if (batch) command = isWaiting ? `"${batchPath}"` : `"${cmd}" /d /c ""${batchPath}"" & del "${batchPath}"`;
	if (command.length > MAX_COMMAND_LENGTH)
		throw new StepProblem("This command is too long for Windows. Save it as a script file and use Run a script.");

	const handles: bigint[] = [];
	let running: ReturnType<typeof startProcess> = null;
	try {
		mkdirSync(folder, { recursive: true });
		if (batch) writeFileSync(batchPath, batch);
		// Windows deletes these files itself once nothing uses them anymore.
		if (input) {
			writeFileSync(`${base}.in`, input);
			handles.push(openFile(`${base}.in`, GENERIC_READ, OPEN_EXISTING, DELETE_WHEN_CLOSED));
		} else handles.push(openFile("NUL", GENERIC_READ, OPEN_EXISTING));
		for (const kind of ["out", "err"])
			handles.push(
				isWaiting
					? openFile(`${base}.${kind}`, GENERIC_WRITE, CREATE_ALWAYS, TEMPORARY | DELETE_WHEN_CLOSED)
					: openFile("NUL", GENERIC_WRITE, OPEN_EXISTING),
			);
		running = startProcess(command, step.type === "script" ? dirname(path) : homedir(), handles);
		if (!running) throw new StepProblem(`Windows couldn't run the ${what}.`);
		if (!isWaiting) return null;

		while (kernel32.WaitForSingleObject(running.handle, 0) !== 0) {
			if (shouldStop()) {
				Bun.spawnSync([join(systemFolder, "taskkill.exe"), "/PID", String(running.id), "/T", "/F"], {
					windowsHide: true,
				});
				return null;
			}
			await Bun.sleep(CHECK_MS);
		}
		const code = exitCode(running.handle);
		if (code !== 0) throw failure(what, code, readText(`${base}.err`));
		return readText(`${base}.out`).replace(/[\r\n]+$/, "");
	} finally {
		if (running) kernel32.CloseHandle(running.handle);
		for (const handle of handles) kernel32.CloseHandle(handle);
		if (batch && (isWaiting || !running)) deleteFile(batchPath);
	}
}
