# Microsoft Artifact Signing client, with a pinned plugin and no exported private key.
$ErrorActionPreference = 'Stop'
if ($env:WORKSHOP_SIGNING_ENDPOINT -notmatch '^https://[a-z0-9-]+\.codesigning\.azure\.net/?$' -or
    -not $env:WORKSHOP_SIGNING_ACCOUNT -or -not $env:WORKSHOP_SIGNING_PROFILE -or
    -not $env:WORKSHOP_SIGNING_SUBJECT -or $env:WORKSHOP_CERT_THUMBPRINT) {
    throw 'Incomplete or conflicting Artifact Signing configuration.'
}
$archive = Join-Path $PSScriptRoot '..\out\signing.zip'
$client = Join-Path $PSScriptRoot '..\out\signing'
$url = 'https://api.nuget.org/v3-flatcontainer/microsoft.trusted.signing.client/1.0.95/microsoft.trusted.signing.client.1.0.95.nupkg'
Invoke-WebRequest -Uri $url -OutFile $archive
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '3bfcf1e0a3cb42af1692f0a8ed45c15de070c2de86f28a59b2795d904d8a920f') {
    throw 'Artifact Signing client digest mismatch.'
}
[IO.Compression.ZipFile]::ExtractToDirectory($archive, $client)
@{
    Endpoint = $env:WORKSHOP_SIGNING_ENDPOINT
    CodeSigningAccountName = $env:WORKSHOP_SIGNING_ACCOUNT
    CertificateProfileName = $env:WORKSHOP_SIGNING_PROFILE
} | ConvertTo-Json | Set-Content -LiteralPath "$client\metadata.json" -Encoding utf8NoBOM
