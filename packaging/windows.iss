; Windows installer, built by scripts/package.js with Inno Setup.
; Installs for the current user, so it needs no administrator.

[Setup]
AppId={{8B0E6E0B-6E8D-4D0B-9C39-2C6B7E5F5C02}
AppName=SSCE2
AppVersion={#Version}
AppPublisher=HamptonNorth
AppPublisherURL=https://github.com/HamptonNorth/ssce2
DefaultDirName={localappdata}\Programs\SSCE2
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\icons\icon.ico
UninstallDisplayIcon={app}\ssce2.exe
UninstallDisplayName=SSCE2
ChangesAssociations=yes
CloseApplications=yes
RestartApplications=no
Compression=lzma2
SolidCompression=yes
OutputDir=..\dist
OutputBaseFilename={#OutputName}

[Files]
Source: "..\dist\ssce2.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\SSCE2"; Filename: "{app}\ssce2.exe"; Comment: "Annotate screenshots and images"

[Registry]
; .ssce files open in SSCE2
Root: HKCU; Subkey: "Software\Classes\.ssce"; ValueType: string; ValueData: "SSCE2.Drawing"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SSCE2.Drawing"; ValueType: string; ValueData: "SSCE image"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\SSCE2.Drawing\DefaultIcon"; ValueType: string; ValueData: "{app}\ssce2.exe,0"
Root: HKCU; Subkey: "Software\Classes\SSCE2.Drawing\shell\open\command"; ValueType: string; ValueData: """{app}\ssce2.exe"" ""%1"""
; "Open with" offers SSCE2 for images, without changing the default app
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe"; ValueType: string; ValueName: "FriendlyAppName"; ValueData: "SSCE2"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\shell\open\command"; ValueType: string; ValueData: """{app}\ssce2.exe"" ""%1"""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".png"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".jpg"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".jpeg"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".gif"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".webp"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\Applications\ssce2.exe\SupportedTypes"; ValueType: string; ValueName: ".bmp"; ValueData: ""

[Run]
Filename: "{app}\ssce2.exe"; Description: "Open SSCE2"; Flags: nowait postinstall skipifsilent
