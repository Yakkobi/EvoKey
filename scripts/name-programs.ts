// Gives the built programs EvoKey's icon and name. Electrobun 1.18.1 looks for
// rcedit in the wrong folder, so its own icon option has no effect.
import { join } from "node:path";

const {
	ELECTROBUN_BUILD_DIR = "",
	ELECTROBUN_APP_NAME = "",
	ELECTROBUN_APP_VERSION = "",
} = process.env;
const root = join(import.meta.dir, "..");

if (process.platform === "win32") {
	for (const program of ["launcher.exe", "bun.exe"]) {
		const { exitCode, stderr } = Bun.spawnSync([
			join(root, "node_modules", "rcedit", "bin", "rcedit-x64.exe"),
			join(ELECTROBUN_BUILD_DIR, ELECTROBUN_APP_NAME, "bin", program),
			...["--set-icon", join(root, "src", "mainview", "Assets", "evokey.ico")],
			...["--set-file-version", ELECTROBUN_APP_VERSION],
			...["--set-product-version", ELECTROBUN_APP_VERSION],
			...["--set-version-string", "FileDescription", "EvoKey"],
			...["--set-version-string", "ProductName", "EvoKey"],
		]);
		if (exitCode !== 0) throw new Error(`Could not name ${program}: ${stderr}`);
	}
}
