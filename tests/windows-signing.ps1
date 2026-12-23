# Offline contract tests. Run in a dedicated pwsh process, never with real signing keys.
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..'
$sign = Join-Path $root 'scripts/authenticode.ps1'
$work = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName()))
$setup = Join-Path $work 'test setup.exe'
$uninstaller = Join-Path $work 'nsis.tmp'
$trace = [Collections.Generic.List[string]]::new()
$cert = @{ Subject = 'CN=Test Publisher'; Issuer = 'CN=Issuer'; Thumbprint = 'A' * 40 }
$signature = @{ SignerCertificate = $cert; Status = 'Valid'; SignatureType = 'Authenticode'; TimeStamperCertificate = @{} }
function Get-ChildItem {
    # Return a PowerShell function instead of invoking a system executable.
    [pscustomobject]@{ FullName = 'Invoke-TestSignTool'; Directory = @{ Parent = @{ Name = '10.0.26100.0' } } }
}
function Invoke-TestSignTool {
    $trace.Add(($args -join ' '))
    $global:LASTEXITCODE = if ($args[0] -eq $fail) { 2 } else { 0 }
}
function Get-AuthenticodeSignature { $signature }
function Assert-Rejected([scriptblock]$Operation, [string]$Pattern) {
    try { & $Operation } catch {
        if ($_.Exception.Message -notmatch $Pattern) { throw }
        return
    }
    throw "Unexpected success, expected $Pattern"
}

try {
    ${env:ProgramFiles(x86)} = $work.FullName
    foreach ($name in 'CERT_THUMBPRINT','SIGNING_ACCOUNT','SIGNING_PROFILE','SIGNING_ENDPOINT','SIGNING_SUBJECT') {
        Remove-Item "Env:WORKSHOP_$name" -ErrorAction SilentlyContinue
    }
    Set-Content -LiteralPath $setup -Value 'fixture'
    Copy-Item $setup $uninstaller
    Assert-Rejected { & $sign -Path $setup } 'requires an account'
    $env:WORKSHOP_CERT_THUMBPRINT = $cert.Thumbprint
    & $sign -Path $uninstaller
    if ($trace.Count -ne 2 -or $trace[0] -notlike 'sign /fd SHA256 /tr * /td SHA256 /sha1 *nsis.tmp.exe' -or
        $trace[1] -notlike 'verify /pa /all /tw *nsis.tmp.exe' -or !(Test-Path $uninstaller)) {
        throw "Uninstaller signing sequence incorrect: $trace"
    }
    $env:WORKSHOP_SIGNING_ACCOUNT = 'sample'
    Assert-Rejected { & $sign -Path $setup } 'Supply one'
    Remove-Item Env:WORKSHOP_CERT_THUMBPRINT
    $env:WORKSHOP_SIGNING_SUBJECT = $cert.Subject
    $trace.Clear()
    & $sign -Path $setup
    if ($trace[0] -notlike 'sign /fd SHA256 /tr * /td SHA256 /dlib *Azure.CodeSigning.Dlib.dll /dmdf *metadata.json *test setup.exe') {
        throw "Wrong Artifact Signing command: $trace"
    }
    $trace.Clear()
    & $sign -Path $setup -VerifyOnly
    if ($trace.Count -ne 1 -or $trace[0] -notlike 'verify *') { throw 'Unexpected signing during verification' }

    $fail = 'sign'
    Assert-Rejected { & $sign -Path $uninstaller } 'signing or timestamping failed'
    if (!(Test-Path $uninstaller)) { throw 'Temporary NSIS path not restored' }
    $fail = 'verify'
    Assert-Rejected { & $sign -Path $setup } 'verification failed'
    $fail = ''
    $env:WORKSHOP_SIGNING_SUBJECT = 'CN=Another Publisher'
    Assert-Rejected { & $sign -Path $setup -VerifyOnly } 'Invalid publisher'
    $env:WORKSHOP_SIGNING_SUBJECT = $cert.Subject
    $signature.Status = 'NotTrusted'
    Assert-Rejected { & $sign -Path $setup -VerifyOnly } 'Invalid publisher'
    $signature.Status = 'Valid'
    $signature.TimeStamperCertificate = $null
    Assert-Rejected { & $sign -Path $setup -VerifyOnly } 'Invalid publisher'
    Assert-Rejected { & "$root/scripts/windows.ps1" -Unsigned } 'Refusing to downgrade'
    Write-Host 'Passed offline Windows signing checks'
} finally {
    Remove-Item $work -Recurse -Force
}
