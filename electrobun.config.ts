import type { ElectrobunConfig } from "electrobun";

export default {
	app: {
		name: "EvoKey",
		identifier: "evokey.app",
		version: "1.1.0",
	},
	runtime: {
		exitOnLastWindowClosed: false,
	},
	scripts: {
		postBuild: "scripts/name-programs.ts",
	},
	build: {
		// Electrobun 1.18.1 comes with Bun 1.3.13, which can crash when Windows calls the app,
		// such as when a window opens. That's fixed since Bun 1.4.
		bunVersion: "1.4.2",
		views: {
			mainview: {
				entrypoint: "src/mainview/script.js",
			},
			// In the same folder, so it shares the saved look.
			"mainview/ask": {
				entrypoint: "src/mainview/ask/ask.js",
			},
		},
		copy: {
			"src/bun/guard.ts": "bun/guard.ts",
			"src/mainview/index.html": "views/mainview/index.html",
			"src/mainview/ask/index.html": "views/mainview/ask/index.html",
			"src/mainview/look-start.js": "views/mainview/look-start.js",
			"src/mainview/style.css": "views/mainview/style.css",
			"src/mainview/Assets/evokey-logo.png": "views/mainview/Assets/evokey-logo.png",
			"src/mainview/Assets/evokey.ico": "views/mainview/Assets/evokey.ico",
		},
		mac: {
			bundleCEF: false,
		},
		linux: {
			bundleCEF: false,
		},
		win: {
			bundleCEF: false,
		},
	},
} satisfies ElectrobunConfig;
