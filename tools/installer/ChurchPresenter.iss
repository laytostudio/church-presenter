; Church Presenter - Setup wizard (Inno Setup 6)
; Built by tools\build.py, which passes /DAppVersion=... /DStageDir=... /DOutDir=...
;
; Installs for the current Windows user (no administrator password needed), like many modern apps:
;   %LOCALAPPDATA%\Programs\Church Presenter
; Updates (from the app's "Install update" button) run this same file with /SILENT /UPDATE=1:
; the program is replaced, your songs, pictures, own Bibles, services and settings are kept,
; and Church Presenter opens again by itself.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef StageDir
  #define StageDir "..\..\Setup files\_build\Church Presenter"
#endif
#ifndef OutDir
  #define OutDir "..\..\Setup files"
#endif
#define AppName "Church Presenter"

[Setup]
AppId={{6F0C2B7A-3C1E-4B8E-9E4A-CB1C2A7D5E01}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Church Presenter
AppComments=Bible verses, hymns, songs, Order of Service, media and timers for the projector and vMix.
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} Setup
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
WizardStyle=modern
WizardSizePercent=110
SetupIconFile=..\..\app\web\icon.ico
UninstallDisplayIcon={app}\app\web\icon.ico
UninstallDisplayName={#AppName}
OutputDir={#OutDir}
OutputBaseFilename=Church Presenter Setup {#AppVersion}
Compression=lzma2/ultra64
SolidCompression=yes
CloseApplications=force
CloseApplicationsFilter=*.exe,*.dll,*.pyd
RestartApplications=no
ShowLanguageDialog=no
UsedUserAreasWarning=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0

[Messages]
WelcomeLabel2=This will install [name/ver] on your computer.%n%nShow Bible verses, hymns and songs, your Order of Service, pictures, videos and timers on the projector and in vMix.%n%nIt is recommended that you close other applications before continuing.
FinishedLabel=[name] is installed.%n%nOpen it any time from the [name] icon on your Desktop or in the Start menu.

[Tasks]
Name: "desktopicon"; Description: "Put a {#AppName} icon on the Desktop"; GroupDescription: "Shortcuts:"

[InstallDelete]
; version 1 used its own PowerShell uninstaller; this Setup replaces it
Type: files; Name: "{app}\uninstall.ps1"
Type: files; Name: "{userprograms}\{#AppName}\Uninstall {#AppName}.lnk"
Type: filesandordirs; Name: "{app}\app\web"
Type: filesandordirs; Name: "{app}\app\__pycache__"

[Files]
; the program itself: always replaced
Source: "{#StageDir}\python\*"; DestDir: "{app}\python"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\app\server.py"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#StageDir}\app\ndi.py"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#StageDir}\app\version.txt"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "{#StageDir}\app\web\*"; DestDir: "{app}\app\web"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#StageDir}\app\bibles\*"; DestDir: "{app}\app\bibles"; Excludes: "BM.json"; Flags: ignoreversion
; the Yoruba 1900 Bible can be corrected on this computer: never overwrite those corrections
Source: "{#StageDir}\app\bibles\BM.json"; DestDir: "{app}\app\bibles"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "{#StageDir}\HOW TO USE.txt"; DestDir: "{app}"; Flags: ignoreversion isreadme
Source: "{#StageDir}\Start Church Presenter.bat"; DestDir: "{app}"; Flags: ignoreversion
; your own things: only added when missing, never overwritten, kept when uninstalling
Source: "{#StageDir}\songs\*"; DestDir: "{app}\songs"; Flags: onlyifdoesntexist uninsneveruninstall recursesubdirs createallsubdirs skipifsourcedoesntexist

[Dirs]
Name: "{app}\songs"; Flags: uninsneveruninstall
Name: "{app}\backgrounds"; Flags: uninsneveruninstall
Name: "{app}\my bibles"; Flags: uninsneveruninstall
Name: "{app}\data"; Flags: uninsneveruninstall

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\app\server.py"""; WorkingDir: "{app}\app"; IconFilename: "{app}\app\web\icon.ico"; Comment: "Show Bible verses and songs on the projector and in vMix"
Name: "{group}\How to use {#AppName}"; Filename: "{app}\HOW TO USE.txt"
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\app\server.py"""; WorkingDir: "{app}\app"; IconFilename: "{app}\app\web\icon.ico"; Comment: "Show Bible verses and songs on the projector and in vMix"; Tasks: desktopicon

[Run]
; normal install: a "Open Church Presenter now" box on the last page
Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\app\server.py"""; WorkingDir: "{app}\app"; Description: "Open {#AppName} now"; Flags: nowait postinstall skipifsilent
; automatic update (silent): start it again by itself; the open window reconnects to it
Filename: "{app}\python\pythonw.exe"; Parameters: """{app}\app\server.py"" --restarting --no-window"; WorkingDir: "{app}\app"; Flags: nowait; Check: IsUpdate

[UninstallDelete]
Type: filesandordirs; Name: "{app}\app\__pycache__"
Type: filesandordirs; Name: "{app}\python"
Type: filesandordirs; Name: "{app}\app\web"

[Code]
function IsUpdate(): Boolean;
begin
  Result := ExpandConstant('{param:UPDATE|0}') = '1';
end;

// Close a running Church Presenter from this folder, so its files can be replaced.
procedure CloseRunningApp();
var
  Code: Integer;
begin
  Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
    '-NoProfile -ExecutionPolicy Bypass -Command "Get-CimInstance Win32_Process -Filter ''Name=''''pythonw.exe'''' OR Name=''''python.exe'''''' | ' +
    'Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith(''' + ExpandConstant('{app}') + ''', [StringComparison]::OrdinalIgnoreCase) } | ' +
    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"',
    '', SW_HIDE, ewWaitUntilTerminated, Code);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  CloseRunningApp();
  // remove the Settings > Apps entry of version 1 (this Setup adds its own)
  RegDeleteKeyIncludingSubkeys(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\ChurchPresenter');
  Result := '';
end;

function InitializeUninstall(): Boolean;
begin
  Result := True;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    CloseRunningApp();
end;
