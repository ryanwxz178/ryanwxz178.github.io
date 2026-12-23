$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$version = (Select-String -Path Cargo.toml -Pattern '^version = "([0-9.]+)"$').Matches[0].Groups[1].Value
New-Item -ItemType Directory -Force -Path dist | Out-Null
python scripts/companion.py windows out/PhotoCraft
if ($LASTEXITCODE -ne 0) { throw 'Could not stage PhotoCraft' }

# CI machines have development runtimes preinstalled. A successful startup there
# cannot establish that the program will load on a new user's Windows machine.
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$tools = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $tools) { throw 'Could not locate Visual C++ build tools' }
$dumpbin = Get-ChildItem -Path "$tools\VC\Tools\MSVC\*\bin\Hostx64\x64\dumpbin.exe" -File |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
if (-not $dumpbin) { throw 'Could not locate dumpbin.exe' }
foreach ($file in @('target\release\little-workshop.exe', 'out\PhotoCraft\photocraft.exe', 'out\PhotoCraft\photocraft-cli.exe')) {
    $deps = & $dumpbin /NOLOGO /DEPENDENTS $file
    if ($LASTEXITCODE -ne 0 -or -not ($deps -match 'kernel32\.dll')) { throw "Cannot audit $file" }
    $unexpected = $deps -match '^\s*(?:vcruntime|msvcp\d|msvcr\d|concrt\d|vcomp\d|WebView2|libcef|WebKit)[^ ]*\.dll\s*$'
    if ($unexpected) { throw "$file requires external runtime $unexpected" }
    Write-Host "Checked the native DLL imports for $file"
}

$nsis = Join-Path ${env:ProgramFiles(x86)} 'NSIS\makensis.exe'
if (-not (Test-Path $nsis)) { $nsis = (Get-Command makensis.exe).Source }
& $nsis /V3 /INPUTCHARSET UTF8 "/DVERSION=$version" packaging/workshop.nsi
if ($LASTEXITCODE -ne 0) { throw "NSIS failed ($LASTEXITCODE)" }
$exe = "dist\LittleWorkshop-$version-windows-x64-setup.exe"
if (-not (Test-Path $exe)) { throw "Missing $exe" }
if ($env:GITHUB_ACTIONS -eq 'true') {
    $setup = Start-Process -FilePath $exe -ArgumentList '/S' -PassThru -Wait
    if ($setup.ExitCode -ne 0) { throw "Installer failed ($($setup.ExitCode))" }
    $installed = Join-Path $env:LOCALAPPDATA 'Programs\LittleWorkshop\little-workshop.exe'
    if ((Get-FileHash $installed).Hash -ne (Get-FileHash 'target\release\little-workshop.exe').Hash) {
        throw 'Installed EXE mismatch'
    }
    if (-not (Test-Path (Join-Path (Split-Path $installed) 'Uninstall.exe'))) { throw 'Missing uninstaller' }
    $photo = Join-Path (Split-Path $installed) 'PhotoCraft\photocraft.exe'
    if ((Get-FileHash $photo).Hash -ne (Get-FileHash 'out\PhotoCraft\photocraft.exe').Hash) {
        throw 'Installed PhotoCraft mismatch'
    }
    Write-Host 'Verified silent per-user installation.'
}
