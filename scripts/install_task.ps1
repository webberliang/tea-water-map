# 設定 Windows 工作排程器：每天 10:45 執行 update_local.ps1。電腦那時沒開，會在下次開機後補跑。
#   設定：powershell -ExecutionPolicy Bypass -File scripts\install_task.ps1
#   取消：powershell -ExecutionPolicy Bypass -File scripts\install_task.ps1 -Remove
#   改時間：最後加 -At 08:30
param([string]$At = '10:45', [switch]$Remove)
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$name = '茶水表 每日水情更新'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; Write-Output '已經取消。'; exit }
$script = Join-Path $PSScriptRoot 'update_local.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" -WorkingDirectory (Split-Path -Parent $PSScriptRoot)
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $set -Description '抓水利署和台水的公開資料，更新茶水表網站' -Force | Out-Null
Write-Output "設定好了：每天 $At 執行。現在先跑一次……"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script
Write-Output '每次的結果會記在 update.log。'
