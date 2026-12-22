# COLE Tester: the Kinect parts Windows can see, and whether each is working. Read only. Prints one line of JSON.
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$out = @(Get-PnpDevice -PresentOnly | Where-Object { $_.FriendlyName -match 'Kinect|Xbox NUI|NUI Sensor' } | ForEach-Object {
    @{ name = "$($_.FriendlyName)"; status = "$($_.Status)"; problem = "$($_.Problem)"; cls = "$($_.Class)"; id = "$($_.InstanceId)" }
})
ConvertTo-Json -InputObject @($out) -Depth 3 -Compress
