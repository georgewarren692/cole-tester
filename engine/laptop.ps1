# COLE Tester: what this Windows computer is made of and how worn it is. Read only. Prints one line of JSON.
# Each part is tried by itself, so one that Windows refuses doesn't lose the rest.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$out = @{}
$problems = New-Object System.Collections.ArrayList

function Part($name, $code) {
    try { $out[$name] = & $code } catch { [void]$problems.Add($name + ': ' + $_.Exception.Message) }
}

Part 'computer' {
    $c = Get-CimInstance Win32_ComputerSystem
    $p = Get-CimInstance Win32_ComputerSystemProduct
    @{ maker = $c.Manufacturer; model = $c.Model; version = $p.Version; serial = (Get-CimInstance Win32_BIOS).SerialNumber }
}
Part 'cpu' { @(Get-CimInstance Win32_Processor)[0].Name }
Part 'ram' {
    $m = @(Get-CimInstance Win32_PhysicalMemory)
    @{ bytes = [double](($m | Measure-Object Capacity -Sum).Sum); type = [int]$m[0].SMBIOSMemoryType; sticks = $m.Count }
}
Part 'disks' {
    ,@(Get-PhysicalDisk | Where-Object { "$($_.BusType)" -notin 'USB', 'SD', 'MMC', 'File Backed Virtual' -or $_.DeviceId -eq '0' } | ForEach-Object {
        @{ name = $_.FriendlyName; bytes = [double]$_.Size; kind = "$($_.MediaType)"; bus = "$($_.BusType)"; health = "$($_.HealthStatus)" }
    })
}
Part 'windows' {
    $o = Get-CimInstance Win32_OperatingSystem
    $r = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
    $v = $r.DisplayVersion
    if (-not $v) { $v = $r.ReleaseId }
    @{ name = $o.Caption; version = "$v"; build = "$($o.BuildNumber)"; bits = $o.OSArchitecture }
}
Part 'activated' {
    $q = "ApplicationID='55c92734-d682-4d71-983e-d6ec3f16059f' AND PartialProductKey IS NOT NULL"
    [bool](@(Get-CimInstance SoftwareLicensingProduct -Filter $q | Where-Object { $_.LicenseStatus -eq 1 }).Count)
}
Part 'graphics' { ,@(Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name }) }
Part 'screens' {
    # Only screens that are part of the computer (internal, LVDS, embedded DisplayPort or UDI), never a plugged-in monitor.
    ,@(Get-CimInstance -Namespace root\wmi WmiMonitorConnectionParams |
        Where-Object { $_.Active -and [uint32]$_.VideoOutputTechnology -in 2147483648, 6, 11, 13 } | ForEach-Object {
            $key = 'HKLM:\SYSTEM\CurrentControlSet\Enum\' + ($_.InstanceName -replace '_\d+$', '') + '\Device Parameters'
            [Convert]::ToBase64String([byte[]](Get-ItemProperty -LiteralPath $key).EDID)
        })
}
Part 'battery' {
    $file = Join-Path $env:TEMP ('cole-tester-' + [guid]::NewGuid().ToString('N') + '.xml')
    try {
        & "$env:SystemRoot\System32\powercfg.exe" /batteryreport /xml /output $file | Out-Null
        [xml]$x = Get-Content -LiteralPath $file -Raw
        ,@($x.BatteryReport.Batteries.Battery | Where-Object { $_ } | ForEach-Object {
            @{ design = [double]$_.DesignCapacity; full = [double]$_.FullChargeCapacity; cycles = [int]$_.CycleCount }
        })
    } finally { Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue }
}
Part 'drivers' {
    # 22 is switched off on purpose, 45 is not plugged in at the moment.
    ,@(Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode <> 0' |
        Where-Object { $_.ConfigManagerErrorCode -notin 22, 45 } | ForEach-Object { if ($_.Name) { $_.Name } else { 'Unknown device' } })
}
function CountEvents($provider, $id) {
    $f = @{ LogName = 'System'; ProviderName = $provider; Id = $id; StartTime = (Get-Date).AddDays(-30) }
    try { @(Get-WinEvent -FilterHashtable $f).Count }
    catch { if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { 0 } else { throw } }
}
Part 'crashes' { CountEvents 'Microsoft-Windows-WER-SystemErrorReporting' 1001 }
Part 'poweroffs' { CountEvents 'Microsoft-Windows-Kernel-Power' 41 }

$out['problems'] = @($problems)
$out | ConvertTo-Json -Depth 5 -Compress
