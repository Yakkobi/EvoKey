# FAQ

## Do I need to know how to code?

No. You pick steps from a list, such as **Type text** or **Open an app**, and fill them in.

## Can I use my own scripts?

Yes. Add a **Run a script** step and choose the file. There's nothing to import: EvoKey runs the script from where it
is, so keep it there. For something short, use **Run a command** and write it right in the step.

- PowerShell, batch and VBScript files work on any PC. Python and JavaScript files need Python or Node.js installed.
- Other kinds, such as AutoHotkey scripts, are opened with their own app. EvoKey can't wait for them or use what they
  print.
- **Text to give it**, under **More options**, reaches the script as its standard input: `$input` in PowerShell,
  `sys.stdin.read()` in Python.
- Scripts run without a window, so they can't ask you anything. Use `{ask:Your question}` in **Text to give it** instead.

## Is it safe to use a script I found online?

Only if you trust where it came from and understand what it does. A script can change or delete anything on your PC, and
EvoKey can't tell a good one from a bad one. The same goes for macros other people share that run scripts or commands.

## Windows says "Windows protected your PC". Is that safe?

Windows shows that for apps that aren't signed with a paid certificate. Click **More info**, then **Run anyway**.

## Do I need administrator rights?

No. EvoKey installs just for your user account.

## Do my macros work when I close the window?

Yes. EvoKey keeps running in the system tray. Windows may hide its icon under the **^** arrow next to the clock.
Right-click the icon to pause your macros or quit. If you'd rather have it quit when you close the window, turn off
**Keep running when closed** in Settings.

## Can I open EvoKey with a shortcut?

Yes. Set one next to **Shortcut to open EvoKey** in Settings. It works in every app, even while your macros are paused.

## Do my macros work after I restart my PC?

Once EvoKey is running. Turn on **Start with Windows** in Settings and it's ready when you sign in.

## Why can't I use the shortcut I want?

Windows or another app may already use it, or it would go off while you're typing. EvoKey tells you which when you
save. Try adding Ctrl + Alt, for example `Ctrl + Alt + S`.

## My shortcut can't be recorded. What do I do?

Another app may be reacting to it first. Use **Or pick from a list** under the shortcut box.

## My macro opens an app, but the text doesn't show up in it. Why?

The app probably wasn't ready yet. Add a **Wait** step of a second or two between **Open an app** and **Type text**.

## My macro doesn't work in one app. Why?

- If the app runs as administrator, Windows doesn't let EvoKey press keys or paste in it.
- If the app doesn't allow pasting, open the **Type text** step and choose **Type it key by key**.
- If a step couldn't do its job, the macro's card in **Macros** says why.

## How do I stop a macro?

Press its shortcut again while it runs. Pausing your macros, turning that macro off, deleting it or opening the macro
editor stops it too. A script it's waiting for is stopped as well,
but one it didn't wait for keeps running.

## What happens if EvoKey crashes?

It starts again by itself after a moment, and tells you the next time you open it. If it crashes again within a minute,
it stays closed, and you can open it from the Start menu. The small second EvoKey in Task Manager is what watches for
this.

## Does EvoKey replace what I copied?

No. When it pastes text, it puts back what you had copied, and it keeps the text out of Windows' clipboard history.

## Can it record what I do and play it back?

No. You build a macro from steps, so it does the same thing every time. It also can't run different macros in
different apps. If you need either one, AutoHotkey is the better choice.

## How do I move my macros to another computer?

Use **Export macros** on the main menu, then **Import macros** on the other computer. They arrive
turned off, and **Turn all on** in **Macros** turns them on together. Script files aren't part of the export, so copy
those yourself.

## Is it safe to import a macro someone else made?

Only if you trust them and have checked it. Every imported macro arrives turned off, and nothing in it can run until you
turn it on. Look at each of its steps first, because even plain key presses and text can open a program and type
commands into it. If you don't understand what a step does, leave the macro off or delete it.

## Can I keep a password in a macro?

Please don't. Macros, their backups and exported files are plain text, so anyone who can open your files can read them.
Use a password manager instead.

## I deleted a macro by mistake. Can I get it back?

Click **Undo** right after deleting it. Later, click **Open** next to **Backups** in Settings to find the copies EvoKey
keeps, and bring one back with **Import macros**.

## Does EvoKey send anything anywhere?

Your macros and settings never leave your computer, and there's no account, no ads and no tracking. When it starts and
once a day after that, EvoKey asks GitHub for the number of the newest version. GitHub sees your IP address then, as any
website you visit does. If you'd rather not have that, turn off **Tell me about new versions** in Settings.

Apart from that, EvoKey only opens the websites and searches you put in a macro. What your own scripts do is up to them.

## Does it work on Mac or Linux?

Not at the moment. EvoKey is made for Windows 10 and 11.

## How do I update it?

EvoKey says on its main menu when there's a new version. Click **Download**, and open the file when your browser is done.
Your macros and settings stay as they are. To look for a new version yourself, click **Check now** at the bottom of
Settings.

## How do I remove it completely?

Uninstall EvoKey from **Settings > Apps > Installed apps** in Windows. Your macros are kept in case you install it
again. To delete them too, delete the folder `%LOCALAPPDATA%\evokey.app`.
