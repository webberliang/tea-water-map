# 茶水表

互動地圖：選住的鄉鎮市區、喝的飲料或科學園區，看水從集水區、河川、水庫、淨水場一路流到終點。涵蓋全台 22 縣市。

- 網站：https://webberliang.github.io/tea-water-map/
- 介面和資料一律用台灣繁體中文。

## 最重要的四件事

1. **推上 `main` 就是公開上線。** 發布前只有基本檢查（檔案讀得進來、語法沒錯、數字合理），畫面壞掉擋不住。沒有得到使用者同意，不要推。
2. **沒有建置步驟。** `docs/` 裡的檔案就是線上的檔案，直接改 `docs/app.js`、`docs/app.css`。不要加打包工具或前端框架。
3. **水情每天自動更新，縣市資料不會。** 見「自動化流程」。抓不到就沿用舊的並寫明日期，不要改日期假裝是新的。
4. **不可以編資料。** 查不到就寫查不到，推算的標「推定」。詳見「資料規則」。

## 技術

| 用途 | 用什麼 |
|---|---|
| 網頁 | 原生 HTML、CSS、JavaScript。沒有框架、沒有 `package.json` |
| 地圖 | MapLibre GL JS 4.7.1（JS 從 cdnjs 載入，CSS 在 `docs/vendor/`） |
| 3D 分層 | three.js r128（cdnjs）。主地圖裡是按下按鈕才載入 |
| 字型 | Google Fonts：Noto Sans TC、Noto Serif TC、JetBrains Mono |
| 地圖上的字 | 用 canvas 畫成圖示，不需要字型圖磚伺服器 |
| 底圖和地形 | 自己做的圖磚，放在 `docs/tw/`。不用外部地圖服務，也沒有 API 金鑰 |
| 後端 | 沒有。使用者的定位只在瀏覽器裡判斷，不上傳 |
| 抓資料 | Python 3 內建套件，不用安裝別的東西 |
| 排程和發布 | GitHub Actions → GitHub Pages |

## 資料夾結構

```
CLAUDE.md               這份說明
README.md               給一般人看的介紹
DATA_LICENSES.md        資料來源和授權（資料不是 MIT）
.github/workflows/
├─ pages.yml            檢查，然後發布網站
└─ update-data.yml      每天、每週、每月更新資料
scripts/                抓資料和檢查的程式（不公開成網頁）
├─ fetch_daily.py       水庫、燈號、每月供水量
├─ fetch_monthly.py     水污染裁罰、河川水質（要金鑰）
├─ weekly_review.py     官方檔案有沒有改、水源新聞 → 開 Issue
├─ check_site.py        發布前的檢查
├─ common.py            連線、寫檔的共用工具
├─ reservoirs.json      水利署水庫代碼對到地圖上的哪一座
└─ setup_windows.ps1、install_task.ps1、update_local.ps1   在台灣的 Windows 電腦上更新
data/                   程式自己用的資料（不公開成網頁）
├─ history/             每天累積的水庫數字
├─ official/            台水官方檔案的上一版，用來比對有沒有改
├─ pending/             看過的新聞標題
└─ ems_coords.json      受罰場所的登記座標
docs/                   網站本體，只有這個資料夾會公開成網頁
├─ index.html           主頁：版面和所有面板的骨架
├─ app.js               主程式：載入資料、地圖、選地方、水路、飲料、園區
├─ app.css              樣式；顏色和間距的變數在最上面的 :root
├─ layers3d.js          主地圖裡的「分層 3D」：把一個縣市拉成五層
├─ layers/              獨立全螢幕的 3D 分層頁（另一套程式，讀同一份資料）
├─ kg/                  大新竹知識圖譜頁（程式和樣式都在 index.html）
├─ data/                水庫、燈號、裁罰、說明文字、新竹的水路步驟
├─ geo/                 縣市界，和新竹的圖層
├─ ml/ tn/ kh/          苗栗、臺南、高雄的資料，各一個 xx_app.json
├─ tw/                  全台共用的資料
│  ├─ r/<代號>.json       16 個地區：鄉鎮、淨水場、水源、水路（開站就載）
│  ├─ r/<代號>_d.json     同一區的村里界、支流、道路（點進去才載）
│  ├─ l/<代號>.json       3D 分層用的資料，index.json 是目錄
│  ├─ base/、dem/         底圖圖磚、地形圖磚；base/p/ 是打包的 z10–11
│  ├─ flow.json           修正檔，載入後蓋在四個舊地區的資料上
│  └─ rivers*.json …      河川、道路、園區水路、裁罰
├─ img/                 logo 和入口圖示，各有淺色和深色版
├─ audio/narr/          設施語音導覽
└─ vendor/              maplibre-gl.css
```

