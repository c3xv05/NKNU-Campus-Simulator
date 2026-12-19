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


## 2026-12-18：路口與 S13 坡度均勻化

使用者：S05／S13 交界的路口坡度不平均且太陡。量測（修正前）：

- S13 從路口往東南先有約 20 m 幾乎平的段落（1～6%），接著 40 多 m 以 21～25% 下降；原因是籃球場西南路口降 4.68 m 的 70 m 融合幾乎全部擠在只有約 65 m 長的 S13 中段（原始地形只有約 8%）。
- 路口南半、分隔島尖端旁（x −24～−12，z −98～−104）柏油有 30～59% 的折痕，北半只有約 13%。

做法（`library-junction-grade.js`，設定在 `data/library-junction-grade.js`；由 `roads.js` 以加法修正疊在共用道路高度場上，與 `junctionOffset` 一樣走共用 grade grid，柏油、白磚、步行面與地形融合用同一組三角形）：

1. S13 中心線：站距 22 m（西南路口 16 m 核心外）到 56 m 拉成單一均勻縱坡，±4 m 平均圓順；同一抬升量橫向套用到整個路幅（12.5 m 內全量、24 m 淡出），橫坡不變。
2. 路口：以 (−19, −99) 為圓心、半徑 18 m 的圓盤內改為邊緣高度的調和（Laplace）曲面，內側 8 m 漸變接回；S05 中心線兩側 10 m 內固定不動（維持 S05 人行道橫向水平，`campus-refinements`／`s05-frontage-grade` 的 2% 限制），外側 3 m 再漸變。

結果：S13 均勻約 20～21.5%（原 17～25% 且有平段），路口柏油最陡處由約 59% 降到約 40%（S05 與 S13 之間本身約 25～27% 的高差無法再降，除非改動西南路口降幅或路口高度）。S05、S04、扇形廣場 approach、西南路口核心高度都不變，所以不需重跑本路口的建置流程或 `build-library-interior.py`。

測試：`tests/library-junction-grade.mjs`；`junction-half-floor.mjs` 兩個比較網路都關掉本修正（`libraryJunctionGrade:false`），只檢驗西南路口降層本身。

### 2026-12-18 續：扇形停車帶轉進 S13 的彎道（鼓起的彎）

使用者：那個鼓起的彎要更平順。沿東側路緣弧線（`eastCurb`，扇形北角繞到 S13）量測，路面先以約 5～9% 上升，在 z≈−85 約 6 m 內轉成 −15～−20% 下降，每 3 m 坡度變化達 7～9%。

`data/library-junction-grade.js` 的 `kerbsAfter`（最後套用）：從 (−11.6,−74) 到 S13 的 (0.91,−100.15)，每一條與路緣平行的線各自改成一條三次 Hermite 豎曲線，兩端高度與坡度維持原樣（停車帶約 +5%、S13 約 −20%），也就是兩端坡度所允許最長、最圓的頂。路面側 8 m 內全量、14 m 淡出；路緣外（白磚）側 4 m 全量、7 m 淡出，不把草坡拉進來。結果：每 3 m 坡度變化 ≤4%（原 7～9%），頂點約降 0.5～0.9 m；S13 接進路口那段也一起順成 21% → 18 → 16 → 15 → 13 → 9%。

因為扇形廣場 approach 南端與 S04/S05 交點附近高度有變，改完要重跑 `python3 scripts/build-library-interior.py`（B1 仍是 10.21，`tests/library-interior.mjs` 檢查）；`tests/library-junction.mjs` 檢查 approach 與白磚齊平。

### 北側島鼻路緣（2026-12-19）

使用者：北側（S05→S13 分隔島鼻那條路緣，`islandCurb`，z −104～−116）的坡度沒有平均。量測（路緣內 1 m，每 3 m）原為 −20、−14、−17、−33、−53、−55、−30、−19%，中段折成 53～55% 陡降。`kerbsAfter` 第二條：從 (−25,−104.5) 到 (1.5,−114.6) 的三次 Hermite 豎曲線，路面側 3 m 全量、6 m 淡出（再寬會把 S13 的均勻坡拉到 24%），島外側 4 m／7 m。結果約 −20、−15、−28、−32、−30、−33、−30、−30、−29、−27、−25、−23%，最陡由 55% 降到約 33%。S05 人行道一側必須維持水平（橫坡 <2%），所以接 S05 邊緣那一處 −15→−28% 的轉折保留。S05 西北側上坡段（約 21～24%）仍未處理（選項 C，待使用者決定）。
