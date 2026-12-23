$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
New-Item -ItemType Directory -Force -Path dist | Out-Null
$bootstrap = Join-Path $PWD 'build\MicrosoftEdgeWebview2Setup.exe'
Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $bootstrap
$signature = Get-AuthenticodeSignature -FilePath $bootstrap
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {
    throw 'The WebView2 installer does not have a valid Microsoft signature.'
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
    Write-Host 'Verified silent per-user installation.'
}
