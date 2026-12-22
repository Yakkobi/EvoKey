import type { ElectrobunConfig } from "electrobun";

export default {
	app: {
		name: "EvoKey",
		identifier: "evokey.app",
		version: "1.0.0",
	},
	runtime: {
		exitOnLastWindowClosed: false,
	},
	scripts: {
		postBuild: "scripts/name-programs.ts",
	},
	build: {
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
