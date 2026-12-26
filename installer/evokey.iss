; Makes dist\EvoKey-Setup.exe. Started by scripts\build-installer.ts.

[Setup]
AppId={{6B0E3F0C-52C7-4C1B-9B0E-2D1A7E8C4F35}
AppName=EvoKey
AppVersion={#AppVersion}
AppVerName=EvoKey
AppPublisher=Yakkobi
AppPublisherURL=https://github.com/Yakkobi/EvoKey
DefaultDirName={localappdata}\Programs\EvoKey
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
OutputDir=..\dist
OutputBaseFilename=EvoKey-Setup
SetupIconFile=..\src\mainview\Assets\evokey.ico
UninstallDisplayIcon={app}\bin\launcher.exe
WizardStyle=modern
Compression=lzma2/fast
SolidCompression=yes
CloseApplications=no

[Tasks]
Name: desktopicon; Description: "Add EvoKey to the desktop"

[Messages]
WizardSelectTasks=Install EvoKey
SelectTasksDesc=This only takes a few seconds.
SelectTasksLabel2=EvoKey is added to your Start menu. When you're ready, click Install.
FinishedLabel=EvoKey is ready to use.

[InstallDelete]
Type: filesandordirs; Name: "{app}\bin"
Type: filesandordirs; Name: "{app}\Resources"

[Files]
Source: "{#AppFolder}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\EvoKey"; Filename: "{app}\bin\launcher.exe"
Name: "{autodesktop}\EvoKey"; Filename: "{app}\bin\launcher.exe"; Tasks: desktopicon

[Registry]
; EvoKey adds this itself when "Start with Windows" is on.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "EvoKey"; Flags: dontcreatekey uninsdeletevalue

[Run]
Filename: "{app}\bin\launcher.exe"; Description: "Open EvoKey"; Flags: nowait postinstall skipifsilent
; A silent update, such as with winget, starts EvoKey again if it was running.
Filename: "{app}\bin\launcher.exe"; Parameters: "--hidden"; Flags: nowait skipifnotsilent; Check: WasEvoKeyRunning

[UninstallRun]
Filename: "{app}\bin\launcher.exe"; Parameters: "--quit"; RunOnceId: "QuitEvoKey"

[UninstallDelete]
; Saved macros are kept, in case EvoKey is installed again.
Type: filesandordirs; Name: "{localappdata}\evokey.app\stable\WebView2"
Type: dirifempty; Name: "{localappdata}\evokey.app\stable"
Type: files; Name: "{app}\bin\app.log"
Type: dirifempty; Name: "{app}\bin"
Type: dirifempty; Name: "{app}"

[Code]
const
  WebViewKey = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';
  WebViewUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';

var
  WasRunning: Boolean;

function WasEvoKeyRunning(): Boolean;
begin
  Result := WasRunning;
end;

function HasWebView(): Boolean;
var
  Version: String;
begin
  Result :=
    (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + WebViewKey, 'pv', Version) or
     RegQueryStringValue(HKCU, 'Software\' + WebViewKey, 'pv', Version)) and
    (Version <> '') and (Version <> '0.0.0.0');
end;

function InitializeSetup(): Boolean;
var
  ErrorCode: Integer;
begin
  Result := True;
  if not HasWebView() then
    if SuppressibleMsgBox('EvoKey needs Microsoft Edge WebView2, a free part of Windows that is missing on this computer.' + #13#10#13#10 +
      'Download it now? Run the download, then come back to this window.', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      ShellExec('open', WebViewUrl, '', '', SW_SHOWNORMAL, ewNoWait, ErrorCode);
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpSelectTasks then
    WizardForm.NextButton.Caption := SetupMessage(msgButtonInstall);
end;

{ Files can't be replaced while an older EvoKey is still running. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Launcher: String;
  ResultCode: Integer;
begin
  Result := '';
  { EvoKey has this pipe open while it runs, so a second copy can find it. }
  WasRunning := FileExists('\\.\pipe\EvoKey-' + GetUserNameString);
  Launcher := ExpandConstant('{app}\bin\launcher.exe');
  if FileExists(Launcher) then
    Exec(Launcher, '--quit', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;
