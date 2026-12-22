# COLE Tester: copy the newest photo off a camera that Windows shows without a drive letter.
# Prints {Name, File, Problem}. An empty Name means no camera was found.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$dir = $env:COLE_TESTER_DIR
$makers = 'vid_(04a9|04b0|054c|04cb|25fb|0a17|07b4|33a2|04da|1003|1a98)'
$notPhoto = '\.(mov|mp4|m4v|avi|mts|wav|thm|xml|xmp|dat|ctg)$'
$result = @{ Name = ''; File = ''; Problem = '' }

function Find-Dcim($folder, $depth) {
    foreach ($item in @($folder.Items())) {
        if (-not $item.IsFolder) { continue }
        if ($item.Name -eq 'DCIM') { return $item }
        if ($depth -gt 0) {
            $found = Find-Dcim $item.GetFolder ($depth - 1)
            if ($found) { return $found }
        }
    }
    return $null
}

$shell = New-Object -ComObject Shell.Application
$camera = @($shell.NameSpace(17).Items()) | Where-Object { $_.Path -match $makers } | Select-Object -First 1
if ($camera) {
    $result.Name = $camera.Name
    $result.Problem = 'No photos found on it. Take one photo, keep the camera switched on and press Check again.'
    $dcim = Find-Dcim $camera.GetFolder 2
    if ($dcim) {
        $photo = $null
        # Cameras number their folders and files upwards, so the newest is the last file in the last folder that has one.
        $order = @(@{ Expression = { try { [datetime]$_.ModifyDate } catch { [datetime]::MinValue } } }, 'Name')
        foreach ($sub in (@($dcim.GetFolder.Items()) | Where-Object { $_.IsFolder } | Sort-Object Name -Descending)) {
            $photo = @($sub.GetFolder.Items()) | Where-Object { -not $_.IsFolder -and $_.Name -notmatch $notPhoto } |
                Sort-Object -Property $order | Select-Object -Last 1
            if ($photo) { break }
        }
        if ($photo) {
            $shell.NameSpace($dir).CopyHere($photo, 1556)
            $last = -1
            for ($i = 0; $i -lt 120; $i++) {
                Start-Sleep -Milliseconds 500
                $file = Get-ChildItem -LiteralPath $dir -File | Select-Object -First 1
                if ($file -and $file.Length -gt 0 -and $file.Length -eq $last) { $result.File = $file.Name; break }
                if ($file) { $last = $file.Length }
            }
            if (-not $result.File) { $result.Problem = 'Could not copy the newest photo off it. Put its memory card in a card reader instead.' }
        }
    }
}
$result | ConvertTo-Json -Compress
