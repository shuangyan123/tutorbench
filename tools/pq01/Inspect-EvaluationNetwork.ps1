#requires -Version 5.1
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'

# Allowlisted booleans only. Never print a proxy URL, PAC URL, CA path or environment value.
$presence=[ordered]@{}
foreach($name in 'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','NODE_EXTRA_CA_CERTS') {
    $presence[$name]=![string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))
}
$nodeOptions=[Environment]::GetEnvironmentVariable('NODE_OPTIONS')
$envProxy=[Environment]::GetEnvironmentVariable('NODE_USE_ENV_PROXY')
$internet=Get-ItemProperty -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
$legacy=[ordered]@{
    staticProxyEnabled=(0 -ne [int]$internet.ProxyEnable)
    pacPresent=![string]::IsNullOrWhiteSpace([string]$internet.AutoConfigURL)
}
$psi=[Diagnostics.ProcessStartInfo]::new()
$psi.FileName=[IO.Path]::Combine([Environment]::SystemDirectory,'netsh.exe')
$psi.Arguments='winhttp show proxy'
$psi.CreateNoWindow=$true
$psi.UseShellExecute=$false
$psi.RedirectStandardOutput=$true
$psi.RedirectStandardError=$true
$process=[Diagnostics.Process]::Start($psi)
try {
    $output=$process.StandardOutput.ReadToEndAsync()
    $discard=$process.StandardError.ReadToEndAsync()
    if(!$process.WaitForExit(5000)){$process.Kill();$process.WaitForExit()}
    $value=$output.Result
    $null=$discard.Result
    $winHttp=if($process.ExitCode -ne 0){'unavailable'}elseif($value -match 'Direct access \(no proxy server\)'){'direct'}
        elseif($value -match 'Proxy Server\(s\)'){'configured'}else{'unclassified'}
} finally {$process.Dispose()}
[ordered]@{
    powershell=$PSVersionTable.PSVersion.ToString()
    observedUtc=[DateTimeOffset]::UtcNow.ToString('o')
    processProxySettings=$presence
    nodeProxyOptIn=($envProxy -ceq '1' -or $nodeOptions -match '(?:^|\s)--use-env-proxy(?:\s|$)')
    winInet=$legacy
    winHttp=$winHttp
    premiumWorkerForwardsProxyEnvironment=$false
    p1NativeHttpsAgentFalse=$true
    networkPathVerified=$false
} | ConvertTo-Json -Depth 4
