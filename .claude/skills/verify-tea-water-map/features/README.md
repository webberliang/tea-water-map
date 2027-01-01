# 茶水表的功能地圖

這個資料夾是驗證「使用者看得到的行為」的依據。操作網站之前先看這一頁，再打開對應的功能檔照著做。

## Baseline preconditions

- 在專案根目錄執行，`docs/` 就是要驗證的版本。
- `node .claude/skills/verify-tea-water-map/scripts/verify.mjs doctor` 全部是 ✓。
- 每次都是全新的瀏覽器設定檔，從首頁開始，網址沒有 `#`。
- 不需要測試資料。網站不會寫入任何東西，所以也沒有要還原的。
- 不要操作不是這次開的瀏覽器或伺服器。

## Driving conventions

- 下面用 `verify` 代表 `node .claude/skills/verify-tea-water-map/scripts/verify.mjs`。
- 兩種寬度都要跑：`desktop` 是 1440×900，`mobile` 是 390×844 加觸控。版面在 860px 換成手機版。
- 優先用 `id`、`data-` 屬性和按鈕文字，不用座標。
- 新竹市、連江縣南竿鄉、臺中市西屯區分別代表舊地區、離島、新地區，三種資料格式不同，不能互相代替。

## Proof and skip reporting

- 附上 `report.json` 和截圖的資料夾，說明跑的是哪個 commit、有沒有還沒 commit 的修改。
- 截圖要真的打開看過才能說畫面正常。
- 沒跑到的入口要照實寫，不可以用別的入口代替。
- 沒過的要附上那一項的訊息和 `…-failed.png`。

## Feature entry contract

每個功能檔先用一段話說明使用者看到什麼，接著固定四個 H2，順序不變：`Sub-features`、`How to get to it (user POV)`、`Driving it with verify.mjs`、`Gotchas`。

## Features

- [首頁和縣市選單](./county-menu.md)：首頁地圖的 20 區名稱、22 個縣市的選單。
- [選地方看水路](./town-route.md)：等待卡、結果摘要、每一站、地圖上的水路。
- [分層 3D](./layers-3d.md)：從地圖拉出五層、收回平面、地圖復原。

## 還沒有寫的功能

下面這些使用者都用得到，但這個技能**還沒有驗證**。改到它們時要自己打開網站看，最好順手補一個功能檔：

飲料的水、園區的水、搜尋、定位、村里、水情面板、圖層開關、圖例、資料來源、自動播放和語音、深色模式、獨立的分層 3D 頁、知識圖譜頁。
