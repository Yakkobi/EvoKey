import { ptr, read, type Pointer } from "bun:ffi";
import { Utils } from "electrobun/bun";
import { comdlg32, ole32, shell32, useCom, wideText } from "./win32";

// Layout of Windows' OPENFILENAMEW struct (64-bit).
const DIALOG_SIZE = 152;
const MAX_PATH_LENGTH = 4096;
const OVERWRITE_PROMPT = 0x2;
const HIDE_READ_ONLY = 0x4;
const KEEP_WORKING_FOLDER = 0x8;
const PATH_MUST_EXIST = 0x800;
const EXPLORER_STYLE = 0x80000;

// Electrobun's dialog gives back paths joined by commas, and only one can be picked.
export async function choosePath(folder: boolean, startingFolder: string) {
	const paths = await Utils.openFileDialog({
		startingFolder,
		canChooseFiles: !folder,
		canChooseDirectory: folder,
		allowsMultipleSelection: false,
	});
	return paths.join(",");
}

function address(buffer: Uint16Array) {
	return BigInt(ptr(buffer));
}

// FOLDERID_Downloads, as the bytes of a GUID.
const DOWNLOADS_ID = new Uint8Array([
	0x90, 0xe2, 0x4d, 0x37, 0x3f, 0x12, 0x65, 0x45, 0x91, 0x64, 0x39, 0xc4, 0x92, 0x5e, 0x46, 0x7b,
]);
let downloads = "";

// Where Windows keeps Downloads, even if the user moved it to another drive.
export function downloadsFolder() {
	if (downloads) return downloads;
	downloads = Utils.paths.downloads;
	if (!shell32 || !ole32) return downloads;
	const result = new BigUint64Array(1);
	if (shell32.SHGetKnownFolderPath(ptr(DOWNLOADS_ID), 0, null, ptr(result)) === 0) {
		const address = Number(result[0]) as Pointer;
		let text = "";
		for (let offset = 0; ; offset += 2) {
			const code = read.u16(address, offset);
			if (code === 0) break;
			text += String.fromCharCode(code);
		}
		if (text) downloads = text;
	}
	// Windows asks for the text to be freed even when the call fails.
	if (result[0]) ole32.CoTaskMemFree(Number(result[0]) as Pointer);
	return downloads;
}

// Shows Windows' Save As dialog. Returns the chosen path, or "" if it was cancelled.
export function chooseSaveFile({ title, folder, fileName }: { title: string; folder: string; fileName: string }) {
	if (!comdlg32) return "";
	useCom();
	// Only the name: with a full path here, Windows' newer dialog starts in Documents.
	const file = new Uint16Array(MAX_PATH_LENGTH);
	file.set(wideText(fileName));
	// Pairs of name and pattern, each ending in a zero, with one more zero at the end.
	const filter = wideText("EvoKey macros (*.json)\0*.json\0All files\0*.*\0");
	const startFolder = wideText(folder);
	const dialogTitle = wideText(title);
	const extension = wideText("json");

	const view = new DataView(new ArrayBuffer(DIALOG_SIZE));
	view.setUint32(0, DIALOG_SIZE, true);
	view.setBigUint64(24, address(filter), true);
	view.setUint32(44, 1, true);
	view.setBigUint64(48, address(file), true);
	view.setUint32(56, file.length, true);
	view.setBigUint64(80, address(startFolder), true);
	view.setBigUint64(88, address(dialogTitle), true);
	view.setUint32(
		96,
		OVERWRITE_PROMPT | HIDE_READ_ONLY | KEEP_WORKING_FOLDER | PATH_MUST_EXIST | EXPLORER_STYLE,
		true,
	);
	view.setBigUint64(104, address(extension), true);

	const isChosen = comdlg32.GetSaveFileNameW(ptr(new Uint8Array(view.buffer)));
	// Keeps the texts in memory until Windows is done with them.
	void [filter, startFolder, dialogTitle, extension];
	if (!isChosen) return "";
	const end = file.indexOf(0);
	return String.fromCharCode(...file.subarray(0, end === -1 ? file.length : end));
}
