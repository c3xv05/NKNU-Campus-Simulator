# 文萃樓

修改 `building.json` 的 geometry／appearance 後，執行 `python scripts/build-building-catalog.py`。

2020新聞附校方提供文萃樓全景：低層招待所、上部淺色牆、紅磚基部與陽台。

來源：

- https://newtalk.tw/news/view/2020-02-10/364753
- https://www.atanews.net/?news=65274

可信程度：`published-photo`；精確門位與尺寸待現場校正。

## 2026-12-12 實際輪廓、光達地形與東北停車場（使用者同意）

- **輪廓**：`geometry.ring` 改為國土測繪中心通用電子地圖加值分棟建物框（WMTS `BUILDX`）判讀的輪廓，面積約 915 m²，入口在南側凹口；舊 OSM 輪廓保留於 `beforeBuildxRing`。`data/wencui-site.js` 的 `wencuiRing` 必須與此相同。
- **平台**：`platformAnchor` 設在南側凹口 [-258,-56.5]，`platformOffset` −1.3，平台約海拔 140.0 m，落在光達 140 m 等高線上。
- **地形**：`data/wencui-terrain.js` 與 `terrain-calibration.js` 的 `wencuiHeight`。以 140／130 m 光達等高線重建文萃樓西北側谷地；S06 西側山脊（`westRise`）在距輪廓 55–120 m 內漸收為零。S06／S07／S20／S22／381735518 車道中心 6 m 內不改；側門回收場、水塔與警衛室周圍也維持原地形。
- **停車場**：`wencuiLot` 是 2023 正射影像判讀的東北側瀝青停車場，地面整平到海拔 140.3 m，由 `facilities/wencui-site/renderer.js` 繪製。四格停車格線與路緣是模型近似；出入動線尚未確認。
- **支路**：399908546 改走到南側凹口，與建物距離約 3.2 m，`facilities/wencui-arrival/layout.json` 的 `restoredLine` 同步。柏油路面以 `REBUILD_WINDOW=-268,-62,-244,-36` 局部重建。
- 檢查：`tests/wencui-site.mjs`。
- 外觀（陽台、紅磚基部、分區屋頂）仍沿用舊的 guesthouse 樣式，待照片校正。

## 2026-12-18 矩形主體與有屋頂的下車處（使用者更正）

使用者：「實際上文萃樓是一個矩形建築，往馬路凸出來的部分是有屋頂的下車點」。
- **主體**：`geometry.ring` 改為矩形，約 46.0×18.3 m。矩形的長邊與兩端取自 BUILDX 框；2026-12-12 的 BUILDX 輪廓保留於 `beforeRectangleRing`。
- **下車處**：BUILDX 往東南（馬路方向）凸出的部分改為 `data/wencui-site.js` 的 `wencuiCanopy`，約 10.6×12.4 m，由 `facilities/wencui-site/renderer.js` 的 `addWencuiCanopy` 繪製：
  - 平屋頂淨高 3.6 m，外側兩根柱；
  - 建築面設入口門，屋頂外緣立「文萃樓」招牌；
  - 建築本身的通用入口雨遮已關閉（`appearance.showEntrance:false`）。
  - 柱子已加入 `walkObstacles`。
- **車道**：399908546 從西南側駛入下車處，停在屋頂下，與建築面相距約 6.3 m。
- **平台**：`platformAnchor` 改在下車處的建築面，地坪＝下車處車道路面＋0.12 m，約海拔 141.6 m，比光達 140 m 線高約 1.5 m（模型近似）。
- 淨高、柱數與入口寬度都是模型近似。

## 2026-12-18 停車場改為下車處往東北延伸的車道（使用者更正）

使用者：「從空拍圖看得出來是道路沿著平行建築的方向延伸過去的」。
- **判讀方法**：把 2023 正射影像沿建築長軸旋轉後判讀。
- **車道與停車場**：`data/wencui-site.js` 的 `wencuiLot` 是 L 形，約 289 m²：
  - 車道：從下車處（接 399908546 終點）沿東南面往東北，寬約 5.8 m；
  - 停車場：在建築東北端外擴成約 12.2×9 m；
  - 停車格：四格垂直停車格靠西北側。
- **邊界**：東南側有白色路緣，東北端是白牆。`wencuiLotKerbs` 的路緣與 `wencui-lot-edge` 的擋土面依影像繪製，高度是模型近似。
- **高度**：車道與停車場整平在海拔 141.5 m（`wencuiTerrain.lotLevel`），與下車處路面、文萃樓地坪同高；光達 140 m 線經過停車場，模型高約 1.5 m。
- **地面處理**（`facilities/wencui-site/surface.js`，`index.html` 在 S06 整坡後呼叫）：
  - S06 道路整坡會把停車場東北角往路面拉低，所以 `gradeWencuiLot` 在整坡之後把停車場網格點拉回原高度，外圍 6 m 漸變。
  - 鋪面頂＝整平高度或地面，取較高者（`lotSurface`）；行走高度用同一個函式（`wencuiLotWalk`）。
  - 邊緣地面比鋪面低的地方，以白色擋土面收邊。
- 舊的東北側凸多邊形停車場已取代。

## 2026-12-19 下車處往 S06 的階梯（使用者描述）

使用者：「文萃樓門口往S06有階梯，從入口處的馬路到S06，下去後差不多剛好在歸燕入口對面」。
- **位置**：`data/wencui-site.js` 的 `wencuiStair`，從下車處車道東南緣垂直於建築往東南走到 S06 西北路緣，寬 2.8 m。
  - 軸線在建築長軸座標 along −95.9，比歸燕食巢主入口雨遮的軸線（約 −99）往東北偏約 3 m，以避開下車處外側柱；落點仍在歸燕入口對面。
- **組成**（`facilities/wencui-site/renderer.js` 的 `addWencuiStair`）：
  - 上方平台接車道，高度＝停車場整平高度；
  - 一段直階梯：級高 = 高差 ÷ 階數（目標 0.16 m），級深 0.33 m；
  - 下方步道接 S06 路面。
  - 平台與踏階都是實心塊體，延伸到地面以下。
- **高差**：模型中車道約海拔 141.5 m，S06 約 140.7 m，所以目前只有 5 階、每階約 0.16 m。真實高差未查證；若實際階數不同，應先校正下車處或 S06 的高度，不要直接改階數。
- **地面**（`createWencuiStair().grade()`，`index.html` 在停車場整平後呼叫）：
  - 鄰近 4 m 網格點貼齊平滑剖面，且不高於往下坡一個網格對角距離內的最低階面，所以三角形地面不會蓋住短階梯或底部步道；
  - 外圍 4 m 漸變回原地形。
- **行走**：在階梯範圍內用階梯高度（`wencuiStair.heightAt`），但機動車道上不套用。
- 未做扶手；材質與寬度是模型近似。
