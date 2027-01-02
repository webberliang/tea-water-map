---
name: verify-tea-water-map
description: 在本機打開茶水表網站，用電腦寬度（1440px）和手機寬度（390px）像使用者一樣操作，檢查縣市選單、選地方後的水路、等待卡、分層 3D、Console 錯誤、404、undefined／NaN，並留下截圖和報告。改了 docs/ 裡的程式、樣式或資料之後，推上 main 之前使用。
---

# 驗證茶水表

驗證的對象是主網站（`docs/index.html`）。純靜態、沒有建置、沒有登入、沒有資料庫，也不用準備測試資料。
`docs/layers/`（獨立 3D 頁）和 `docs/kg/`（知識圖譜）是另外的頁面，這個技能還沒有涵蓋。

這裡對應 [CLAUDE.md](../../../CLAUDE.md)「每次修改的步驟」第 5 步。第 4 步的 `python scripts/check_site.py` 只查檔案和數字，兩個都要跑。**推上 `main` 就是公開上線，跑過了也不可以自己推，要先問使用者。**

## 一次跑完

在專案根目錄執行：

```sh
node .claude/skills/verify-tea-water-map/scripts/verify.mjs run
```

它會自己開伺服器和瀏覽器、跑兩種寬度、存證據、收乾淨，大約 80 秒。結束碼 `0` 是全部通過，`1` 是有沒過的，`2` 是環境或參數不對。

| 參數 | 用途 |
|---|---|
| `--only menu,route,wait,l3` | 只跑某幾項，改小東西時用 |
| `--view desktop` 或 `--view mobile` | 只跑一種寬度 |
| `--town 高雄市三民區,基隆市仁愛區` | 換成別的鄉鎮；最後一個會拿來做等待卡和分層 3D |
| `--url http://127.0.0.1:8000/` | 用已經開著的伺服器，也可以給線上網址 |
| `--out <資料夾>` | 證據放到別的地方 |

推之前要跑一次不加參數的。只跑一部分時，報告要寫明跑了哪些。

上線之後檢查線上網站，等 GitHub Actions 發布成功再跑：

```sh
node .claude/skills/verify-tea-water-map/scripts/verify.mjs run --url https://webberliang.github.io/tea-water-map/
```

網址不是本機時，等檔案下載的時限是三倍，整趟最多 5 分鐘；平常大約 80 秒，網路慢會更久。線上沒有伺服器紀錄，所以會少一項。

## Launch

`run` 會自己啟動，平常不用另外開：

- 伺服器：腳本內建，只送 `docs/`，只聽 `127.0.0.1`，每次用系統給的空連接埠。
- 瀏覽器：電腦上的 Chrome 或 Edge，無頭模式，用全新的暫存設定檔，不會碰到使用者的瀏覽器。

想自己用眼睛看時，照 CLAUDE.md 開：

```sh
python -m http.server 8000 -d docs
```

打開 http://localhost:8000 。**看到畫面不等於好了**：台灣先出來，全部地區的資料（35 個檔）之後才到。首頁 20 區的名稱都出現、選了鄉鎮會直接看到水路，才算可以開始。看完按 Ctrl+C 關掉。

## Doctor

只讀，不會改東西。結果怪怪的時候先跑這個：

```sh
node .claude/skills/verify-tea-water-map/scripts/verify.mjs doctor
node .claude/skills/verify-tea-water-map/scripts/verify.mjs doctor --url http://127.0.0.1:8000/
```

它查 Node 版本（22 以上）、瀏覽器、網站資料夾、cdnjs 連不連得到。加 `--url` 時，會比對那個網址送出來的四個主要檔案和 `docs/` 是不是一樣，避免測到舊的或別人的伺服器。`run` 每次開始都會先做這些。

需要網路：MapLibre、three.js 從 cdnjs 載入，字型從 Google Fonts 載入。

## Drive

