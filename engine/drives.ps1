# COLE Tester: the drives and memory cards plugged into this computer (never the Windows drive). Read only.
# Prints one line of JSON. Health counters often need administrator rights; without them they are left out.
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$system = $env:SystemDrive.TrimEnd(':')
$out = New-Object System.Collections.ArrayList
foreach ($v in @(Get-Volume | Where-Object { $_.DriveLetter -and "$($_.DriveLetter)" -ne $system -and $_.Size -gt 0 })) {
    $p = Get-Partition -DriveLetter $v.DriveLetter
    $d = if ($p) { Get-Disk -Number $p.DiskNumber }
    $pd = if ($d) { Get-PhysicalDisk | Where-Object { $_.DeviceId -eq "$($d.Number)" } | Select-Object -First 1 }
    $rc = if ($pd) { $pd | Get-StorageReliabilityCounter }
    if ($d -and $d.IsSystem) { continue }
    [void]$out.Add(@{
        letter = "$($v.DriveLetter)"; label = "$($v.FileSystemLabel)"; fs = "$($v.FileSystem)"; type = "$($v.DriveType)"
        size = [double]$v.Size; free = [double]$v.SizeRemaining
        disk = "$($d.FriendlyName)"; diskSize = [double]$d.Size; bus = "$($d.BusType)"; media = "$($pd.MediaType)"; health = "$($pd.HealthStatus)"
        temp = $rc.Temperature; wear = $rc.Wear; readErrors = $rc.ReadErrorsTotal; writeErrors = $rc.WriteErrorsTotal; hours = $rc.PowerOnHours
    })
}
ConvertTo-Json -InputObject @($out) -Depth 4 -Compress
