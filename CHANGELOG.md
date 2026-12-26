# Changelog

## 1.1.0 (December 26, 2026)

- **Tells you about new versions.** The main menu says when there's a newer EvoKey, with a button to download it. For
  this, EvoKey asks GitHub for the newest version number when it starts and once a day. You can turn that off in
  Settings.
- **Duplicate a macro** with the new button on its card, then give the copy its own shortcut.
- **Put your macros in any order.** Drag a card by its left edge, or use the up and down arrow keys there.
- **Search your macros** by name, shortcut or what they do. The search box shows up once you have five.
- **A shortcut to open EvoKey** from any app, even while your macros are paused. Set it in Settings.
- **Starts again after a crash.** If EvoKey ever closes unexpectedly, it comes back by itself and tells you. One
  unexpected error can't stop all of your macros anymore either.
- The icon in the system tray comes back when Windows Explorer restarts, or when the taskbar wasn't ready yet as Windows
  started.
- After a silent update, EvoKey starts again if it was running.

## 1.0.2 (December 26, 2026)

Fixes from a full check of the app.

- **EvoKey could close by itself.** Now and then, opening or closing one of its windows crashed it, and shortcuts did
  nothing until it was started again. The causes were in Bun and Electrobun, which EvoKey is built with. It now uses a
  newer Bun and a patched Electrobun.
- **Lighter.** The newer Bun cuts the memory EvoKey itself uses to about a third.
- Holding down a shortcut like F8 runs its macro once. Before, holding it for half a second could stop the macro or run
  it again.
- Turning off or deleting a macro stops it if it's running, and so does opening the macro editor. Before, a macro that
  repeats until you stop it kept going, and its shortcut couldn't stop it anymore.
- **Run a command** with several lines in Command Prompt works like a batch file, so variables, `if` and comments do what
  you'd expect. In a loop, write `%%i` instead of `%i`.
- Programs start in their own folder, as they do from File Explorer. Some couldn't find their files before.
- If an imported macro presses another macro's shortcut, its card says so. Before, the macro just stopped.
- Saving works when an antivirus or backup app has the file open for a moment, and says so in plain words if it can't.
- In a narrow window or at a large zoom, macro names no longer break in the middle of a word.

## 1.0.1 (December 22, 2026)

Safety improvements.

- **Every imported macro arrives turned off,** not only the ones that run scripts or programs. Its card shows all of
  its steps, and one button turns them all on once you've checked them.
- The connection between EvoKey's window and the rest of the app only accepts this PC. Other devices on your network
  and websites can't reach it.
- The README and FAQ explain why passwords don't belong in a macro.

## 1.0.0 (December 22, 2026)

First full release.

### Macros

- One shortcut runs a list of steps in the app you're using. There are 51 ready-made actions to pick from: press
  keys, type or paste text, type the date or time, copy, cut or paste, change selected text, search the web, open apps,
  websites and files, music and volume, Windows actions, mouse clicks, waits, repeats and other macros.
- Texts and web addresses can fill in the date, the time, the selected text, the clipboard, an answer you type or what
  a script printed.
- For anything that isn't on the list, make it yourself with a Command Prompt or PowerShell command, or add your own
  script files and use them as macros. They can be given text, and what they print can be pasted or copied.
- Shortcuts that Windows or another app already uses, or that would go off while you're typing, are refused with a
  plain explanation.
- Turn macros off one by one, and stop a running macro by pressing its shortcut again.
- When a step can't do its job, the macro stops there and says why.
- Pasting puts back what was on your clipboard and keeps snippets out of the clipboard history.

### Keeping your work safe

- Unsaved changes to a macro survive closing the window.
- A backup of your macros from each of the last 10 days you changed them.
- Export and import macros. Imported macros that can run programs or send your text to a website arrive turned off.

### Settings

- Pause your macros, keep EvoKey running in the system tray, start it with Windows and pick the export folder.
- Three themes, any color, and a bigger or smaller size.
