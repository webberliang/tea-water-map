# 在你的電腦上更新水情，然後推到 GitHub（網站會自動發布）。
# 水利署的網站常把國外主機擋在真人驗證後面，GitHub 的主機在國外；從台灣的電腦抓就正常。
# 平常由工作排程器每天執行（用 install_task.ps1 設定），也可以自己跑：
#   powershell -ExecutionPolicy Bypass -File scripts\update_local.ps1
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch { }
$env:PYTHONUTF8 = '1'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$log = Join-Path $root 'update.log'
function Say($t) { $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $t"; Write-Output $line; Add-Content -Path $log -Value $line -Encoding UTF8 }
function Stop-Here($t) { Say "停止：$t"; exit 1 }

# 找 Python：先看系統路徑，再看常見的安裝位置。Anaconda 沒有加進路徑也找得到
$py = $null
$try = @('python', 'python3', 'py')
foreach ($d in "$HOME\anaconda3", "$HOME\miniconda3", 'C:\ProgramData\anaconda3', 'C:\ProgramData\miniconda3') { $try += "$d\python.exe" }
$try += @(Get-ChildItem -Path "$env:LOCALAPPDATA\Programs\Python\Python3*\python.exe", 'C:\Program Files\Python3*\python.exe' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
$path0 = $env:PATH
foreach ($c in $try) {
  if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { continue }
  $dir = Split-Path -Parent $c
  if ($dir) { $env:PATH = "$dir;$dir\Library\bin;$dir\DLLs;$path0" }   # Anaconda 的加密元件放在 Library\bin
  & $c -c 'import sys, ssl; sys.exit(sys.version_info < (3, 8))' 2>$null
  if ($LASTEXITCODE -eq 0) { $py = $c; break }
  $env:PATH = $path0
}
if (-not $py) { Stop-Here '找不到 Python 3.8 以上的版本。請到 python.org 安裝，安裝時勾選 Add to PATH。' }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-Here '找不到 git。' }

# 只在 main、而且沒有改到一半的東西時才動，免得把你正在做的事混進去
if ((git rev-parse --abbrev-ref HEAD) -ne 'main') { Stop-Here '目前不在 main 分支。' }
if (git status --porcelain --untracked-files=no) { Stop-Here '有還沒 commit 的修改，這次先不更新。' }
git pull --rebase --quiet
if ($LASTEXITCODE -ne 0) { Stop-Here 'git pull 失敗。' }

& $py scripts/fetch_daily.py | Out-String | ForEach-Object { Say $_.Trim() }
& $py scripts/check_site.py | Out-String | ForEach-Object { Say $_.Trim() }
if ($LASTEXITCODE -ne 0) { git checkout --quiet -- docs data; Stop-Here '新資料沒通過檢查，已經還原。' }

git add -u -- docs/data data
git add -- docs/data/alerts.json data/history   # 只加這支程式會產生的檔
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { Say '沒有新資料。'; exit 0 }
git commit --quiet -m "Update data $(Get-Date -Format 'yyyy-MM-dd')"
foreach ($i in 1..3) {
  git push --quiet
  if ($LASTEXITCODE -eq 0) { Say '已經推上 GitHub，幾分鐘後網站會更新。'; exit 0 }
  Start-Sleep -Seconds 5
  git pull --rebase --quiet
  if ($LASTEXITCODE -ne 0) {   # 剛好別人也更新了同一份資料：丟掉這次的，用對方的（只會丟掉上面那個資料 commit）
    git rebase --abort 2>$null
    git reset --quiet --hard '@{u}'
    Say 'GitHub 上已經有更新的資料，這次的不用推了。'; exit 0
  }
}
Stop-Here 'git push 失敗。請自己執行一次 git push，看它要你做什麼（多半是要重新登入 GitHub）。'
