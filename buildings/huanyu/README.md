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

