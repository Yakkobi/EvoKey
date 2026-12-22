// Turns the last build into dist/EvoKey-Setup.exe.
// Run it with: bun run build:installer
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const builtFolder = join(root, "build", "dev-win-x64", "EvoKey-dev");
const appFolder = join(root, "build", "installer", "EvoKey");

function findInnoSetup() {
	const folders = [
		process.env["ProgramFiles"],
		process.env["ProgramFiles(x86)"],
		join(process.env["LOCALAPPDATA"] ?? "", "Programs"),
	];
	const installed = folders.flatMap((folder) =>
		["Inno Setup 7", "Inno Setup 6"].map((name) => join(folder ?? "", name, "ISCC.exe")),
	);
	return [process.env["ISCC"], ...installed].find((path) => path && existsSync(path));
}

const innoSetup = findInnoSetup();
if (!innoSetup) {
	console.error("Inno Setup is missing. Install it with: winget install JRSoftware.InnoSetup");
	process.exit(1);
}

rmSync(appFolder, { recursive: true, force: true });
cpSync(builtFolder, appFolder, { recursive: true });

// The channel decides where macros are saved, and "dev" also opens a console window.
const versionPath = join(appFolder, "Resources", "version.json");
const details = await Bun.file(versionPath).json();
await Bun.write(versionPath, JSON.stringify({ ...details, channel: "stable", name: "EvoKey" }));

const { exitCode, stdout, stderr } = Bun.spawnSync([
	innoSetup,
	"/Q",
	`/DAppVersion=${details.version}`,
	`/DAppFolder=${appFolder}`,
	join(root, "installer", "evokey.iss"),
]);
if (exitCode !== 0) {
	console.error(`${stdout}${stderr}`);
	process.exit(1);
}
console.log("Installer ready: dist/EvoKey-Setup.exe");