地區代號共 20 個：
`kl` 基隆、`tp` 臺北、`nt` 新北、`ty` 桃園、`hc` 新竹縣市、`ml` 苗栗、`tc` 臺中、`ch` 彰化、`nl` 南投、`yl` 雲林、`cy` 嘉義縣市、`tn` 臺南、`kh` 高雄、`pt` 屏東、`il` 宜蘭、`hl` 花蓮、`tt` 臺東、`ph` 澎湖、`km` 金門、`lc` 馬祖。
3D 分層把馬祖拆成 `lc1`–`lc4`（南竿、北竿、莒光、東引）。

`hc`、`ml`、`tn`、`kh` 是最早做的四區，格式和其他 16 區不同，資料也最細。

## 程式怎麼運作

**分三段載入**（`app.js` 開頭的三張清單）

| 清單 | 內容 | 大小（未壓縮） |
|---|---|---|
| `CORE_FILES` | 縣市輪廓、主要河川、地名表、燈號、園區，先把台灣畫出來 | 約 0.4 MB |
| `STAGE1_FILES` | 全部地區的水源、淨水場、水路 | 約 8 MB |
| `STAGE2_FILES` | 裁罰、保護區、灌排渠道、語音文字 | 約 2 MB |

點進某一區才會再載 `tw/r/<代號>_d.json`。新增開站就要讀的檔案時，放進最後面合適的那一段，不要塞進 `CORE_FILES`。

**先反應，資料到了再補**（optimistic UI，`app.js` 的「先反應，資料到了再補」一節）

- 按下去要馬上換畫面，不能先 `await loadStage1()` 才有動作。第二批資料還沒到時，呼叫 `waitFor({ title, ll, run })`：畫面換成等待卡、鏡頭先飛到 `ll`，資料到齊後由 `settle()` 執行 `run`。
- 只先做「一定會發生」的事：換頁、按鈕變色、鏡頭移動、地名。**水源、數字、裁罰、「沒有」「找不到」一律等資料到了才寫**，還沒到就放骨架 `SK('…載入中')`。
- `WANT` 只記最後一次想看的。使用者換頁（`setView` 到別頁）就取消，資料到了不能把人拉走。
- 讀檔失敗會自動試三次，再失敗就停在原地顯示「再試一次」，網路恢復也會自動補讀（`loadAll`）。伺服器回 4xx 當作沒有這個檔，不等。
- 「分層 3D」同一套規則：按下去鏡頭先靠過去，再按一次可以取消，失敗會退回原本的鏡頭（`undoPull`）。
- `docs/data/places.json` 是地名表（鄉鎮、鏡頭位置、各區一句話），由 `scripts/build_places.py` 從各區資料檔產生，不要手改。改了 `tw/r/*.json`、`*_app.json` 或 `hc_villages.geojson` 要重跑，不然 `check_site.py` 會擋下發布。

**網址**：`#tc` 開某一區（新竹是預設，沒有代號），`#v<村里代碼>` 開某個村里。3D 獨立頁用 `layers/index.html?rg=tc&plant=<淨水場 id>`。

**兩支程式的接點**：`app.js` 透過 `window.__tea` 提供地圖、目前地區、選到的淨水場。`layers3d.js` 只能用這個介面，不要直接碰 `app.js` 的內部變數。改 `__tea` 的欄位時，兩邊一起改。

**3D 分層有兩套**：`layers3d.js`（主地圖內）和 `layers/layers.js`（獨立頁）。改了文字或畫法，檢查另一套要不要跟著改。

**座標壓縮**：`rivers2.json`、`roads_*.json`、`_d.json` 的座標是經緯度乘以 100000 的整數，第一點是絕對值，後面是和前一點的差。`unenc()` 負責還原。

**顏色寫在三個地方**：`app.css` 的 `:root`、`app.js` 的 `PAL`、`layers3d.js` 的 `PAL`。改主色三處都要改。深色模式的變數在 `app.css` 有兩份（`prefers-color-scheme` 和 `data-theme="dark"`），也要一起改。

**手機版**的分界是寬度 860px，CSS 和 JS 用同一個數字。

## 自動化流程

| 什麼 | 多久一次（台灣時間） | 做什麼 | 改到的檔案 |
|---|---|---|---|
| 水情 | 每天 10:40 | 水庫蓄水率和營運、供水燈號、台水每月供水量 | `docs/data/` 的 `reservoirs`、`reservoir_daily`、`alerts`、`water_alert_hsinchu`、`daily_use`、`_status` |
| 每週檢查 | 週一 09:20 | 比對台水官方檔案、找水源新聞，有東西就開 Issue | 只有 `data/` |
| 環境部資料 | 每月 3 日 11:20 | 水污染裁罰、新竹河川水質 | `docs/data/penalties.json`、`docs/geo/penalties.geojson`、`docs/tw/penalties2.json`、`docs/geo/wq_stations.geojson` |
| 發布網站 | 推上 `main`，或資料有更新時 | 先跑 `check_site.py`，過了才發布 `docs/` | — |

