# PQ-01 Windows PowerShell launch and report maintenance

Windows PowerShell 5.1 reads BOM-free scripts using the active code page. In a launcher this can change parsing before any diagnostic event is written. Save PowerShell sources as UTF-8 with BOM if they contain any non-ASCII characters. Existing ASCII scripts are compatible. The editor configuration uses UTF-8 with BOM for new PowerShell sources and the repository test validates the bytes. Treat the approved historical runtime and task files as immutable. Apply the encoding policy to newly prepared launch files before computing their binding.

The maintained Invoke-P1Console.ps1 checks the entry script, its local Launcher-Doctor.ps1 if present, and PowerShell files under its launcher directory before calling the entry. A rejected source produces the existing structured console receipt. The helper must accompany this maintained wrapper. For an older bound runtime, preserve the bound files, including their original encoding. Archival report viewing can use the maintained reader without going through the launch wrapper.

## Read a paired execution report

Run the repository's reader from Windows PowerShell 5.1 with the matching Node version from the frozen runtime. No task ticket or provider credentials are needed to read an archive.

    .\tools\pq01\Get-PairedReport.ps1 -BindingDirectory 'C:\private\approved-binding' -RunDirectory 'C:\private\execution-snapshot'

Omit RunDirectory when the ledger is stored beside the bound reporter. The default summary shows the task, state, call counts, valid ballots, current occupied and unknown-held USD, and stop reasons with affected position counts. Add -Json for the full report or -OutputPath for an exact UTF-8 JSON export as a new file. Use -NodeExecutable when the bound runtime requires a version different from the Node executable on PATH.

The wrapper captures the child's stdout bytes directly and decodes them as strict UTF-8 before JSON conversion, independent of console encoding. It opens the original archive through the existing Node reporter. It discards raw stderr and reports the exit code for a failed reader. It does not alter a prior report, launch a provider, issue a ticket or write the ledger. For archival replay, retain the exact Node version required by the archived binding.

[Microsoft Windows PowerShell character encoding](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_character_encoding)
