[Setup]
AppId={{68C7C653-C945-4794-9EF8-5EE1B2F757BD}
AppName=Brackenreach
AppVersion={#GameVersion} Alpha
VersionInfoVersion={#GameVersion}.0
AppPublisher=Fenlatch Games
AppPublisherURL=https://github.com/Girf1/Brackenreach-Alpha
DefaultDirName={localappdata}\Programs\Fenlatch Games\Brackenreach
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
OutputBaseFilename=Brackenreach-Setup
CloseApplications=yes
RestartApplications=no
ArchiveExtraction=basic

[Tasks]
Name: "unrealstudio"; Description: "Add the Unreal Studio shortcut (requires Unreal Editor 5 and Node.js)"; Flags: unchecked

[Files]
; The build script supplies only the reviewed files in release-files.txt here.
Source: "{#GameRoot}\*"; DestDir: "{app}\game"; Excludes: "LICENSE"; Flags: ignoreversion recursesubdirs
Source: "{#GameRoot}\LICENSE"; DestDir: "{app}\game"; DestName: "LICENSE.txt"; Flags: ignoreversion
; PrepareToInstall stages the verified publisher archive in Setup's temporary directory.
Source: "{tmp}\python-runtime\*"; DestDir: "{app}\python"; Excludes: "pythonw.exe,python.cat"; ExternalSize: 23_743_592; Flags: external ignoreversion

[Icons]
Name: "{autoprograms}\Brackenreach"; Filename: "{app}\python\python.exe"; Parameters: "-B -m brackenreach --installed --open"; WorkingDir: "{app}\game"
Name: "{autoprograms}\Brackenreach (Built-in Narration)"; Filename: "{app}\python\python.exe"; Parameters: "-B -m brackenreach --installed --built-in --open"; WorkingDir: "{app}\game"
Name: "{autoprograms}\Brackenreach (Unreal Studio)"; Filename: "{app}\python\python.exe"; Parameters: "-B -m graphics.studio --installed"; WorkingDir: "{app}\game"; Tasks: unrealstudio

[Run]
Filename: "{app}\python\python.exe"; Parameters: "-B -m brackenreach --installed --open"; WorkingDir: "{app}\game"; Description: "Play Brackenreach with local Qwen"; Flags: nowait postinstall skipifsilent

[Code]
const
  PythonArchive = 'python-3.14.10-embed-amd64.zip';
  PythonURL = 'https://www.python.org/ftp/python/3.14.10/python-3.14.10-embed-amd64.zip';
  PythonSHA256 = '90905e64a840557d8c1bc4f5b74db3d7ee85e3ffb217611cac1c7813acea4159';

var
  PythonDownload: TDownloadWizardPage;
  PythonReady: Boolean;

procedure InitializeWizard;
begin
  WizardForm.ReadyLabel.Caption :=
    'Setup needs internet access to download the Windows Python runtime from python.org.';
  PythonDownload := CreateDownloadPage(
    'Get the Python runtime', 'Setup downloads and verifies Python 3.14.10 from python.org.', nil);
  PythonDownload.ShowBaseNameInsteadOfUrl := True;
end;

procedure StagePython;
var
  RuntimePath, PowerShell, Unpack: String;
  ExitCode: Integer;
begin
  RuntimePath := ExpandConstant('{tmp}\python-runtime');
  PowerShell := ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe');
  Unpack := '$ErrorActionPreference=''Stop''; Add-Type -AssemblyName System.IO.Compression.FileSystem; ' +
    '[IO.Compression.ZipFile]::ExtractToDirectory(''' + PythonArchive + ''', ''python-runtime'')';

  if DirExists(RuntimePath) and not DelTree(RuntimePath, True, True, True) then
    RaiseException('Setup could not clear its temporary runtime folder.');
  if not Exec(PowerShell, '-NoProfile -NonInteractive -Command ' + AddQuotes(Unpack), ExpandConstant('{tmp}'),
    SW_HIDE, ewWaitUntilTerminated, ExitCode) then
    RaiseException('Windows could not start the system ZIP extractor.');
  if ExitCode <> 0 then
    RaiseException('Windows could not unpack the verified Python archive.');
  if not FileExists(RuntimePath + '\LICENSE.txt') then
    RaiseException('The verified Python archive is missing its license.');

  { Keep imports isolated to the downloaded standard library and installed game. }
  if not SaveStringToFile(RuntimePath + '\python314._pth',
    'python314.zip' + #13#10 + '.' + #13#10 + '..\game' + #13#10, False) then
    RaiseException('Setup could not configure the private Python runtime.');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if PythonReady then
    Exit;

  PythonDownload.Clear;
  PythonDownload.Add(PythonURL, PythonArchive, PythonSHA256);
  PythonDownload.Show;
  try
    try
      PythonDownload.Download;
      StagePython;
      PythonReady := True;
    except
      if PythonDownload.AbortedByUser then
        Result := 'The Python runtime download was canceled.'
      else
        Result := 'Setup could not prepare Python from python.org. ' + GetExceptionMessage;
    end;
  finally
    PythonDownload.Hide;
  end;
end;
