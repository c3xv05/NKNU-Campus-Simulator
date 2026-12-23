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

## 2026-12-23（平面圖全面重讀：牆、窗、門、樓梯、廁所）

使用者：「再來處理寰宇大樓 我真的不知道在做什麼」。比照致理的規則：**平面圖為準**，圖上沒畫窗的就是一般牆。本節取代上面兩節中的樓梯級數、門數與「4F–6F 依 3F 圖面開窗」。

- **讀圖**：`scripts/extract-huanyu-walls.py` 直接讀 PDF 向量線，輸出 1F–3F 的牆、窗、門與 4F–6F 的窗（`walls.json`）。原本的窗是平均分配、位置與圖面不符，且走廊側的窗沒有做。
- **外形**：1F–3F 各用自己的圖面外牆（`OUTLINE`），陽台與平台另列（`OPEN_1F`、`BALCONY`、`PARAPET`）。跨過轉角的牆在轉角切開（`split_at_corners`），否則執行端會把外牆刷成室內漆色。
- **樓梯**：四座都是 9 級＋平台＋9 級（20 個級高、每級 18 cm），位置照圖。
- **門**：雙向推門的出入口做成玻璃門；圖上沒有門扇的房間入口維持門洞。302 與 303 之間圖上沒有牆，視為同一間。
- **廁所**：隔間、便器、洗手台照圖擺（`toilet_parts`）。
- **室內漆**：沿用致理 `finish.paint`，不再過曝成純白。
- **廣場磚**：2F 門廳原本疊了一塊廣場鋪面（`huanyu-passage-white-tiles`），已由室內地磚取代。

模型近似（圖上沒有標示）：玻璃門材質、窗台 0.9 m／窗頂 2.4 m、走廊窗 1.1–2.25 m、廁所隔間高度、女兒牆 1.0 m；圖上的「玻璃磚」以窗呈現。

未做：1F 北梯、東南梯的梯下儲藏間；1F 西側與南側平台往戶外的踏階（模型地面比 1F 低約 3.5 m，平台以女兒牆收邊）；B1。電梯、4F–6F 室內、101 階梯座位見下一節。

重建：`extract-huanyu-walls.py` → `build-huanyu-interior.py` → `build-building-catalog.py`。測試 `tests/huanyu-interior.mjs` 檢查每扇門淨寬、每座樓梯走到上一層、窗與圖面一致、牆不跨外牆轉角。

## 2026-12-23（電梯開放、4F–6F 室內、101 階梯教室）

使用者對三個提問的回答：「1.好 2.好 3.要 你自行判斷」＝電梯開放、4F–6F 做室內、101 做階梯座位（級數由開發端判斷）。

- **電梯**：圖上三座全開，1F–6F 每層都停。中央兩座門朝西、南側一座門朝北（`LIFTS`，執行端 `buildings/zhili/elevators.js` 支援 `x0`／`y0`／`y1` 三種門向，面板以各棟分開）。井壁是同一組量定的牆（`ELEVATORS`），各層一致，不隨單層線稿變動。
- **4F–6F**：牆、窗、門、廁所、陽台都照各自圖面，外形也各自不同（`OUTLINE`；5F、6F 西側外挑到 y −21.17）。陽台／露台列在 `OPEN`，沿自由邊自動加 1 m 女兒牆；圖上只有窗、沒有門的陽台就走不進去。外挑下方的柱與樑在 `FRAME`。實心量體 `solidAbove` 已取消。
- **101**：圖上沒有高程。入口與放映室在北端 1F，西南側門外畫了十級踏階與平台，正上方又是 2F 露台，因此判斷為由北往南**往下**降：十級 × 16 cm = 1.6 m（`HALL_DROP`），九排、每排深 1 m、共 144 席，最前方是平的講台區，側門接戶外十級踏階回到 1F。級高、座位排列、黑板與講桌都是模型近似；若有照片或實際高度，改 `RISE`／`HALL_TREADS`／`SIDE_TREADS`。
- 下沉範圍的地形由 `site.cuts` 挖開；中庭實心基座（`courtyard.zhiliExtension.baseRegions`）也在這個範圍讓開，`build-teaching-courtyard.py` 重建時會照做。
- 模型近似：車廂內裝與速度、樑柱尺寸、女兒牆高度、依房名擺放的家具。

未做：B1、屋頂（6F 以上樓梯不開放）。