這些檔案由程式寫，**不要手改**，下次更新就會蓋掉。GitHub 的排程忙的時候會晚幾十分鐘。

### 規則

- **抓不到就保留上一版**，檔案和日期都不動。
- **對方要求真人驗證就停**，不換身分、不用瀏覽器假裝、不找代理。程式用自己的名字連線（`common.py` 的 `UA`）。
- **看起來不完整就不寫**：水庫少一半、裁罰少一成、燈號紀錄變少，都當作失敗。
- **蓄水率**：100–105% 寫 100，超過 105% 不寫百分比（兩份官方資料的容量對不上，例如阿公店水庫）。
- **燈號**：官方資料解除時不一定補紀錄。最後一筆是半年前以上的「限水」，就不顯示。
- **新聞和縣市資料只提醒，不自動上架**。要有人看過原文。
- **裁罰**：新竹只用放流口的位置，不可以改用廠房位置。竹科有些廠房在取水口上游，廢水卻排到客雅溪。
- **金鑰**只放在 GitHub Secrets 的 `MOENV_API_KEY`。不可以寫進檔案、commit 或執行紀錄。

### 水利署的資料要從台灣抓

2026-12-29 實測：GitHub 的主機連台水正常，連水利署會被切斷連線（從國外用瀏覽器開，會跳真人驗證）。所以**水庫和燈號由一台在台灣的 Windows 電腦更新**，GitHub 那邊每天仍會試一次，抓不到就跳過。

在那台電腦的 PowerShell 貼這一行，就會設定好每天 10:45 自動更新：

```powershell
irm https://raw.githubusercontent.com/webberliang/tea-water-map/main/scripts/setup_windows.ps1 | iex
```

- 它另外放一份專案在 `%LOCALAPPDATA%\tea-water-map-updater`，不會動到平常在改的那份。
- 電腦那時沒開，會在下次開機後補跑。每次的結果記在那個資料夾的 `update.log`。
- 做的事是 `update_local.ps1`：`git pull`、抓資料、檢查、推上 GitHub。兩邊同時更新也沒關係。
- 取消：執行同一個資料夾裡的 `scripts\install_task.ps1 -Remove`。

### 發布

- 機器人推的 commit 不會自己觸發發布，所以 `update-data.yml` 存好資料後會另外叫 `pages.yml`。改這兩個檔時不要拿掉那一步。
- 檢查沒過就不發布，線上維持上一版。
- 連續推兩次，前一次會被取消，以最後一次為準。
- 有沒有成功，看 GitHub 的 Actions。資料超過期限沒更新時，那次會標成失敗，GitHub 會寄信。
- `docs/.nojekyll` 要留著，不然 GitHub 會用 Jekyll 處理檔案。
- 要退回上一版，用 `git revert` 再推，不要改寫 `main` 的歷史。

### 手動執行

GitHub：Actions →「更新資料」→ Run workflow，選要跑哪一種。
自己的電腦：

```sh
python scripts/fetch_daily.py --only water   # 只更新水利署的三份
python scripts/check_site.py                 # 發布前檢查
```

地圖新增水庫時，在 `scripts/reservoirs.json` 加一行，隔天就會開始更新。

### 要人來做的：重做縣市資料

每週檢查開了「官方資料有改」的 Issue，才需要做這一段。

`docs/tw/r/`、`tw/l/`、`tw/base/`、`tw/dem/`、`tw/rivers2.json` 是程式產生的。工具在技能書 `tea-water-map-county`，**不在這個專案裡**，還需要它的工作資料夾（原始圖資和各縣市交件）。

用技能書時把 `TW_SITE` 設成這個專案的 `docs`，順序固定：

```
split → 查資料交件 → check → 審查 → 套官方座標 → members
→ build → merge → to_site → export_page → lpack → test_towns
```

- `build` 重跑後一定要再跑 `merge`。`lpack` 永遠排在最後。
- `to_site` 會整個換掉 `tw/r`、`tw/base`、`tw/dem`，並把 `tw/base_meta.json` 的 `version` 寫回 2。換過圖磚的話，跑完要自己把 `version` 加一。
- 技能書只更新資料。**不要用它或任何舊壓縮檔裡的 `app.js`、`app.css`、`index.html` 蓋掉 `docs/`**，專案裡的版本比較新。
- 手邊沒有工具時，錯字、連結、單一座標可以直接改 JSON。`tw/r/` 和 `tw/l/` 都有設施的名稱和座標，兩邊都要改。commit 訊息寫清楚改了哪個檔的哪一筆，因為下次重做會被蓋掉。

## 每次修改的步驟

