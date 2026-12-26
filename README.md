# EvoKey

A simple Windows app for macros.

Press one shortcut, and EvoKey types text, opens apps, presses keys and more, in whatever app you're using.

**[Download EvoKey for Windows](https://github.com/Yakkobi/EvoKey/releases/latest/download/EvoKey-Setup.exe)** (about 40 MB). Questions? See the [FAQ](FAQ.md).

<br>

<h3 align="center">Make a macro, then use it</h3>
<p align="center">This one opens Notepad and pastes a template for meeting notes with <b>Ctrl + Alt + N</b>.</p>
<p align="center">
  <img src="docs/images/make-a-macro.gif" width="774" alt="Making a macro in EvoKey, then pressing Ctrl + Alt + N: Notepad opens and the meeting notes are pasted in">
</p>

<br>

## Why EvoKey?

Most macro tools are made for power users. AutoHotkey has you write scripts, and macro recorders play back everything you did with your mouse and keyboard. EvoKey lets you build a macro from plain steps, without any code.

- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/no-code-needed-light.png"><img src="docs/images/why/no-code-needed.png" height="24" align="absmiddle" alt="No code needed"></picture>: Pick steps from a list, like "Type text" or "Open an app", fill them in and click Save.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/powerful-light.png"><img src="docs/images/why/powerful.png" height="24" align="absmiddle" alt="Powerful"></picture>: **51 ready-made actions** to pick from. One shortcut can paste an email template, change selected text to UPPERCASE, open your apps and websites, skip a song or lock the PC. Need something that isn't on the list? **Make it yourself** with a Command Prompt or PowerShell command, or add your own script files and use them as macros.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/safe-to-share-light.png"><img src="docs/images/why/safe-to-share.png" height="24" align="absmiddle" alt="Safe to share"></picture>: Every macro you import arrives **turned off** and shows all of its steps, so you can check it before it can do anything.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/clipboard-friendly-light.png"><img src="docs/images/why/clipboard-friendly.png" height="24" align="absmiddle" alt="Clipboard-friendly"></picture>: After pasting a snippet, EvoKey puts back whatever you had copied and keeps the snippet out of Windows' clipboard history.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/always-in-control-light.png"><img src="docs/images/why/always-in-control.png" height="24" align="absmiddle" alt="Always in control"></picture>: Press a macro's shortcut again to stop it. If a step can't do its job, the macro stops there and says why.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/private-by-design-light.png"><img src="docs/images/why/private-by-design.png" height="24" align="absmiddle" alt="Private by design"></picture>: Your macros are in a file on your own computer, with backups of the last 10 days you changed them. **No ads and no tracking.**
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/light-on-your-pc-light.png"><img src="docs/images/why/light-on-your-pc.png" height="24" align="absmiddle" alt="Light on your PC"></picture>: **Practically 0% processor use** while it waits in the background for your shortcuts.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/blazingly-fast-light.png"><img src="docs/images/why/blazingly-fast.png" height="24" align="absmiddle" alt="Blazingly fast"></picture>: EvoKey opens in about a second and runs a macro as soon as you let go of the shortcut. Its engine, [Bun](https://bun.sh), is written in Rust, a **low-level language** that turns into machine code, like C.
- <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/why/easy-to-install-light.png"><img src="docs/images/why/easy-to-install.png" height="24" align="absmiddle" alt="Easy to install"></picture>: One small installer that's done in seconds. **No administrator rights** and no account.

EvoKey doesn't record mouse movements or run different macros in different apps. If you need that, AutoHotkey is the better choice.

<br>

## Screenshots

<div align="center">

| Main menu | Your macros |
|:---:|:---:|
| <img src="docs/images/main-menu.png" width="360" alt="The main menu, with the keys you're pressing shown as key caps"> | <img src="docs/images/macros.png" width="360" alt="The list of macros, each with its shortcut, its steps and a switch to turn it off"> |

<br>

| Editing a macro | Changing the look |
|:---:|:---:|
| <img src="docs/images/editor.png" width="360" alt="Editing a macro that opens Spotify, waits, plays music and opens Gmail"> | <img src="docs/images/change-the-look.gif" width="360" alt="Changing the theme and color in Settings and going back to the main menu to see each one"> |

</div>

<br>

<h3 align="center">Themes</h3>
<p align="center">Pick a Black, Graphite or Light theme and any color you like.</p>
<p align="center">
  <img src="docs/images/themes.png" width="774" alt="The main menu in the Graphite theme with teal, the Light theme with orange and the Black theme with blue">
</p>

<br>

## Install

EvoKey runs on Windows 10 and 11.

1. Download `EvoKey-Setup.exe` from the [latest release](https://github.com/Yakkobi/EvoKey/releases/latest).
2. Open it and click **Install**. It doesn't need administrator rights.

Windows may show "Windows protected your PC", because EvoKey isn't signed with a paid certificate. Click **More info**, then **Run anyway**.

When there's a new version, EvoKey tells you on its main menu.

<br>

## Make a macro

1. Click **New Macro** and give it a name.
2. Click the box under **When I press** and press your shortcut, for example `Ctrl + Alt + S`.
3. Under **EvoKey will**, pick what it should do, for example **Type text**, and fill it in.
4. Click **Add a step** to add more. They run from top to bottom.
5. Click **Save**. Your shortcut now works in every app.

If a key combination can't be recorded because another app reacts to it first, use **Or pick from a list**.

<br>

## What a macro can do

| Step | What it does |
|---|---|
| Press keys | Presses a key or a shortcut, like `Ctrl + Shift + T` |
| Type text | Pastes or types a word, a signature or whole paragraphs |
| Type&nbsp;the&nbsp;date&nbsp;or&nbsp;time | Types today's date or the time, in the format you pick |
| Copy,&nbsp;cut&nbsp;or&nbsp;paste | Also pastes as plain text, without the formatting |
| Change&nbsp;selected&nbsp;text | Makes it UPPERCASE, lowercase, Title Case or Sentence case, removes extra spaces or joins lines |
| Search the web | Looks up the selected text on Google, Bing, DuckDuckGo, YouTube, Wikipedia or Google Maps |
| Open an app | Any app from the Start menu, or any program file |
| Open a website | Opens it in your default browser |
| Open&nbsp;a&nbsp;file&nbsp;or&nbsp;folder | Opens it with the app Windows uses for it |
| Music&nbsp;and&nbsp;volume | Play or pause, next or previous track, volume up or down, mute |
| Windows actions | Show the desktop, minimize, maximize or close the window, take a screenshot, open File Explorer or Task Manager, lock the PC, turn off the screen |
| Click or scroll | Clicks, double-clicks, right-clicks or scrolls where the mouse is |
| Wait | Waits up to a minute before the next step |
| Repeat steps | Does the steps above again, a number of times or until you stop it |
| Run&nbsp;another&nbsp;macro | Uses a macro you already made as a step |
| Run a script | Runs a PowerShell, batch, Python, JavaScript or VBScript file, or a program |
| Run a command | Runs a command in Command Prompt or PowerShell |

### Text that fills itself in

**Type text** and **Open a website** can have words in curly brackets that EvoKey fills in when the macro runs. Pick them from the **Insert** menu under the text.

| Write | To get |
|---|---|
| `{date}` or `{time}` | Today's date or the time, in several formats |
| `{selected}` | The text you selected |
| `{clipboard}` | The text you copied last |
| `{ask:Who is it for?}` | Whatever you answer. EvoKey asks before the macro starts |
| `{result}` | What the last script or command printed, if the macro waited for it |

### Your own scripts

**Run a script** and **Run a command** are for people who know scripting, and can do nearly anything the other steps can't. Choose a script on your PC or write a command, and EvoKey runs it without a window. It can give the script text, such as `{selected}`, and paste or copy what the script prints.

> **Only use scripts and commands you trust.** They can change or delete anything on your PC. Don't download or run one from someone you don't know, or one you don't understand. The same goes for macros other people made: check every step before you turn one on.

<br>

## Tips

- EvoKey keeps running in the system tray when you close its window, so your macros keep working. Turn on **Start with Windows** in Settings to have them ready when you sign in.
- To stop a macro while it runs, press its shortcut again. To turn one off for a while, use its switch in **Macros**.
- To make a similar macro, click the duplicate button on its card. To change the order of your macros, drag a card by its left edge.
- Set a **Shortcut to open EvoKey** in Settings to get to it from any app.
- If you close the window while you're changing a macro, your changes are still there next time.
- **Export macros** saves your macros to a file, and **Import macros** adds them back, on this computer or another one.
- Don't put passwords in a macro. Macros are saved as plain text, so anyone who can open your files can read them. Use a password manager for those.
- Hold Ctrl and turn the mouse wheel to make EvoKey bigger or smaller.

<br>

## Known issues

- Windows warns you the first time, because EvoKey isn't signed.
- It can't press keys or paste in apps that run as administrator.
- An app that is very slow to paste, such as a busy remote desktop, could paste what you had copied before instead.

See [KNOWN_ISSUES.md](KNOWN_ISSUES.md) for the full list and how to report a problem.

<br>

## More

- [FAQ](FAQ.md)
- [Changelog](CHANGELOG.md)
- [Credits](CREDITS.md)

EvoKey is written in TypeScript and JavaScript and built with [Electrobun](https://electrobun.dev) and [Bun](https://bun.sh). Its window uses WebView2, the browser engine already in Windows, which keeps the download small.

<br>

## License

Copyright 2026 Yakkobi. All rights reserved.

You're welcome to download EvoKey and use it for free, at home or at work, and to share the unchanged app with others. The source code is here so you can see what the app does. You may not copy, change or share the code, sell the app, or publish your own version of it without permission. See [LICENSE](LICENSE).
