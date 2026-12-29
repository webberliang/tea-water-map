# 資料來源與授權

MIT 授權只包含這個專案的程式碼，不包含下面的資料、圖片和聲音。

各資料檔的 `source` 欄位寫有出處；下面是整理。重新使用時請保留來源標示。

| 資料 | 來源 | 授權 | 用在哪裡 |
|---|---|---|---|
| 地形、行政區界、水庫、河川、集水區、保護區、灌排渠道、供水轄區、水質、污染場址 | [政府資料開放平臺](https://data.gov.tw)：內政部、經濟部水利署、農業部農田水利署、環境部、台灣自來水公司 | 政府資料開放授權條款 第 1 版 | `docs/geo/`、`docs/data/`、`docs/tw/`、`docs/kh/`、`docs/ml/`、`docs/tn/` |
| 16 個新增地區的淨水場座標、供水鄉鎮、原水、出水能力 | 台灣自來水公司：[供水轄區資訊](https://data.gov.tw/dataset/36602)、[給水廠出水能力](https://data.gov.tw/dataset/25687)、[各供水系統及其行政區範圍對照表](https://www.water.gov.tw/ch/OpenData?nodeId=3395) | 政府資料開放授權條款 第 1 版 | `docs/tw/r/` |
| 取水口、水庫和攔河堰的位置 | 水利署[水庫集水區暨自來水水質水量保護區查詢系統](https://web.wra.gov.tw/wratppr/sencad/)的圖層，2026-12-25 讀取 | 只引用位置 | `docs/tw/r/`、`docs/tw/flow.json`、`docs/tw/l/`、`docs/geo/` |
| 其他淨水場的登記座標 | 環境部[列管事業基本資料 EMS_S_01](https://data.moenv.gov.tw/dataset/detail/EMS_S_01) | 政府資料開放授權條款 第 1 版 | `docs/tw/r/`、`docs/tw/l/` |
| 臺北、金門、連江的淨水場，各地水源說明 | 臺北自來水事業處、金門縣自來水廠、連江縣自來水廠、水利署和新聞，連結寫在每一座設施和每一步的說明裡 | 只引用數字和事實 | `docs/tw/r/` |
| 16 個新增地區的鄉鎮村里界 | 內政部界線，經 [taiwan-atlas](https://github.com/dkaoster/taiwan-atlas) 整理 | 程式 MIT；界線依政府資料開放授權條款 第 1 版 | `docs/tw/r/` |
| 每天更新的水庫蓄水率和營運、供水燈號 | 水利署：[水庫水情](https://data.gov.tw/dataset/45501)、[水庫每日營運](https://data.gov.tw/dataset/41568)、[枯旱預警](https://data.gov.tw/dataset/36695) | 政府資料開放授權條款 第 1 版。蓄水率不可以用綠、黃、橙、紅表示 | `docs/data/`、`data/history/` |
| 每月供水量、官方檔案的上一版 | 台水：[每月供水量](https://data.gov.tw/dataset/152911)、[供水轄區](https://data.gov.tw/dataset/36602)、[出水能力](https://data.gov.tw/dataset/25687)、[供水系統範圍](https://www.water.gov.tw/ch/OpenData?nodeId=3395) | 政府資料開放授權條款 第 1 版 | `docs/data/daily_use.json`、`data/official/` |
| 水污染裁罰和場所座標（每月更新跑過之後） | 環境部：[裁處資料](https://data.gov.tw/dataset/34101)、[列管對象基本資料](https://data.gov.tw/dataset/118447) | 政府資料開放授權條款 第 1 版 | `docs/data/penalties.json`、`docs/tw/penalties2.json`、`data/ems_coords.json`（最初的座標取自下面 CC BY-NC 的整理檔） |
| 道路、水路、部分設施外框 | © [OpenStreetMap 貢獻者](https://www.openstreetmap.org/copyright) | ODbL 1.0。改作後的資料庫也要用 ODbL 公開 | `docs/tw/roads_*.json`、`rivers.geojson`、`streams.geojson`、`rivers2.json`、`docs/tw/r/`、`docs/tw/l/`、`docs/geo/` 裡標示 OSM 的檔案 |
| 地表覆蓋 | [ESA WorldCover 10 m 2021 v200](https://esa-worldcover.org) | CC BY 4.0 | `docs/tw/base/` |
| 苗栗山區一小塊地形 | [Copernicus DEM](https://dataspace.copernicus.eu) | Copernicus 資料條款 | `docs/tw/dem/`、`docs/tw/base/` |
| 苗栗、臺南、高雄的水污染裁罰和場所座標 | 環境部 EMS_P_46（2024-02 版）、EMS_S_01，由[綠色公民行動聯盟](https://github.com/gcaa-org-tw/thaubing-esg)整理 | **CC BY-NC 4.0，不能商用** | `docs/tw/penalties2.json`，以及 `docs/tw/flow.json` 裡臺南、苗栗、高雄部分飲料工廠的座標（`fac` 欄位） |
| 網格和向量圖磚檔 | 取自 [a91453/railway-game-ios](https://github.com/a91453/railway-game-ios) 公開的資料檔 | 依上面各原始資料的授權；沒有使用該專案的程式 | `docs/tw/` |
| 園區用水、再生水 | 各管理局、台水、企業永續報告和新聞，連結寫在每一步的說明裡 | 只引用數字和事實 | `docs/tw/parks_flow.json` |

其他：

- 地圖引擎 [MapLibre GL JS](https://maplibre.org/)（BSD-3-Clause），3D 頁面用 [three.js](https://threejs.org/)（MIT），兩個都從 cdnjs 載入。
- 語音導覽用 Windows 內建的 Microsoft Hanhan 語音錄製，不包含在程式碼授權裡。
- 「茶水表」logo 和入口圖示（`docs/img/`）不包含在程式碼授權裡，要使用請先詢問。
