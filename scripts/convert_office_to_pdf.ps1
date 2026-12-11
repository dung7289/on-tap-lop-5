param(
    [string]$WorkspaceRoot = (Get-Location).Path,
    [string]$OutputRoot = (Join-Path (Get-Location).Path "app\converted_pdfs")
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not (Test-Path $OutputRoot)) {
    New-Item -ItemType Directory -Path $OutputRoot -Force | Out-Null
}

$files = Get-ChildItem -Path $WorkspaceRoot -Recurse -File | Where-Object {
    ($_.Extension -eq ".doc" -or $_.Extension -eq ".docx") -and
    ($_.FullName -notlike "$WorkspaceRoot\app\*") -and
    ($_.Length -gt 0) -and
    ($_.BaseName -notmatch '\s\(1\)$') -and
    (-not $_.Name.StartsWith('~$'))
}

Write-Output "Found $($files.Count) Office files to convert."

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

$okCount = 0
$skipCount = 0
$errCount = 0

try {
    foreach ($f in $files) {
        $rel = $f.FullName.Substring($WorkspaceRoot.Length + 1)
        $relPdf = [System.IO.Path]::ChangeExtension($rel, ".pdf")
        $destPath = Join-Path $OutputRoot $relPdf
        $destDir = Split-Path $destPath -Parent
        if (-not (Test-Path $destDir)) {
            New-Item -ItemType Directory -Path $destDir -Force | Out-Null
        }
        if ((Test-Path $destPath) -and ((Get-Item $destPath).Length -gt 0)) {
            $skipCount++
            continue
        }

        $doc = $null
        try {
            # Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles, PasswordDocument, PasswordTemplate, Revert, WritePasswordDocument, WritePasswordTemplate, Format, Encoding, Visible, OpenAndRepair, DocumentDirection, NoEncodingDialog)
            $doc = $word.Documents.Open($f.FullName, $false, $true, $false)
            # 17 = wdExportFormatPDF
            $doc.ExportAsFixedFormat($destPath, 17, $false, 0)
            $okCount++
            Write-Output "OK: $rel"
        } catch {
            $errCount++
            Write-Output "ERR: $rel -> $($_.Exception.Message)"
        } finally {
            if ($doc -ne $null) {
                try { $doc.Close($false) } catch {}
                [System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) | Out-Null
            }
        }
    }
} finally {
    try { $word.Quit($false) } catch {}
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
    [System.GC]::Collect()
    [System.GC]::WaitForPendingFinalizers()
}

Write-Output "DONE. Converted: $okCount | Skipped: $skipCount | Errors: $errCount"