操作方法都在 [`scripts/verify.mjs`](scripts/verify.mjs)，用 Chrome DevTools Protocol，不用安裝套件。每個功能怎麼到、按什麼、看到什麼才算對，寫在 [`features/`](features/README.md)。

常用的定位點（都在 `docs/index.html`）：

| 要找的 | 選擇器 |
|---|---|
| 首頁「我家的水」 | `[data-go="home"]` |
| 縣市、鄉鎮選單 | `#selCounty`、`#selTown` |
| 等待卡、結果 | `#pendCard`、`#journeyCard` |
| 每一站 | `#jSteps > li`，按鈕是 `.go` |
| 看全程、換一個地方 | `#stAll`、`#backBtn` |
| 分層 3D（電腦） | `#l3TopBtn` |
| 分層 3D（手機） | `#menuBtn` 打開選單，再按 `#l3MobBtn` |
| 分層 3D（圖層面板） | `#l3Toggle` |

要加檢查時：

- 按按鈕用 `p.tap(選擇器)`。它真的按在畫面上那一點，被別的東西蓋住就會失敗。電腦用滑鼠事件，手機用觸控事件。
- 等結果用 `p.until(說明, 毫秒, 函式)`，不要用固定秒數。要等檔案下載的，毫秒寫成 `net(毫秒)`，線上才等得夠久；只等畫面反應的不要放寬。
- 鏡頭和底圖停下來用 `p.calm()`。
- 可以讀 `window.__tea` 判斷狀態，**不可以**用它的 `setRegion`、`showPanel` 代替使用者的操作。

## Evidence

放在 `.claude/skills/verify-tea-water-map/evidence/<日期-時間-編號>/`，不會進 git：

- `report.json`：每一項過或沒過、細節（沒過時會列出還沒下載完的檔）、commit、`docs/` 有沒有還沒 commit 的修改、警告。
- `<寬度>-<頁>-<順序>-<內容>.png`：操作後的畫面。沒過時另外有 `…-failed.png`。
- `server.log`：伺服器收到的每一個要求和狀態碼。

怎樣才算證明：

- **走使用者的路。** 從首頁按進去，不直接呼叫程式內部。
- **動作和結果都要有。** 例如分層 3D 要有拉開和收回兩張圖，並比對前後的圖層和地形。
- **404 看兩邊。** 瀏覽器的網路紀錄（含地圖的 worker）和伺服器紀錄都要乾淨。
- **一定要打開截圖看。** 腳本看不出版面擠壓、顏色不對、字疊在一起。至少看兩種寬度的 `home`、`route-…`、`l3-open-…`、`l3-closed-…`。
- **不可以放寬檢查讓它過。** 網站真的有問題就回報。

## Cleanup

`run` 結束、失敗、逾時或按 Ctrl+C，都會關掉自己開的瀏覽器和伺服器、刪掉暫存設定檔，只認自己啟動的程序編號，不會用程式名稱去關。有沒收掉的，會印出程序編號並算沒過。

證據會留著。舊的證據可以刪，刪之前確認使用者不需要。

## Helpers

- `scripts/verify.mjs`：上面的 `run` 和 `doctor`。執行 `node .claude/skills/verify-tea-water-map/scripts/verify.mjs help` 會列出用法。

## 會影響結果的事

- **一次只跑一份。** 兩份的連接埠和設定檔不會互相干擾，但會搶顯示晶片。在內建顯示晶片上同時開四頁，只剩 0–2 格／秒，圖磚要等二十秒。腳本固定一次開兩頁。
- **下拉選單是程式選的。** 原生選單的清單不在網頁裡，無頭模式按不到，所以腳本直接選好，再送出和使用者一樣的 `input`、`change` 事件。
- **手機寬度是模擬的。** 只有尺寸、觸控和像素密度，不是真的手機，看不出 iOS Safari 的問題。
- **警告不算沒過**，但要看過。`report.json` 的 `warnings` 是空的才是最正常的樣子。
