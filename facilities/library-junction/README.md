# 圖資大樓前 Y 字路口（S04／S05／S13）依正射影像放大

使用者 2026-12-04：「圖資大樓以及門口步道對比真實……問題應該就是路口太小不符合現實」。

## 依據（已量測，非推測）

國土測繪中心 2023 正射影像（WMTS `PHOTO2`，z20，約 0.14 m/px；座標原點同 `scripts/sample-terrain.py`，x 向東、z 向南）。

- 中央分隔島南緣路緣（柏油邊）在 x −30～−5 比模型原本的 V 形尖端（約 z −93）偏北 2～11 m：`islandCurb`。
- S04 東側在扇形廣場前有路邊停車帶：路緣由 z −42 的 x −17.5 漸寬到 z −70 的 x −12.9，再以大圓弧繞過扇形北角接 S13：`eastCurb`。
- S05 西側、S04 西側、S13 西北緣與模型相符（差 ≤ 1.3 m），不改。S13 東南緣（x > −4）被樹蔭遮住，未改。

## 做法

- 道路中心線、路寬（10.5 m）、縱坡輸入完全不動；只在 `data/campus.json` 的 `junctionFillets` 加 `library-y-*` 柏油補片（高度沿用共用道路高度場），補片向既有路面內側重疊 15 cm，避免 `onMotorRoad` 在共邊上出現點狀裂縫。
- 沿新路緣加白磚（`pedestrianAreas` 的 `library-y-walk-*`：分隔島側 3.0 m、扇形側 3.6 m），經 `build-pedestrian-patches.py` 與 `build-sidewalk-plan.py` 進入共用人行道面（磚面＝路面＋0.185 m）。
- 標線：`data/road-markings.js` 的 `s03-library-fan` 斑馬線加 `span`（延伸跨過停車帶到新路緣，兩端都有無障礙斜坡）；S13 斑馬線與停止線移到影像位置；路口內導引線改畫；`markingCut` 範圍內不畫路口邊線。
- 圖資大樓扇形 `approach` 外緣高度改取實際磚面高度（`scripts/library-heights.mjs` 的 `sidewalk` 查詢），4.05 m 內順接，消除原本與人行道間的藍色細縫與 0.15–0.9 m 落差；訪客傳送點 `geometry.arrival` 移到扇形旁的磚面 (−14.75, −44.25)。

## 重建順序

既有人行道／柏油資料不是可逐位元重現的（後來有局部修補），所以以 `REBUILD_WINDOW`（west,north,east,south）只更新本路口範圍，視窗外保留已提交的幾何（`scripts/rebuild_window.py`）：

```sh
python3 scripts/build-library-junction.py
export REBUILD_WINDOW=-60,-130,12,-32
python3 scripts/build-pedestrian-patches.py
python3 scripts/build-sidewalk-plan.py
python3 scripts/build-motor-pavement-plan.py
python3 scripts/build-road-regions.py
python3 scripts/build-library-interior.py   # B1 高度不變；若變了還要跑 build-library-terrace.py
unset REBUILD_WINDOW
python3 scripts/build-building-catalog.py
node tests/library-junction.mjs
```

`build-junction-fillets.py` 結尾會自動呼叫 `build-library-junction.py`，所以重建全部路口補片後本路口仍保留。

## 已知未處理

- 影像上的路邊停車格線、扇形北側停車場範圍、行道樹位置與屋頂外觀仍待核對。

## 2026-12-04 續：淺藍細縫

- 地形挖除範圍是鋪面外擴 5 cm，外緣那圈沒有東西蓋住而露出天空：`build-library-interior.py` 的 `_rim_fill()` 找出外緣 0.3 m 內未覆蓋的碎片，各補一條頂面等於相鄰最低步行面的薄緣石（共 14 片）。
- approach 南尖端外側草地比鋪面高 0.48 m（`library-heights.mjs` 的備援高度沒套用道路整地），斜看時從地形底下看到天空：`sidewalk` 查詢改用與 `index.html` 相同的 `gradeTerrain` 後地形高度（只影響沒有鄰接磚面的 4 個頂點；`walk`／`raw`／`terrain` 查詢與 B1 不變）。

## 2026-12-04 續 2：路緣圓弧過渡、圖資門前地磚

- 使用者：道路邊緣要用圓弧過渡。`build-library-junction.py` 在 `roundZone` 內對柏油做半徑 `kerbRadius`（6 m）的閉運算，新路緣離開／接回原路緣處的凹角補成相切圓弧，並以 `tipRadius`（1.5 m）開運算去掉新補片的尖角；東緣末端（`eastCurb` x>−6）改為漸近 S13 東南路緣的切線收尾。路緣白磚改由最終柏油邊外擴取得（隨圓弧走，不再有尖細磚條），東側只做到 `frontWalkEndZ`（原量測終點）。
- 使用者：圖資大樓門口部分的人行道改成與樓梯廣場相同的地磚（只有圖資前面）。`frontPaving` 多邊形（S04 東側、z −83～−43.5）內的人行道三角形與斜坡改用與扇形廣場 `paving` 相同的地磚貼圖（`site-details.js` 材質群組），其餘人行道維持白磚。

