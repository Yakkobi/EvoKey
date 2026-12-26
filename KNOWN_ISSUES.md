# Known issues

- **Windows warning on first open:** the app isn't signed, so Windows shows "Windows protected your PC" the first
  time. Choose **More info**, then **Run anyway**.
- **Apps that run as administrator:** Windows doesn't let EvoKey press keys or paste in them.
- **Win + L and Ctrl + Alt + Delete:** Windows doesn't let apps press these. To lock the PC, use **Lock the PC**
  under Windows actions.
- **Very slow apps:** EvoKey puts your clipboard back shortly after pasting. An app that is slow to paste, such as a
  busy remote desktop, could paste what you had copied before instead.
- **Holding the shortcut down:** if you keep holding it for more than a second, EvoKey lets go of Ctrl, Alt, Shift
  and Win for you. Let go of the keys before you run the macro again.
- **Older command-line programs:** a few print accents in an old format, so those letters can come out wrong when
  EvoKey pastes what they print.
- **Keyboard layouts:** symbol keys are labeled as on a US keyboard.
- **The AltGr key:** on keyboards that have it, Windows treats AltGr as Ctrl + Alt. If you type a symbol with AltGr + E,
  for example, a macro on `Ctrl + Alt + E` goes off instead. Pick a letter you don't use with AltGr.
- **Missing tray icon:** if Windows Explorer crashes or restarts, EvoKey's icon can disappear from the system tray. Your
  macros keep working, and you can open EvoKey from the Start menu. Restarting EvoKey brings the icon back.
- **Wikipedia searches** use the English Wikipedia.

Found something else? Please [open an issue](https://github.com/Yakkobi/EvoKey/issues). Say what the macro does, which
app you used it in, and which version of Windows you have.
