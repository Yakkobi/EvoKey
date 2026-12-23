# Changelog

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
