#requires -Version 5.1
function Assert-Pq01PowerShellEncoding([string[]]$LiteralPath) {
    foreach ($file in $LiteralPath) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $bom = $bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF
        if ($bom) {
            # Reject malformed UTF-8 before the default PowerShell parser runs.
            $utf8 = [Text.UTF8Encoding]::new($false, $true)
            $null = $utf8.GetString($bytes, 3, $bytes.Length - 3)
            continue
        }
        foreach ($byte in $bytes) {
            if ($byte -eq 0 -or $byte -ge 128) {
                throw "Save non-ASCII Windows PowerShell scripts as UTF-8 with BOM: $([IO.Path]::GetFileName($file))"
            }
        }
    }
}
