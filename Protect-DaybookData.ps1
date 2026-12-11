[CmdletBinding()]
param(
    [string]$DataDirectory = (Join-Path $PSScriptRoot 'data'),
    [switch]$Protect,
    [string]$RecoveryBasePath
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'This utility requires Windows EFS.' }

function Get-CheckedTree([System.IO.DirectoryInfo]$Root) {
    $dirs = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
    $dirs.Push($Root)
    while ($dirs.Count) {
        $current = $dirs.Pop()
        $current.Refresh()
        if ($current.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Reparse points cannot be verified.' }
        $current
        foreach ($child in $current.EnumerateFileSystemInfos()) {
            if ($child.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Reparse points cannot be verified.' }
            if ($child -is [IO.DirectoryInfo]) { $dirs.Push($child) } else { $child }
        }
    }
}

$dir = Get-Item -LiteralPath $DataDirectory -Force
if ($dir -isnot [IO.DirectoryInfo] -or $null -eq $dir.Parent -or $dir.FullName.StartsWith('\\')) {
    throw 'Select the local Daybook data directory.'
}
for ($ancestor = $dir; $null -ne $ancestor; $ancestor = $ancestor.Parent) {
    if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Select a local directory without reparse points.' }
}
$database = Join-Path $dir.FullName 'daybook.sqlite3'
if (-not [IO.File]::Exists($database)) { throw 'This directory does not contain daybook.sqlite3.' }
$items = @(Get-CheckedTree $dir)
$plain = @($items | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::Encrypted) })
Write-Output ("EFS verified on {0} of {1} entries, including directories." -f ($items.Count - $plain.Count), $items.Count)
if (-not $Protect -or -not $plain.Count) { return }

if (-not $RecoveryBasePath) { throw 'Supply -RecoveryBasePath on an unencrypted backup drive. See docs/security-storage.md.' }
$backupBase = [IO.Path]::GetFullPath($RecoveryBasePath)
if ($backupBase.EndsWith('.pfx', [StringComparison]::OrdinalIgnoreCase)) { $backupBase = $backupBase.Substring(0,$backupBase.Length - 4) }
$backupDir = Get-Item -LiteralPath ([IO.Path]::GetDirectoryName($backupBase)) -Force
if ($backupDir -isnot [IO.DirectoryInfo] -or $backupBase.StartsWith($dir.FullName + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choose a recovery path outside the Daybook data directory.'
}
for ($ancestor = $backupDir; $null -ne $ancestor; $ancestor = $ancestor.Parent) {
    if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Choose a recovery path without reparse points.' }
}
if ($backupDir.Attributes -band [IO.FileAttributes]::Encrypted) { throw 'The PFX recovery folder must be readable without this EFS certificate.' }
if ([IO.File]::Exists($backupBase + '.pfx') -or [IO.File]::Exists($backupBase)) { throw 'Choose a new recovery filename.' }
foreach ($name in 'daybook.sqlite3','daybook.sqlite3-wal','daybook.sqlite3-shm') {
    $path = Join-Path $dir.FullName $name
    if ([IO.File]::Exists($path)) { [IO.File]::Open($path, 'Open', 'Read', 'None').Dispose() }
}

# Encrypt a disposable marker first to select the actual EFS certificate for the current Windows user.
# Export its private key successfully before changing the database or any existing file.
$probe = Join-Path $dir.FullName ('.daybook-efs-' + [Guid]::NewGuid().ToString('N') + '.tmp')
$cipher = Join-Path $env:SystemRoot 'System32\cipher.exe'
try {
    [IO.File]::WriteAllText($probe, 'Daybook EFS recovery check')
    [IO.File]::Encrypt($probe)
    if (-not ([IO.File]::GetAttributes($probe) -band [IO.FileAttributes]::Encrypted)) { throw 'EFS is unavailable on this volume or Windows edition.' }
    & $cipher "/x:$probe" $backupBase
    if ($LASTEXITCODE -ne 0 -or -not [IO.File]::Exists($backupBase + '.pfx')) { throw 'Recovery certificate export did not finish.' }
    $pfx = Get-Item -LiteralPath ($backupBase + '.pfx') -Force
    if ($pfx.Length -le 0 -or ($pfx.Attributes -band [IO.FileAttributes]::Encrypted)) { throw 'The recovery copy could not be verified.' }
} finally {
    if ([IO.File]::Exists($probe)) { [IO.File]::Delete($probe) }
}

& $cipher /e /h /b $dir.FullName
if ($LASTEXITCODE -ne 0) { throw 'Could not mark the data directory for EFS.' }
Push-Location -LiteralPath $dir.FullName
try {
    & $cipher /e /h /b ("/s:" + $dir.FullName)
    if ($LASTEXITCODE -ne 0) { throw 'Encryption stopped partway. Run the status check before reopening Daybook.' }
} finally { Pop-Location }

$remaining = @(Get-CheckedTree $dir | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::Encrypted) })
if ($remaining.Count) { throw ("EFS verification failed for {0} entries. Keep the recovery copy." -f $remaining.Count) }
Write-Output 'Verified EFS on the data directory, all current files and all subdirectories. Keep the recovery PFX and its password safe.'
