# 一行設定（在你的 Windows 電腦開 PowerShell，貼上這行）：
#   irm https://raw.githubusercontent.com/webberliang/tea-water-map/main/scripts/setup_windows.ps1 | iex
# 它會：1) 另外放一份專案在 %LOCALAPPDATA%\tea-water-map-updater，不會動到你平常在改的那份
#       2) 確認能推上 GitHub   3) 設定每天 10:45 自動更新水情   4) 現在先跑一次
# 取消：powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\tea-water-map-updater\scripts\install_task.ps1" -Remove
# 這個檔不能有 BOM，不然 irm | iex 會出錯
& {
  try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
  $url = if ($env:TEA_REPO) { $env:TEA_REPO } else { 'https://github.com/webberliang/tea-water-map.git' }
  $dir = Join-Path $env:LOCALAPPDATA 'tea-water-map-updater'
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Host '找不到 git，請先安裝 Git for Windows。' -ForegroundColor Red; return }
  if (Test-Path (Join-Path $dir '.git')) {
    Write-Host '已經有一份了，更新到最新版……'
    git -C $dir fetch --quiet origin main; git -C $dir reset --quiet --hard origin/main
  } else {
    Write-Host '下載專案（約 60 MB）……'
    git clone --quiet --depth 1 --branch main $url $dir
  }
  if (-not (Test-Path (Join-Path $dir 'scripts/update_local.ps1'))) { Write-Host '下載失敗，請看上面的訊息。' -ForegroundColor Red; return }
  if (-not (git -C $dir config user.name)) { git -C $dir config user.name 'tea-water-map updater' }
  if (-not (git -C $dir config user.email)) { git -C $dir config user.email 'tea-water-map-updater@users.noreply.github.com' }
  Write-Host '確認能不能推上 GitHub（可能會跳出登入視窗）……'
  git -C $dir push --quiet --dry-run origin main:refs/heads/updater-access-check
  if ($LASTEXITCODE -ne 0) { Write-Host '沒有推上 GitHub 的權限。請用 webberliang 的帳號登入後，再貼一次同一行。' -ForegroundColor Red; return }
  if ($env:TEA_TEST) { & (Join-Path $dir 'scripts/update_local.ps1'); return }
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dir 'scripts\install_task.ps1')
}
