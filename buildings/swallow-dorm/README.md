# 燕窩

> 2026-12-26：學校未公開的原始圖面已移出儲存庫，下文提到的這些 `source/` 檔案只留在使用者本機。各樓層的重繪示意圖在 `plans/`，見 [平面圖來源](../../docs/floor-plan-sources.md)。

修改 `building.json` 的 geometry／appearance 後，執行 `python scripts/build-building-catalog.py`。

第三學生宿舍施工單位公開專案及校方宿舍資料核對位置用途；窗組、色彩與外廊採保守近似，未當成測量結果。

來源：

- https://shinjou.com.tw/?act=project&ad_id=201909050018780&cmd=detail
- https://sso.nknu.edu.tw/Services/Web/Default.aspx?cMenuId=522&cWebIdx=595

可信程度：`provisional`；精確門位與尺寸待現場校正。

## 2026-11-22 平面圖外框與位置

依使用者提供的宿舍逃生動線圖（`source/dormitory-escape-plans.pdf` 第5–8頁）重描二至六樓外框為36頂點對稱輪廓（中央男舍塊、兩側廊翼、兩端旋轉約27°的女舍／男舍端棟；兩翼間缺口為花園）。比例取圖上4.0m房間模數（約0.0727m／像素），旋轉-8°與平移由正射影像擬合（`scripts/place-drawn-buildings.py`）。舊20頂點OSM輪廓保留為`beforeRelocationRing`，地形台地沿用`terrainRing`。

## 2026-12-24 依平面圖做成可走進去的建築

使用者：「直接開始做燕窩，做完我再來調整，先不用做房間傢俱」。取代上面的外框殼體。

- 產生器：`python scripts/build-swallow-dorm-interior.py`（需 shapely ≥ 2.1、numpy、scipy、triangle）→ `interior.json`，之後執行 `python scripts/build-building-catalog.py`。執行期：`interior.js`。測試：`tests/swallow-dorm-interior.mjs`、`tests/swallow-dorm-browser.mjs`。
- 座標：第6頁像素（0.0727 m／px），分中棟 C、側翼 W、端棟 E（轉30°）三個區塊，右半由左半鏡射。地形、道路資料與 `terrainRing` 都沒有更動。
- 依圖：B1（餐廳、K書中心）、1F、2–6F（同一張圖）、7F 的牆、門、窗、樓梯、電梯、廁所與曬衣場、房號；女舍大門在西側、男舍大門在北側；1F 南側花園平台與兩座螺旋梯。
- **模型估計，待使用者確認**：
  - 樓高 B1 4.5 m、其餘 3.3 m；外牆米灰色、樓層帶、欄杆樣式、屋頂女兒牆。
  - 平台上的花台與採光罩依正射影像；平台上的格柵棚架未做。
  - 側翼內側凸出的角廳只有 1F 有室內，2F 以上做成開放框架，7F 有頂蓋。
  - 側翼屋頂平台比 7F 高 0.6 m（四階）。
  - 電梯停靠：中棟 B1–7F，兩端棟 B1–6F。中棟樓梯不通 B1（圖上沒有畫）。
  - B1 機房為封閉實體；B1 北側的採光井未做。
  - 房號 35／37／39／41 依左半 07／05／03／01 鏡射。
- 坡地：建築四周約13 m內改成一片平順草坡（1F 接北側道路、B1 接南側中庭），外緣接原地形。兩個大門到道路之間的階梯是配合遊戲地形加的，圖上沒有。西側陽台旁的人行道較高，邊緣加了矮牆。
- 尚未做：房間傢俱（使用者指示先不做）、依照片調整外觀。
