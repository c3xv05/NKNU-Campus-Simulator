# 寰宇大樓

修改 `building.json` 的 geometry／appearance 後，執行 `python scripts/build-building-catalog.py`。

校方實驗室及校園資料確認寰宇大樓位置與樓層用途；依同組教學區作紅磚混凝土構架近似，尚待正面照片校正。

來源：

- https://c.nknu.edu.tw/affair/Page.aspx?Kind=envedu&PN=623&SN=297

可信程度：`provisional`；精確門位與尺寸待現場校正。

## 2026-11-29（1F–3F 依平面圖建立可步行室內）

依 `source/floor-{1,2,3}.pdf`（化學系館 1:300 平面圖）建立 1F–3F 室內與 4F–6F 實心量體：
- **流程**：`scripts/extract-huanyu-walls.py`（向量雙線抽牆→`buildings/huanyu/walls.json`）→ `scripts/build-huanyu-interior.py`（編譯 `buildings/huanyu/interior.json`，5 cm 格點）→ `scripts/build-building-catalog.py`。
- **高程對位**：基底為圖面 B1（`base = 35.198 m`，實體基座填至地形）；**1F**（`level = 3.6`，`38.798 m`）齊平中央廣場下層；**2F**（`level = 7.2`，`42.398 m`）齊平中央廣場上層與 S06 詠霽路 T 形入口平台（`huanyuAccess`）；**3F**（`level = 10.8`，`45.998 m`）；4F–6F 為實心量體依 3F 圖面開窗（`facadeFloorOffset: 1`）。
- **共用執行端**：`buildings/zhili/interior.js` 註冊 `HUANYU_OSM = 444867694` 至 `PLAN_OSMS`（支援 `forceOpen`、`facadeFloorOffset`、自訂 2F 主入口招牌 `data.sign`），並具備與致理／高斯同級 `finish`（60 cm 地磚、米白內牆、黑踢腳板、輕鋼架天花板、門框與走廊門牌）；`buildings/renderer.js` 在存在 `zhiliInterior` 時優先取代通用 `passage` 外殼。
- **驗證**：`node tests/huanyu-interior.mjs`（1F–3F 全空間 100% BFS 可達、4 座疊放樓梯 8 段實走、2F 露台與接未來廣場無縫銜接中央廣場上層）。

## 2026-12-04（1F–3F 平面圖嚴謹校核：缺牆補齊、全棟門框門牌與 2F 出入口修正）

- **補回被 `repeating_lines` 誤刪之真實 PDF 雙線隔牆**：1F `102 控制／放映室` 東牆（`y = -0.95..-0.82`，收緊門洞至圖面寬度）、`105`/`107` 靠玄關側實牆；2F `202 副室`、`206 副室`、`211`/`213 副室` 完整隔牆與 `210 瓦斯存放室` 西實牆。
- **門洞偵測與空間分區修正**：改於空間 BFS 前先直接從 `walls_final`（不膨脹，避免緊鄰 0.65 m 結構柱的教室門被過濾）偵測門洞並於 BFS 期間暫時封閉門洞，搭配雙走廊中心線密集種子，讓走廊與各房間嚴格止於各自門口；1F／2F／3F 門物件（門框＋走廊門牌）由 `13 / 12 / 9` 提升至 `37 / 26 / 25`。
- **2F 出入口對齊**：西側主入口改對齊 PDF 四扇對開門精確寬度（`x = -21.79..-17.95`），並補開南翼走廊通往 2F 中庭露台（`216`/`214` 之間）雙開門（`x = -45.95, y = 2.00..4.00`）；`201` 錨點移至門口淨空區 `[4.2, -12.5]`。
- **驗證**：`tests/huanyu-interior.mjs`（100% 空間可達、8 段樓梯實走）、`tests/room-search.mjs` 全數通過。


