#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Entry,
    [Parameter(Mandatory)][string]$Receipt,
    [switch]$VerifyOnly,
    [switch]$AuthorizeLive,
    [switch]$Resume
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$utility=[IO.Path]::Combine($PSHOME,'Modules','Microsoft.PowerShell.Utility','Microsoft.PowerShell.Utility.psd1')
Import-Module -Name $utility -ErrorAction Stop
$null=Get-Command Get-FileHash -ErrorAction Stop
if (Test-Path -LiteralPath $Receipt) { throw 'Diagnostic receipt path already exists.' }
$started=[DateTimeOffset]::UtcNow.ToString('o')
$code=1
$failure=$null
try {
    . (Join-Path $PSScriptRoot 'PowerShellEncoding.ps1')
    $entryFile = Get-Item -LiteralPath $Entry
    $files = @($entryFile.FullName)
    $doctor = Join-Path $entryFile.DirectoryName 'Launcher-Doctor.ps1'
    if ([IO.File]::Exists($doctor)) { $files += $doctor }
    $launcher = Join-Path $entryFile.DirectoryName 'launcher'
    if ([IO.Directory]::Exists($launcher)) {
        $files += @(Get-ChildItem -LiteralPath $launcher -Recurse -File | Where-Object {
            $_.Extension -in '.ps1','.psm1','.psd1'
        } | ForEach-Object { $_.FullName })
    }
    Assert-Pq01PowerShellEncoding $files
    $global:LASTEXITCODE=0
    & $Entry -VerifyOnly:$VerifyOnly -AuthorizeLive:$AuthorizeLive -Resume:$Resume
    $code=$LASTEXITCODE
} catch {
    # Keep the error body out of the receipt.
    $record = $_
    $scriptFile = [IO.Path]::GetFileName([string]$record.InvocationInfo.ScriptName)
    if ($scriptFile -cnotin 'Run-PQ01-P1.ps1','New-ProviderTask.ps1','Invoke-ProviderTask.ps1','Common.ps1','Start-ProviderTask.ps1','PowerShellEncoding.ps1') {
        $scriptFile='unclassified'
    }
    $failure=[ordered]@{script=$scriptFile;line=$record.InvocationInfo.ScriptLineNumber;
        category=$record.CategoryInfo.Category.ToString();exceptionClass=$record.Exception.GetType().Name}
    Write-Host 'P1 console stopped. Use the local structured diagnostic receipt.'
} finally {
    $status=[ordered]@{stage='P1_CONSOLE_EXIT';startedUtc=$started;finishedUtc=[DateTimeOffset]::UtcNow.ToString('o');
        powershell=$PSVersionTable.PSVersion.ToString();exitCode=$code;failure=$failure}
    $stream=[IO.File]::Open($Receipt,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {
        $bytes=[Text.Encoding]::UTF8.GetBytes(($status | ConvertTo-Json -Compress))
        $stream.Write($bytes,0,$bytes.Length)
        $stream.Flush($true)
    } finally { $stream.Dispose() }
}
exit $code
