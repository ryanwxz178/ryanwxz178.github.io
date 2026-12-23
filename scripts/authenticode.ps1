# Called by windows.ps1 and NSIS (!uninstfinalize runs before embedding the uninstaller).
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Path,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$file = (Get-Item -LiteralPath $Path -ErrorAction Stop).FullName
# NSIS supplies a temporary file which can have no extension. Use the PE
# extension for both SignTool and PowerShell, then return the verified bytes.
if (-not $VerifyOnly -and [IO.Path]::GetExtension($file) -ne '.exe') {
    [IO.File]::Move($file, "$file.exe")
    try {
        & $PSCommandPath -Path "$file.exe"
    } finally {
        [IO.File]::Move("$file.exe", $file)
    }
    return
}
$thumbprint = $env:WORKSHOP_CERT_THUMBPRINT
$subject = $env:WORKSHOP_SIGNING_SUBJECT
if ($thumbprint) {
    if ($thumbprint -notmatch '^[0-9a-f]{40}$' -or $env:WORKSHOP_SIGNING_ACCOUNT) {
        throw 'Supply one Windows certificate thumbprint or one Artifact Signing account.'
    }
} elseif (-not $env:WORKSHOP_SIGNING_ACCOUNT -or [string]::IsNullOrWhiteSpace($subject)) {
    throw 'Artifact Signing requires an account and the expected certificate subject.'
}

$sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$tool = Get-ChildItem "$sdk\10.*\x64\signtool.exe" -File |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending |
    Select-Object -First 1 -ExpandProperty FullName
if (-not $tool) { throw 'Install the Windows SDK x64 signing tools.' }

if (-not $VerifyOnly) {
    if ($thumbprint) {
        # /sha1 selects a certificate in CurrentUser\My, not the file digest.
        $identity = @('/sha1', $thumbprint)
        $timestamp = 'http://timestamp.digicert.com'
    } else {
        $client = Join-Path $PSScriptRoot '..\out\signing'
        $identity = @('/dlib', "$client\bin\x64\Azure.CodeSigning.Dlib.dll", '/dmdf', "$client\metadata.json")
        $timestamp = 'http://timestamp.acs.microsoft.com'
    }
    & $tool sign /fd SHA256 /tr $timestamp /td SHA256 @identity $file
    if ($LASTEXITCODE -ne 0) { throw "Authenticode signing or timestamping failed for $file" }
}
& $tool verify /pa /all /tw $file
if ($LASTEXITCODE -ne 0) { throw "Authenticode verification failed for $file" }
$signature = Get-AuthenticodeSignature -LiteralPath $file
$cert = $signature.SignerCertificate
if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
    -not $signature.TimeStamperCertificate -or -not $cert -or $cert.Subject -eq $cert.Issuer -or
    ($thumbprint -and $cert.Thumbprint -ne $thumbprint) -or ($subject -and $cert.Subject -cne $subject)) {
    throw "Invalid publisher, trust chain or timestamp for $file"
}
Write-Host "Verified $file ($($cert.Subject))"
