param([switch]$Unsigned)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if ($env:GITHUB_ACTIONS -eq 'true') {
    $signingSecret = $env:AZURE_CLIENT_SECRET
    Remove-Item Env:AZURE_CLIENT_SECRET -ErrorAction SilentlyContinue
}
if ($Unsigned -and ($env:WORKSHOP_CERT_THUMBPRINT -or $env:WORKSHOP_SIGNING_ACCOUNT -or
    $env:WORKSHOP_SIGNING_ENDPOINT -or $env:WORKSHOP_SIGNING_PROFILE -or $env:WORKSHOP_SIGNING_SUBJECT)) {
    throw 'Signing configuration found. Refusing to downgrade to an unsigned build.'
}
if (-not $Unsigned -and -not $env:WORKSHOP_CERT_THUMBPRINT) {
    & "$PSScriptRoot\prepare-signing.ps1"
}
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
$main = 'out\little-workshop.exe'
Copy-Item -LiteralPath 'target\release\little-workshop.exe' -Destination $main -Force
$name = "LittleWorkshop-$version-windows-x64-setup"
$staged = "out\$name.exe"
$exe = if ($Unsigned) { "dist\$name-unsigned.exe" } else { "dist\$name.exe" }
$defines = @("/DVERSION=$version")
try {
    if ($Unsigned) {
        Write-Warning 'Unsigned build for local testing only. Not eligible for release.'
    } else {
        if ($signingSecret) { $env:AZURE_CLIENT_SECRET = $signingSecret }
        & "$PSScriptRoot\authenticode.ps1" -Path $main
        $defines += '/DSIGN_UNINSTALLER'
    }
    & $nsis /V3 /INPUTCHARSET UTF8 @defines packaging/workshop.nsi
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $staged)) { throw "NSIS failed ($LASTEXITCODE)" }
    if (-not $Unsigned) { & "$PSScriptRoot\authenticode.ps1" -Path $staged }
    Move-Item -LiteralPath $staged -Destination $exe -Force
} finally {
    # Never pass the CI signing credential to an installer or to the installed app.
    if ($env:GITHUB_ACTIONS -eq 'true') { Remove-Item Env:AZURE_CLIENT_SECRET -ErrorAction SilentlyContinue }
}
if ($env:GITHUB_ACTIONS -eq 'true') {
    $setup = Start-Process -FilePath $exe -ArgumentList '/S' -PassThru -Wait
    if ($setup.ExitCode -ne 0) { throw "Installer failed ($($setup.ExitCode))" }
    $installed = Join-Path $env:LOCALAPPDATA 'Programs\LittleWorkshop\little-workshop.exe'
    if ((Get-FileHash $installed).Hash -ne (Get-FileHash $main).Hash) {
        throw 'Installed EXE mismatch'
    }
    if (-not (Test-Path (Join-Path (Split-Path $installed) 'Uninstall.exe'))) { throw 'Missing uninstaller' }
    $photo = Join-Path (Split-Path $installed) 'PhotoCraft\photocraft.exe'
    if ((Get-FileHash $photo).Hash -ne (Get-FileHash 'out\PhotoCraft\photocraft.exe').Hash) {
        throw 'Installed PhotoCraft mismatch'
    }
    Write-Host 'Verified silent per-user installation.'
}
