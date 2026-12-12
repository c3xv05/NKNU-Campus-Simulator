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