1. **先更新**：`git pull --rebase`。這個專案會有不同工具來改，開工前先拿最新版。
2. **修改**：一次只做一件事，不要順手重排整個檔案。
3. **加版本號**：改了下面的檔案，引用它的 HTML 裡 `?v=` 要加一，不然訪客會看到舊的。

   | 改了 | 到哪裡加 |
   |---|---|
   | `app.js`、`app.css`、`layers3d.js` | `docs/index.html` |
   | `layers/layers.js`、`layers/layers.css` | `docs/layers/index.html` |
   | `tw/base/`、`tw/dem/` 的圖磚 | `docs/tw/base_meta.json` 的 `version` |

   資料 JSON 沒有版本號，瀏覽器大約 10 分鐘後會拿到新的。

4. **跑檢查**（需要 Python；有裝 Node.js 會連程式語法一起查）：

   ```sh
   python scripts/check_site.py
   ```

5. **在本機打開看**（直接點兩下 `index.html` 會讀不到資料）：

   ```sh
   python -m http.server 8000 -d docs
   ```

   打開 http://localhost:8000 ，電腦寬度和手機寬度（390px）都要看：
   - 首頁的台灣和縣市名稱都有出現，縣市選單有 22 個。
   - 選一個舊地區（新竹市）、一個新地區（臺中市西屯區）、一個離島（連江縣南竿鄉），水路和每一站都有內容。
   - 按「分層 3D」拉出來再收回去，地圖恢復原樣。
   - 開發者工具的 Console 沒有錯誤，Network 沒有 404。
   - 畫面上沒有 `undefined`、`NaN`。

6. **commit**：沿用現有寫法，英文祈使句，一個 commit 一件事。
7. **推上去之前先問使用者**。推了之後看 Actions 有沒有成功，再打開網站確認。

有「水污染裁罰」寫「資料整理中」是正常的：那個取水口還沒有上游範圍可以比對。不可以改成「沒有裁罰」。

這 7 個鄉鎮顯示「還查不到」是正常的：苗栗公館，高雄大社、仁武、橋頭、彌陀、梓官，金門烏坵。

## 資料規則

- **每筆資料標可信度**，只用這些詞：`官方資料`、`推定`、`示意`、`待確認`。沒有來源不能標 `官方資料`。
- **附來源**：名稱、網址、資料日期。
- **管線圖沒有公開**，路線一律標推定。只有官方或新聞說過走哪條路的，才照那條路畫，並附出處。
- **位置**：取水口、水庫、攔河堰用水利署的官方點位。沒有官方座標的寫「約略」。
- **找不到同名的河就不畫**，不要拿旁邊的河代替。
- **不評論水質好壞**。裁罰是上游場所的排放紀錄，不代表自來水不合格。
- **蓄水率不可以用綠、黃、橙、紅**。這是資料集的規定，避免和水情燈號混淆。
- **推定的句子要看得出是推定**，例如「你家的水可能主要來自…」。
- **不放內部用語**：工作單名稱、檔案代號、本機路徑、金鑰，都不能出現在 `docs/`。

## 授權

- 程式碼是 MIT。資料、圖片、聲音不是，見 `DATA_LICENSES.md`。
- `docs/tw/penalties2.json` 和 `flow.json` 的部分工廠座標取自 CC BY-NC 的整理檔，**不能商用**。每月更新跑過之後，`penalties2.json` 會換成環境部的原始資料。OpenStreetMap 資料要標示來源，改作後的資料庫也要用 ODbL。
- 新增資料來源時，同一次修改就要更新 `DATA_LICENSES.md`。

## 容易踩到的地方

- 路徑一律用相對路徑（`tw/r/tc.json`），不要用 `/` 開頭。網站在 `/tea-water-map/` 底下，用 `/` 開頭會 404。
- 新增地區要改的地方不只一個：`app.js` 的 `RG_SEED`、`RG_ALL`、`STAGE1_FILES`，以及 `tw/l/index.json`。
- `tw/l/` 裡的蓄水率是舊的，畫面會改用 `reservoirs.json` 的數字，不用管它。
- 四個舊地區的水路改了沒反應，先查 `tw/flow.json`，它會蓋掉原本的路徑和步驟。
- 村里界還沒載好時，幾何是一個點。算範圍前先用 `hasPoly()` 檢查。
- 會動的效果要尊重 `prefers-reduced-motion`；低階裝置（`lowEnd`）不開立體地形。
- 目前沒有程式在讀的檔案：`data/` 的 `supply_map`、`support_routes`、`support_candidates`、`treatment_plants`、`parks`、`news_pending`，`geo/` 的 `rivers.geojson`、`roads.geojson`、`trees.json`、`basemap_meta.json`，和 `tw/trees.json`。改它們不會影響畫面。要刪先問使用者。
