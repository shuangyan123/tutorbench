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
    $global:LASTEXITCODE=0
    & $Entry -VerifyOnly:$VerifyOnly -AuthorizeLive:$AuthorizeLive -Resume:$Resume
    $code=$LASTEXITCODE
} catch {
    # 记录调用位置和异常分类。错误正文可能包含路径、运行环境或敏感数据。
    $name=[IO.Path]::GetFileName($_.InvocationInfo.ScriptName)
    if ($name -cnotin 'Run-PQ01-P1.ps1','New-ProviderTask.ps1','Invoke-ProviderTask.ps1','Common.ps1','Start-ProviderTask.ps1') {
        $name='unclassified'
    }
    $failure=[ordered]@{script=$name;line=$_.InvocationInfo.ScriptLineNumber;
        category=$_.CategoryInfo.Category.ToString();exceptionClass=$_.Exception.GetType().Name}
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
