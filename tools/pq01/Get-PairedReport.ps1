#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$BindingDirectory,
    [string]$RunDirectory,
    [string]$NodeExecutable = 'node.exe',
    [switch]$Json,
    [string]$OutputPath
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# 归档报告器只读打开账本，并核验冻结绑定。
$entry = (Get-Item -LiteralPath (Join-Path $BindingDirectory 'report.mjs')).FullName
$node = (Get-Command $NodeExecutable -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$arguments = @('--', $entry)
if ($RunDirectory) {
    $run = Get-Item -LiteralPath $RunDirectory
    if (!$run.PSIsContainer) { throw 'RunDirectory must be a directory.' }
    $arguments += $run.FullName
}

# .NET Framework 只接受命令行字符串。这里传递的路径不会包含引号。
# 路径若以反斜杠结尾，引号前需要将其加倍。
$psi = [Diagnostics.ProcessStartInfo]::new()
$psi.FileName = $node
$psi.Arguments = ($arguments | ForEach-Object { '"' + ($_ -replace '(\\+)$', '$1$1') + '"' }) -join ' '
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.EnvironmentVariables.Clear()
foreach ($name in 'SystemRoot','WINDIR','TEMP','TMP','LOCALAPPDATA','USERPROFILE','SystemDrive') {
    $value = [Environment]::GetEnvironmentVariable($name)
    if ($value) { $psi.EnvironmentVariables[$name] = $value }
}

$bytes = [IO.MemoryStream]::new()
$child = $null
try {
    $child = [Diagnostics.Process]::Start($psi)
    $stdout = $child.StandardOutput.BaseStream.CopyToAsync($bytes)
    $stderr = $child.StandardError.BaseStream.CopyToAsync([IO.Stream]::Null)
    $child.WaitForExit()
    [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr))
    if ($child.ExitCode -ne 0) { throw "Read-only report failed with exit code $($child.ExitCode). Check the archived binding and Node version." }
    $utf8 = [Text.UTF8Encoding]::new($false, $true)
    $text = $utf8.GetString($bytes.ToArray())
} finally {
    if ($child) { $child.Dispose() }
    $bytes.Dispose()
}

$report = ConvertFrom-Json -InputObject $text -ErrorAction Stop
if ($OutputPath) {
    $outputFile = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath)
    $stream = [IO.File]::Open($outputFile, 'CreateNew', 'Write', 'None')
    try {
        $export = $utf8.GetBytes($text)
        $stream.Write($export, 0, $export.Length)
    } finally { $stream.Dispose() }
}
if ($Json) { $text; return }

$stats = $report.stats.all
"Task $($report.taskId) | $($report.state)"
"Calls $($stats.attempted)/$($stats.planned) | Valid ballots $($stats.engineeringValid)"
"USD occupied $($report.usedUsd) | Unknown hold $($report.unknownHeldUsd)"
$stops = @($report.positions | Where-Object {
    $_.status -in 'NOT_DISPATCHED_MODEL_STOP','NOT_DISPATCHED_GLOBAL_STOP','MODEL_STOP','GLOBAL_STOP'
} | Group-Object -Property seat,reason)
if (!$stops.Count) {
    'Stops: none recorded'
} else {
    foreach ($stop in $stops) { "Stop $($stop.Name) ($($stop.Count) positions)" }
}
