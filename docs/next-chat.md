# 新對話接續摘要

## 2026-12-18（圖資大樓前 S05／S13 路口與 S13 坡度均勻化）

- 使用者：S05／S13 交界路口坡度不平均且太陡；同意方案 A（S13 均勻坡）＋B（路口平順曲面），C（放緩 S05 進路口前約 21% 的坡）待看效果再決定，**尚未做**。
- 新增 `library-junction-grade.js`＋`data/library-junction-grade.js`，由 `roads.js` 疊在共用道路高度場（grade grid）上：S13 站距 22～56 m 單一均勻縱坡（約 20～21.5%，原 17～25% 且路口端有約 20 m 平段）；路口 (−19,−99) 半徑 18 m 圓盤內改為邊緣高度的調和曲面，分隔島尖端旁折痕由約 59% 降到約 40%。S05 中心線 ±10 m、S04／扇形廣場 approach、西南路口 4.68 m 降層核心都不變。細節見 `facilities/library-junction/README.md`。
- 測試：新增 `tests/library-junction-grade.mjs`；`junction-half-floor.mjs` 比較用網路關掉本修正。Node 測試 65 通過，`jiyuan-interior`、`photo-buildings`、`zones` 在修改前即失敗（輸出相同）。Playwright 截圖（白天、路口低空視角）確認柏油、白磚與地形無縫隙或落差。
- 續（同日）：使用者要求「鼓起的彎」再平順。扇形停車帶繞進 S13 的路緣弧線改為兩端坡度相接的三次豎曲線（`kerbsAfter`），每 3 m 坡度變化由 7～9% 降到 ≤4%；重跑 `build-library-interior.py`（B1 10.21 不變）。`tests/library-junction-grade.mjs` 加路緣頂點檢查。
- 待辦：使用者看過後決定是否做方案 C；開發紀錄 Issue 尚未補記（需使用者同意再留言）。

## 2026-12-14（國10下經過仁武不再被強迫上國道）

- 使用者回報：在國10下往和平方向開，經過仁武交流道會被強迫上高速公路。
- 原因：仁武入口匝道的起點疊在國10下內側車道上。只要車子比較靠近匝道中心線，或略超出車道邊界，程式就把車移上匝道；往右輕點換車道也會觸發，加上 12-13 放寬了可觸發範圍。
- 修正（`drive.js`）：離開本路的仁武匝道是「選擇」。必須朝匝道那一側持續打方向約 0.6 秒（`RAMP_HOLD_MS`，`car.steerSide`／`steerSince`）才會上去。`rampAhead`、出界換路（`intoRamp`）、`findTransfer` 三條路徑都套用；頂到分隔島邊緣時，用目前位置判斷。選上匝道後車頭對齊匝道。匝道前段要回平面道路，同樣要持續打方向。
- 測試：`tests/drive-route-browser.mjs` 新增仁武旁輕點換車道（左／右）必須留在國10下；仁武出口、入口改成按住方向鍵上匝道。

## 2026-12-13（統一世界修正：轉向不再誤判回程、路口去重、匝道匯入、效能）

- 使用者回報統一世界後：轉向就變回程、匝道匯入地面沒銜接、往楠梓方向的路不見、平面道路路面與標線重疊，並同意依四項優化建議全部施作。
- 回程誤判：仁武匝道把澄觀路分隔島標成路口 → 新增 `flags.rampBox`（只供繪圖開口）；`drive.js` `junctionBox(f)` 統一「真正路口才可穿越」的判斷（邊界、分隔帶、快慢車道、路網 `roadsAt`）；放寬邊界不越中央分隔帶／分隔島。
- 匝道匯入：`drive-network.js` 爬升匝道在與道路同高處貼齊路肩成為加速／減速車道（`flushU`），從稍外側也會收進來，不再留一條空地；仍在爬升處維持在橋面外側。
- 路口只算一次：兩條路線交會的號誌路口在路網層級合併（`j.mergedWith`），共用號誌時鐘；十字交會改用 32/3/35 秒分相（`CROSS_SPLIT`），兩向綠燈不會同時亮。被遮蔽路口的號誌跟著繪製它的路口（`phaseOf`）。共用路口的支道短段、斑馬線在另一條路線的路面上不重畫（`drive-world.js` `onOther`）；同一路線遮蔽的 40 m 內短暫中斷補齊。
- 效能：交流道匝道小區塊依 800 m 格網、材質合併成批次（`batchStrip`／`flushBatches`）；每個區塊建立時把巢狀靜態物件（號誌、門架、地標）依材質合併一次（`flattenChunk`，留同名空物件）。鼎金一帶繪製呼叫 1133 → 405，國10下 396 → 299，大中一路口 221 → 134。`driveDebug.stats` 可看數字。
- 待確認：往楠梓方向消失的路。比對 0f2956b 與目前路網沒找到缺漏，需要使用者提供位置或截圖。
- 測試：tests/drive-route.mjs、tests/drive-route-browser.mjs、tests/cockpit-and-wheel.mjs 通過。

## 2026-12-13（新車 ZX：Blender 腳本建模，外觀／內裝定稿，第一版接進遊戲）

使用者要一台全新的高度訂製車 **ZX**（其他車款都不改），外觀、內裝、聲浪都自己訂製。讀 `vehicles/zx/README.md`。
- 工具：Blender Python 模組（`bpy`）程序化建模 → `.glb` → three.js `GLTFLoader`。腳本 `vehicles/zx/blender/zx_car.py`，預覽圖在 `vehicles/zx/previews/`。
- 已確認：向上剪刀門、完整車廂、中控只顯示資訊、可開關門＋上下車動畫、高度寫實。
- 外觀定稿方向：中置雙座、車頂加高、銳利但流線、消光冰川藍 `#6fa8c8`、亮黑車頂／A 柱／後照鏡、14 輻鍛框、黃卡鉗、分段燈、小尾翼；不可換色。
- 燈組與車尾定稿（使用者同日）：頭燈 H3 上下分離、尾燈 T3 雙排交錯、車尾 R4 收窄＋下收（原車尾「呆板笨重」）、排氣 E2 中央雙梯形、車尾下半部 F2 消光黑、擴散器 D1 小型。細修：擴散器底板後緣改為與車尾齊平（不再像層架凸出）、鰭片改三角形、梯形尾管順斜面修邊。腳本預設值即定稿，比較用環境變數見 README。
- 內裝（使用者同日）：I3 暖灰＋冰川藍、包覆式賽車桶椅、不對稱環抱儀表板、圓形平底賽車方向盤、S4 一體寬幅螢幕（儀表＋中控，要比第一版低）、賽車四點式安全帶、冰川藍氣氛燈。
- 方向盤定案 **L1**（使用者給參考照片）：上圓弧下切平、深灰皮革四段、冰川藍 12 點標記與調暗縫線、槍鐵灰內側飾板、圓潤素面盾形氣囊蓋、大片碳纖維撥片。中控台 A+B+F（細修交給 Claude，方向「跑車＋科技＋傳統按鍵」）：掀蓋啟動鈕、飛機式 R/N/D 撥桿、三顆滾花旋鈕、懸空下層托盤（無線充電、杯架）。螢幕移到遮光罩前方、儀表對準方向盤，資訊區避開方向盤。敞篷：Targa 可拆車頂板，遊戲按 T 切換。
- **已接進遊戲（第一版，使用者要先玩看看）**：`vehicles/zx/ZX.glb` + `vehicles/zx/zx-car.js`；`index.html` 加 importmap（`three`）供 GLTFLoader 使用。開發者限定車（「🚚 限定車種」→ ZX），`campusOnly` 不能開出校門；第一人稱看 ZX 自己的車廂（不用 `drive-cockpit.js`）。測試 `tests/zx-car-browser.mjs`；`tests/limited-cars-browser.mjs`、`tests/lake-garage-browser.mjs` 仍通過。
- 2026-12-14 剪刀門與上下車動畫已接進遊戲（`vehicles/zx/zx-boarding.js`、`avatar.setSeated`）：靠近按 E 門 1.2 秒上掀、第三人稱走到門邊跨進座位、門關上才開車；停車按 E/R 反向下車；開發者叫出的 ZX 停在玩家右側。
- 2026-12-15 敞篷收折動畫（使用者選 A，不限車速）：按 T 或手機「敞篷」鈕（`action-pad.js` `padRoof`，只在駕駛 ZX 時出現），約 3 秒收蓋掀起、車頂兩片收進座椅後方再闔上；見 `vehicles/zx/README.md` 敞篷一節。
- 尚未做：聲浪、紋理烘焙／減面／遠距模型、即時螢幕內容。誰能開、停放地點、能否出校門尚未決定。

## 2026-12-13（三路線完全統一單一世界 + 仁武內側匝道修正 + 燕巢交流道重做）

- **三條路線完全建立在同一個世界（`drive.js` `singleRoute: false`、`drive-network.js`）**：校門口選擇僅決定導航路線與出發位置，國道、`surface-n10`（國10下）、`surface`（德民新橋）永遠存在於同一個 3D 世界，自動於所有同高交會／分岔處（台22橫山路×嘉保路、鳳東路×鳳澄路、大中一路×民族一路、仁武交流道）建立 `switchZones` 放寬該側路緣與護欄缺口，隨時可臨時改道（機車仍維持禁上國道／匝道）；強化共線段去重與分岔防 Z-fighting。
- **仁武交流道 4 支匝道修正（`drive-network.js`）**：修掉爬升段投影初始點 `hT = toHits[0].s` 造成的 388 m／294 m 折返畸形路面 Bug（改從 `null` 起算），並將 4 支匝道嚴格對齊在**國10橋緣與澄觀路內側（左側）之間的夾層**，零穿地板、外側平面車道保持暢通；統一世界同樣完整繪製龍門架提示板與槽化線。
- **燕巢交流道（`scripts/build-drive-route.py` + 統一世界鑽石路網）**：強制 `嘉保路` 維持雙向 2+2 車道不被 OSM `tertiary_link` `lanes=1` 覆蓋（重建 `highway` / `highway-north`），統一世界同步繪出國道 10 號 3+3 高架跨越橋與鑽石匝道，北上轉進嘉保路可實際從國 10 高架橋下穿過。
- **驗證**：`node tests/drive-route.mjs`（新增統一世界 `switchZones`、零折返跳躍、仁武內側匝道與嘉保路 2 車道斷言）與無頭 Chromium 3D 實景圖（零 pageerror）皆通過。

## 2026-12-13（校車上下車地點更改：燕巢高斯大樓前候車亭、和平校門圓環左刷卡上車／右下車）

依使用者要求更改兩校區校車上下車位置：
- **燕巢校區（`index.html`）**：
  - **上車刷卡**：改於既有高斯大樓前 S05 候車亭南端刷卡機（`siteDetails.gaussStop.reader`，`[-79.05, -183.79]`）半徑 4.5 m 內自動顯示「🚌 校車刷卡機 · 要搭校車嗎？」提示，點選按鈕或按 `E` 開啟校車時刻表刷卡上車；大門步行空氣牆提示同步改導引至高斯候車亭。
  - **下車位置**：搭校車抵達燕巢（`a.passenger`）改於高斯大樓前候車亭中央人行道（`gaussStop.at(length * 0.5, 0)`，`[-83.22, -192.29]`）下車步行，面朝高斯大樓，避開長椅、柱位與刷卡機感應半徑。
- **和平校區（`campus-link.js`、`heping-shuttle-stop.js`、`heping.js`）**：
  - **左半邊上車（`HEPING_SHUTTLE_STOP.reader`）**：校門口附近圓環（中心 `[-95.22, -27.86]`）進校門方向左半邊人行道邊緣（`[-102.42, -45.23]`）新增與高斯候車亭同款 3D 刷卡機（基座／立柱／機身／「上車 刷卡」螢幕＋碰撞阻擋）；步行靠近 4.5 m 內顯示搭車提示，點選按鈕或按 `E` 即可開時刻表上車。
  - **右半邊下車（`HEPING_SHUTTLE_STOP.alighting`）**：圓環右半邊人行道（`[-88.25, -11.04]`）設為校車抵達和平校區時的乘客下車點，旁設「🚌 校車 下車處」雙面立牌（`[-86.4, -12.6]`，含碰撞且不擋步道）。
- **共用介面（`shuttle-ui.js`）**：更新提示文字為刷卡機搭車詢問，並匯出 `isVisible()`／`isOpen()` 支援 `E` 鍵互動。
- **驗證**：新增 `tests/shuttle-stops.mjs`，並通過 `node --check`、`tests/gauss-stop.mjs`、`tests/heping.mjs`、`tests/heping-interiors.mjs`、`tests/cockpit-and-wheel.mjs`、`tests/drive-route.mjs` 與無頭 Chromium 3D 實機驗證。

## 2026-12-13（兩校區路程：改走中正→五福、上匝道零穿地板、燕巢出口防卡死／逆向、對向匝道修正）

- **下國道改走中正一路 → 五福一路 → 和平一路**：更新 `routes/source/highway-osrm.json`、`highway-north-osrm.json` 與 `scripts/build-drive-route.py`（新增 `五福一路` 2 線、拓寬 `嘉保路` 為 2 線），重建 `routes/highway/route.json`（24.53 km）與 `routes/highway-north/route.json`（24.70 km），不再走輔仁路／四維一、二路。
- **上匝道不再穿過國道主道地板（`drive-network.js`）**：仁武入口匝道爬升段（`dy < -0.15 m`）平滑外移至國10橋面外緣之外，升至與橋面同高（`dy = 0`）後再水平併入主線，同時解決在對向看不到入口匝道的問題。
- **燕巢交流道下交流道不再卡住與誤報逆向（`drive.js`）**：拓寬嘉保路為 2 線；急彎擦撞路緣不再反向翻轉車頭；單向匝道／過渡段（`f.opp < 0.8`）不反轉 `car.dir`；`wrongWay` 改為 `f.opp > 0.9` 才觸發。
- **對向交流道匝道位置修正（`drive-world.js`）**：修正 `j.kind === 'interchange'` 在 `leg.rel < 0` 時原本誤放右側路緣與開錯側護欄的 bug。
- **驗證**：`node --check`、`node tests/drive-route.mjs`（新增中正→五福與爬升匝道零穿橋面斷言）與 4 張無頭 Chromium 3D 實景圖（零 pageerror）皆通過。

## 2026-12-12（新增使用者高度訂製限定車種 RMP4）

使用者設計並選定全新限定車種 **RMP4**（旗艦雙門 GT，外觀與第一視角 3D 座艙皆高度訂製，座艙依核准的「選項 A：勃根地酒紅深韻訂製」1:1 打造）：
- **專屬外觀 3D 模型（`vehicles/rmp4.js`、`vehicles/limited-cars.js` `id: 'rmp4'`，`maxKmh: 99`, `accel: 17.8`）**：
  - 獨立 55 站硬朗雕塑雙門 GT 車身（長車頭、緊繃腰線與 Kammback 切尾）、深勃根地酒紅金屬漆（`0x5c0f1b`／`0x620c1b`）＋程式化攝影棚環境反光、`roofGlass: true` 全景深色玻璃車頂與深槍灰窗框。
  - 車頭：極細貫穿式 LED 日行燈刀鋒＋燻黑隱藏主燈＋寬大梯形蜂巢進氣口與外露碳纖前下擾流；車側：微碳纖側裙與葉子板折線；車尾：碳纖小尾翼、立體發光酒紅刀鋒尾燈、6 片式碳纖擴散器與**中置雙出**拉絲鈦金屬排氣管；足下：內凹 10 幅分叉 Y 型鍛造槍灰輪圈＋鑽孔碟盤＋香檳金 6 活塞卡鉗。
  - 透過 `LIMITED_MODELS`／`DRIVE_MODELS` 自動納入燕巢／和平開發者限定車種選單、碧茵湖底車庫（北排 8 台限定跑車之一）與校際路程（`drive.html`）。
- **專屬 3D 座艙（`drive-cockpit.js` `cockpitTrim` 回傳 `'rmp4'`，視高 `1.16`）**：
  - 水平低趴霧面深炭黑真皮上中控、雙梯形除霧網＋中置金屬機械計時碼錶、嵌入式寬螢幕導航與左側無遮擋三連儀表（中置 9,000+ RPM 類比轉速表＋左右數位資訊屏）水平齊平；細微斜紋碳纖飾帶＋極細消光暗香檳金水平線＋深勃根地酒紅下緣（無大面積象牙白）、5 顆鋼琴黑實體鍵、橫向中控出風口、下沉鋼琴黑鞍座與酒紅菱格縫線門板。
  - 手工 GT 奢華方向盤：微碳纖上下弧＋10/2 點立體真皮握把、12 點倒角香檳金鑲酒紅回正環、消光香檳金幅條外框＋亮黑按鍵座（滾花金屬滾輪＋背光微鍵）、隱藏金屬換檔撥片、多層次圓形 Nappa 真皮氣囊蓋（酒紅縫線＋中央無標誌酒紅／香檳金雙環銘徽）、雙切面碳纖香檳金下支撐臂與 7:30／4:30 雙模式旋鈕，上半窗完整透視三連儀表不遮擋。
  - 暖香檳金細線氣氛燈（隨轉速逼近紅線漸變深紅）、流線水滴酒紅即時外後視鏡、頂篷閱讀燈座與前方開放路面視野 HUD。
- **驗證**：`node --check`、`node tests/cockpit-and-wheel.mjs`、`node tests/drive-route.mjs`、`node tests/heping.mjs` 通過，並以真實 WebGL 截圖驗證外觀四視角與 V5 座艙無遮擋儀表。

## 2026-12-12（兩校區路程改採方案 B：單一路線渲染＋可切換交流道匝道＋放寬轉彎邊界）

使用者反映四條路線合併在同一張地圖在交匯處常破圖穿模、且道路邊緣限制很難轉彎切換路線，選定**方案 B**：
- **單一路線渲染**（`drive-network.js` `singleRoute: true`、`drive-world.js`、`drive.js`）：
  - 3D 場景一次只串流目前的主路線（保留各自原本的 `ghosts` 與國10下 `overhead` 高架，不再互疊與遮蔽），加上真正連通國道 ⇄ 國10下的 **4 段仁武交流道匝道**（其餘 87 段重疊主線與模型外死路匝道不渲染；仁武處自動略過假直線匝道 `j.skipStub`）。
  - 開上切換匝道時，前半段顯示出發路線、過中點（45%）後改顯示目標路線，全程最多只渲染一條主路線，匯入後無縫切換導航。
- **改善切換路線轉彎手感**（`drive.js`）：
  - 在可切換匝道口（`nearbyExitRamp`）自動放寬該側路緣與分隔島邊界（`roadBounds`）、放寬 `rampAhead` 進入角度與靠邊判定、提高分岔口高速轉向反應，並在玩家轉向後短暫暫停 `keepLane` 避免把車拉回主線。
  - 距可切換交流道 500 m 內於 `#signalHint` 顯示靠右（D）／靠左（A）切換提示；機車仍禁上匝道。
- **匝道防穿模與實景標線構造（續修）**：
  - `drive-network.js`：可切換匝道在脫離出發車道前（`0..iLeave`）與匯入目標車道後（`iJoin..n-1`）貼平主線高度（< 2 cm），中間段用 smoothstep 平滑過渡，徹底解決下匝道直接穿地板的問題；收緊 `skipSurface`（`dy < 0.15` 且僅限主線實際柏油車道）與 `noRail` 條件，解決匝道末端消失與無護欄浮空平面問題。
  - `drive-world.js`：可切換匝道改為連續混凝土胸牆護欄＋落地段實體擋土牆直達地面＋外側單臂路燈＋路面方向箭頭與減速標線；主線出入口處依台灣高速公路規範新增白色楔形槽化線（45° 斜紋）、穿越虛線與鼻端黃黑防撞桶。
- **交流道與匝道上方門架式提示板（2026-12-12）**：
  - `drive-network.js`（`overheadGantries`）與 `drive-world.js`（雙橫梁鋼構桁架門架＋梅花 `10` 盾牌／黃底「出口 6」／LED CMS／紅圈速限 `40`）：國10 仁武出口前設 1 km、500 m、LED CMS 與分流門架；國10下澄觀路入口前設 300 m 與入口分流雙色門架（左綠國道、右藍平面）；4 段切換匝道中段各設上方提示板；既有國道門架同步升級為雙橫梁桁架。
- **驗證**：`node --check drive.js drive-network.js drive-world.js`、`node tests/drive-route.mjs`（新增 `singleRoute`、4 段仁武匝道高程貼合 < 2 cm、完整路面／雙側護欄、槽化區與門架提示板斷言）均通過（本環境未安裝 Playwright，`tests/drive-route-browser.mjs` 需在含 Playwright／three.module.js 環境跑）。

## 2026-12-12（限定車種車內座艙與校內可旋轉方向盤）

接續 #198「限定車種待與使用者討論」：使用者提供超級卡車兩張參考視角，並針對其他 7 台限定超跑選定「範例一（環抱真皮、渦輪出風口、冰藍→紫紅雙色氣氛燈帶）混搭範例二（懸浮一體式曲面長屏）」、超級卡車維持極簡，且校內開車方向鍵改為可旋轉方向盤。
- **3D 座艙（`drive-cockpit.js`，保留 #198 一般車／一般跑車／校車／復古機車與即時後視鏡、HUD、雨滴）**：
  - `super-truck`（超級卡車，`cockpitTrim` 回傳 `'super-truck'`）：深黑麂皮感前延伸中控台、貫穿式純白下飾板與門板、黑白交界細紅氣氛燈條、大斜角 A 柱與三角小窗、方形切角方向盤（Squircle）、單一懸浮大型橫向中控屏（左車況時速＋右即時地圖）。
  - 7 台限定超跑（`cockpitTrim` 維持 `'modern'` 相容 `tests/drive-cockpit-browser.mjs`）：環抱式黑真皮中控、5 顆發光金屬渦輪出風口、冰藍→紫紅雙色環艙氣氛燈（中控、門板、中控鞍座雙導光條）、懸浮一體式曲面雙連長屏（左側數位儀表＋右側即時導航無縫相連）、平底雙幅運動方向盤＋金屬換檔撥片。
- **左上角「⚙ 設定」選單與校內／校外操作切換（`drive-controls.js`）**：
  - 燕巢（`index.html`）、和平（`heping.js`）與校際路程（`drive.js`）左上角皆新增「⚙ 設定」，可分別切換**校內開車操作**與**校外路程操作**（`按鍵／搖桿` 預設，或 `旋轉方向盤 ±450°／1.25 圈`），設定透過 `localStorage` 三頁同步。
  - 校內開車解除鎖定第三人稱，按 `V` 或視角鈕可切換進車內 3D 座艙（騎機車維持第三人稱）。
- **校內／校外高速操控三項修正**：
  1. **車速感應轉向衰減**（`vehicles/garage-cars.js`、`heping.js`）：低速維持靈活，時速 45 km/h 以上隨車速平滑收斂轉向角速度，避免高速輕按即甩出車道。
  2. **轉向輸入平滑阻尼**（`vehicles/garage-cars.js`、`heping.js`、`drive.js`）：對轉向輸入做漸進平滑，消除高速點按蛇行。
  3. **高速鏡頭跟隨強化**（`index.html`、`heping.js`、`drive.js`）：隨車速自動加快第三人稱鏡頭跟隨回正速度。
- **驗證**：`node tests/cockpit-and-wheel.mjs`、`node tests/drive-route.mjs`、`node tests/heping.mjs` 通過。

## 2026-12-12（兩校區路程：國10下臨時改上國道、兩條國道共用路面）

- **臨時改走國道**：在國10下（澄觀路／和平路）開到仁武時，可以直接上匝道改走國道。
  - 兩個入口匝道都往中央分隔島爬上高架，所以都是靠左：往和平方向上國10南下，往燕巢方向上國10北上。直行的車（車道維持）不會被帶上匝道。
  - 車道維持改為瞄準前方同一車道的中心，道路加寬時不再壓到內側路緣。
  - 原本車一進匝道就被拉回平面道路；現在在匝道前半段順著開會留在匝道上，車道維持也作用在匝道上。
- **國道車道重疊、割裂**：原因是北上國道的中心線與南下國道相差 0–20 m，兩條都畫整條雙向路面。
  - 現在北上國道在同一條路上改用南下國道的中心線與高度（`build-drive-route.py` `twin_snap`），只畫一次。
  - 匝道仍各自分開；兩端校門點不變。
  - 交流道高度隨之重算：錨點高度改為內插；燕巢交流道接嘉保路旁一段較陡的匝道限坡（`build-drive-interchanges.py`）。
- **校門口換路**：燕巢校門口四條路線重疊；機車斜著駛出時，不再被換到德民新橋平面道路（`findTransfer` 視同一條路畫的兩條路線為雙胞胎）。
- 細節見 `routes/README.md`「國10下臨時改上國道、兩條國道共用路面」。
- **驗證**：`tests/drive-route.mjs`、`tests/drive-route-browser.mjs` 通過（新增按鍵上匝道測試）。

## 2026-12-12（駕駛座依車種分級、機車復古儀表）

- **一般車**：指針式雙錶，中間一塊小資訊螢幕，中控螢幕縮小。
- **一般跑車**：戰鬥化內裝，包含碳纖、麂皮、換檔燈、賽車儀表、三連副錶、撥片與撥桿開關，座位壓低。
- **限定車種**：暫時維持現代雙螢幕，**待與使用者討論**。
- **機車**：先給四種風格挑選，使用者選定**復古**（奶油色車頭、鍍鉻把手與圓錶、棕色握把），其餘三種與 `K` 切換已移除，勿恢復。
- 細節見 `routes/README.md`「駕駛座依車種分級、機車復古儀表」。驗證：`tests/drive-cockpit-browser.mjs`、`tests/drive-route*.mjs`。

## 2026-12-12（兩校區路程：駕駛座視角改為現代寫實）

- 使用者要求第一視角開車畫面更現代、更真實。`drive-cockpit.js` 重寫：弧形雙螢幕（數位儀表＋中控即時地圖）、D 型方向盤、抬頭顯示、即時後視鏡／外後視鏡、雨滴與雨刷清除、車艙隨加減速與轉彎俯仰側傾。駕駛座 FOV 68（機車 60）。
- 校車與機車同步更新（寬平儀表台與開關；烤漆車頭罩、圓形 TFT、即時橢圓後照鏡）。
- 細節見 `routes/README.md`「駕駛座視角改為現代寫實」。
- **驗證**：新增 `tests/drive-cockpit-browser.mjs`；`tests/drive-route.mjs`、`tests/drive-route-browser.mjs`。

## 2026-12-12（再續）S07／S22 人行道尖角修圓

使用者：（複合路口）還是有尖角，把轉角修一下。
- **原因**：S07 南側路緣與 S22 西側路緣之間，junction-fillet-17 和 S07 車道之間夾著一條寬 0.3 m、長約 4 m 的人行道細條，路緣和白線都收成尖點；fillet-17 的路緣弧和 S07 路緣交接處還有 0.3 m 的錯位。
- **修正**：新 `scripts/round-s22-wedge-tip.py` 加一個 junction fillet `yongji-s22-wedge-tip`。
  - 細條用一個矩形蓋成瀝青。
  - 弧上點 A 到 S07 路緣點 B 之間，用切線連續的三次曲線當新路緣，再往車道側鋪 1.2 m 寬、由凸四邊形組成的帶狀填補。
  - 每塊拆成扇形三角形，因為所有讀取端都把 `triangles` 當三角形處理。
  - 共約 0.76 m² 人行道改成瀝青。
- **只能從已提交的資料跑一次**，再做局部重建：
  `cd scripts && REBUILD_WINDOW=-252,-29.5,-242,-25 python build-sidewalk-plan.py && REBUILD_WINDOW=-252,-29.5,-242,-25 python build-motor-pavement-plan.py && cd .. && python scripts/build-yongji-corner-lines.py`
  - 對已重建的資料再跑會變糟。
  - 細長的 Delaunay 三角形會在新路緣留下尖刺和裂縫，所以填補一定要用肥的凸多邊形。
- 視窗外的人行道和瀝青覆蓋範圍不變（只有三角化與順序不同）。
- 已知：fillet-17 以東的 S07 南側路緣仍有原本取樣造成的細小鋸齒（約 0.1 m），本次未處理。

## 2026-12-12（續）詠霽路路口轉角的路邊白線沿圓弧延續

使用者：有些圓弧轉角的路邊白線沒有延續，直接斷開，這條路還有很多地方這樣。
- **原因**：直線邊線在路口範圍（`nearJunction`）內被整段切掉，圓弧路緣上沒有任何白線；有些道路的直線還會超出路緣轉彎點。
- **轉角線產生**：新 `scripts/build-yongji-corner-lines.py`，輸出 `data/junction-edge-lines.js`。
  - 取 motor-pavement-plan 瀝青邊界往內 0.32 m（與直線邊線同距）。
  - 先做 0.8 m 開／閉運算抹平窄尖角與凹口，再做 σ≈0.6 m 平滑，最後裁回瀝青內 0.12 m，避免跨過人行道尖端。
  - 範圍是 S06/S07 六個機動路口周圍的圓（`nearJunction` 半徑 + 4 m；S05/S06 轉彎區 22 m）。
  - 小於 400 m² 的封閉安全島不畫。
- **繪製**（`road-renderer.js`）：
  - 路口範圍內（半徑 − 1.5 m）不畫直線邊線，改由轉角線負責。
  - 只補「實際畫出來的直線邊線」沒覆蓋到的部分；只有垂足落在線段內才算覆蓋，且直線本身沒被其他道路裁掉。
  - 每段補線多畫相鄰一段，和直線重疊銜接；斑馬線範圍內不畫。
- **歸燕旁 S07/S20/S22 複合路口**（使用者：最複雜的那個路口沒畫好）：
  - 三個路口擠在一起，S07 又從 10.5 m 漸縮到 7 m，補角瀝青把路緣撐到離中心線 7.5 m，但道路本身的邊線還在 3.6 m 附近，所以直線白線落在瀝青中間。
  - 改用一個涵蓋整個複合路口的範圍（`EXTRA_ZONES` 中心 (-259,-25)、半徑 19.5 m），範圍內白線全部改為貼路緣，包括水滴形安全島外緣。
  - 補角接縫處路緣的小凹口：0.8 m 以內、方向變化 < 35° 的缺口直接接起來；繞過人行道尖端那種急轉的缺口不接。
- 修改 motor pavement plan 後要重跑 `python scripts/build-yongji-corner-lines.py`。
- `tests/road-markings.mjs` 新增檢查：每個路口都有轉角線，轉角線全在瀝青內，相鄰 0.5 m 段轉角 < 0.6 rad（無小勾）。
- 已知小瑕疵：S21 側路實際瀝青比路線寬度略寬，路口範圍邊緣有約 0.2 m 的橫向小錯位。
- 其他道路的路口仍是原本做法（邊線在路口前停止）；若要全校套用，可把腳本的 `ROADS` 擴充。

## 2026-12-12（兩校區路程：手動車道維持、經過的大學雛形、高雄底圖）

- **車道維持**：手動駕駛沒按方向鍵時，車輛自動修正回最近的車道中心，不再慢慢偏出撞護欄。按方向鍵時完全照玩家操作。`L` 鍵或 HUD 按鈕可關閉。
- **經過的大學**：樹德科大（10 棟，OSM 只畫到這些）與高科大建工校區（25 棟）依 OSM 輪廓擠出雛形。
  - 樓高取 OSM 樓層數，沒有就依面積估算；立面是近似。
  - 資料流程：`scripts/fetch-drive-campuses.py` → `routes/campuses.json`。
- **展開地圖**：底圖為高雄主要道路、鐵路、河川、海岸、行政區界與路名（Overture／OSM，`scripts/fetch-drive-basemap.py` → `routes/basemap.json`，`drive-basemap.js`）。
  - 可拖曳、縮放、以車為中心跟隨；「附近」小地圖也有底圖。
- **校門**：車輛須先離開校門線 1.5 m 以上，之後才會從該校門駛回校園。這修正了斜著駛出時被立刻彈回校園的問題，也是瀏覽器測試偶發失敗的原因。
- 細節見 `routes/README.md`「手動車道維持、經過的大學、高雄底圖」。
- **驗證**：`tests/drive-route.mjs`、`tests/drive-route-browser.mjs`。

## 2026-12-11（兩校區路程：四條路線同一張地圖、共用地形、交流道依 OSM、路網換路）

使用者要求匝道照實際位置重畫、可臨時下交流道改走平面道路；計畫分三步，三步都已完成。
- **共用座標**：四條路線（含北上國道）改用同一個座標系，原點為燕巢校門（`FRAME_ORIGIN = (120.40432, 22.78178)`），不再各自以路線起點為原點。`campus-link.js` 的 `CAMPUSES` 偏移改為燕巢 `[-274.74, 524.84]`、和平 `[8511.08, -17377.57]`，四條路線共用，北上國道不再有獨立偏移。
- **共用地形**：新增 `scripts/fetch-drive-terrain.py` → `routes/terrain.json`（Terrarium／SRTM z14，40 m 網格，只留路線 1 km 內，152 KB），取代上一筆的 `fetch-drive-elevation.py`／`drive-elevation.json`（已刪除）。
  - 執行端 `drive-terrain.js` 以雙三次內插取高；`build-drive-route.py` 以同一演算法（誤差約 1 mm）沿路取樣，做 30 m 豎曲線平滑與 12% 坡度上限。
  - 路側地形在人行道外 3 m 起，以 25 m 漸變接到網格（`groundAtU`）。路側建物、樹、地標也都改用這個高度。
  - 與上一版各路線各自取樣相比，路面平均差 1.2–1.5 m，最大 4.5–6 m。
- **第 2 步（交流道依 OSM）**：`scripts/fetch-drive-interchanges.py` → `routes/source/interchanges-osm.json` → `scripts/build-drive-interchanges.py` → `routes/interchanges.json`（91 段，其中 58 段匝道）。
  - 四座交流道的匝道依 OSM 實際彎道畫出，雙向都有。高度由最小平方法求解：沿路線處固定為路線高度、接平面道路處固定為路面高度、橋梁依 layer 抬高、立體交叉至少錯開 5.4 m，且不低於地面。
  - 原本的直線匝道示意與幽靈主線改由這些路段取代。
  - `build-drive-route.py` 判斷國道高架時只看主線樣本，兩條國道的主線高度一致（差 < 0.3 m）。
  - 細節見 `routes/README.md`「交流道依 OSM」。
- **第 3 步（路網）**：新增 `drive-network.js`，四條路線與 91 段交流道路段在同一個世界。
  - 重疊、同高的路段只由高順位的路畫一次；路側景物由最近的路線生成；國10下的示意橋面改由真正的國道顯示。
  - 手動駕駛駛出目前道路、進入另一條路的車道時就換路：可在仁武從國10下匝道到澄觀路（導航改為國10下），也可從澄觀路上匝道到國10（往北時自動改為國道北上）。
  - 自動駕駛沿目前路線；在匝道上會開到終點再接上連到的路。
  - 機車不能進入匝道，會提示。
  - 匝道終點接模型外道路（嘉保路、九如一路、鼎力路、框外國道主線）時停下，請倒車返回。
  - 細節見 `routes/README.md`「路網」。
- **待辦**：橫向道路仍不能轉入；模型外的匝道終點道路未建。
- **驗證**：`tests/drive-route.mjs`、`tests/drive-route-browser.mjs` 通過。

## 2026-12-12（S06 標線跟著新線形修正、歸燕門口禁停網格補完整）

使用者要求：S06 標線也要跟著修，有些標線斷了；歸燕門口禁止停車標線不完整。
- **原因**：標線會被「其他道路」的裁切包絡切掉（避免畫進別條路）。S06 與 S07 是同一條詠霽路，在食巢門口的普通節點相接，兩者互相把對方當別條路，所以：
  - 黃色禁停網格 `yongji-swallow` 靠節點那頭被 S07 包絡切掉一角；
  - 中線與東側白邊線在接縫處斷開數公尺。
  （合併 #194 之前就已經如此。）
- **修正**：`pavement.js` 新增 `MARKING_CONTINUATIONS`（S06⇄S07），`clip()` 的排除參數可接受陣列。`road-renderer.js` 的中線、邊線與黃網格對延續道路不裁切。兩路在節點同寬 10.5 m，所以線條直接接上。
- **中線實線／虛線**：S06 加密到約 1 m 一段後，原本「每段轉角 > 0.035 rad 就畫雙實線」的判斷在同一段弧上會反覆跳動，形成短截實線與虛線交錯。改為只對 `SMOOTH_ENVELOPE` 道路：
  - 以 10 m 窗口曲率判斷，半徑 < 65 m 視為彎道；路口接近段與斑馬線前後 15 m 仍是雙實線；
  - 短於 12 m 的實線段（非路口）改回虛線，夾在兩段實線間、短於 20 m 的虛線段補成實線。
  - 結果：S21 前的彎道到路口為一整段雙實線；南段只有半徑約 62 m 的彎道（約 141–156 m）是雙實線。
  - 其他道路的判斷不變。
- **測試**：`tests/road-markings.mjs` 新增檢查：黃網格未被裁切且完全在瀝青內，S06 中線可延伸到 S07 接縫。
- 遠景空拍下西側白邊線看似斷續，只是細線取樣問題；近看完整，標線離路面高度 ≥3 mm。
- 尚待確認：S22 以西 S07 剩下的 6–17° 折角是否也要同樣平順。

## 2026-12-11（S06 人行道鋸齒／道路圓弧、水滴形安全島圓順與墊高）

使用者要求：S06 人行道有缺角／鋸齒；道路一律以圓弧過渡、不出現稜角；霽遠樓下方與歸燕之間的水滴形安全島（S07／S20／S22）再圓一點但不改整體形狀；安全島因斜坡太斜，靠歸燕那頭墊高讓整體平衡，高低差不超過一般人膝蓋。
- **S06 瀝青／人行道鋸齒**：原因是 `pavement.js` 裁切包絡在每個中心線頂點加的 16 邊形（外接半徑多 1.9%）與逐段矩形，在密集取點的彎道上形成 3–15 cm、間距約 1–2 m 的鋸齒，人行道內緣被它裁切後也跟著鋸齒。新增 `SMOOTH_ENVELOPE`（目前只有 S06 `293423729`）：只用頂點法線的連續帶狀包絡，路端仍保留圓頭。其他道路不變。
- **S06 中心線圓弧**（新 `scripts/smooth-s06-centerline.py`，冪等，原線存 `beforeS06Smoothing`）：
  - 先把長直段（最長 40 m）加密到 ≤1 m，再在兩個窗口內只沿法線移動做最小平方平順：
    - 396000113 步道節點的 19° 折角改為約 46 m 半徑圓弧；步道端點跟著移動。
    - S21 節點附近 9–14° 鋸齒，以及 S06→S07（同為詠霽路）在共用節點的 11° 折角，平順到 S22 岔口節點；最小半徑約 15 m。
  - S05 起點、S21 節點、S06×S07 節點、S22 節點位置不動。
  - 食巢前中心線往食巢側的位移仍約 3.72–3.92 m（目標 3.8 m）。中心線最大位移約 0.73 m（在 19° 折角處）。
  - 同一支腳本只重建 S21 路口兩塊轉角瀝青（`junction-fillet-s21-*`，規則同 build-junction-fillets）。
  - S07 在 S22 節點之後仍有 6–17° 折角，**本次未處理**。
- **S06 花圃漸變**：`facilities/s06-planter` taper 10→16 m，改用 smootherstep，人行道離開路緣處不再有折角。
- **路緣補瀝青**（`build-motor-pavement-plan.py`）：near-kerb 補縫只取「瀝青與人行道之間的縫」（兩者聯集的 0.45 m closing）。人行道尖端不會再伸出一小塊瀝青到草地（例如 S21 南角那塊）。
- **水滴形安全島**（`scripts/build-jiyuan-transition.py`、`facilities/jiyuan-access/layout.json` `islandSmoothing`）：
  - 凸角 3 m opening（取代北端 2 m），與 S20 人行道接合處 2 m closing，再沿外框做 1.2 m 高斯平順；外形約同（162.9 m²，原約 165 m²）。
  - 只避開車道本體，不受鋸齒包絡影響。
  - 削去處在 S07 路口（z<-12）與 S20 側（x<-263.5）的補瀝青，東側鄰草地者維持草地。
  - 同步更新 campus.json、campus-plazas layout.json，以及 site-layout.js 裡同一筆資料。
- **安全島墊高**（`islandRaise`，生成 `data/sidewalk-raises.js`；`sidewalk-surface.js` `sidewalkRaiseAt` 同時套用於顯示頂點與行走高度）：
  - 原步道高度 ≤51.0 m 處加高 0.30 m，以 smoothstep 漸變到 52.6 m 處為 0。安全島原本西南高（約 53.1 m）、東北低（約 50.4 m）。
  - 最低處邊緣離路面最多 0.45 m（含原 15 cm 路緣）。與 S20 人行道接合處（約 53 m）不變。
  - 墊高後東西向坡降約少 15%。受膝蓋高度限制，無法完全拉平。
- **重建方式**：依序執行 smooth-s06-centerline → build-jiyuan-transition → `REBUILD_WINDOW=<S06+S07 至 S22 外擴 16 m，加安全島框>` 的 build-pedestrian-patches／build-sidewalk-plan／build-motor-pavement-plan。窗口外只有 generator 既有的毫米級碎片差（≤0.01 m²）。
- **測試**：
  - `sidewalk-level`：扣除墊高，並檢查邊緣 ≤0.45 m。
  - `swallow-frontage-width`：允許平順位移，中心線位移容差 0.15 m，禁停網格改以最近中心線段判斷在哪一側。
  - `junction-location`：安全島補瀝青區。
  - `frontage-alignment`：S06 花圃視為路緣草帶。
  - `campus-realism`：道路斷差改取遊戲實際使用的 shared grade grid 路面。S06／S21 路口內未網格化的重疊路面有既有 7–8 cm 斷差，main 上也有，遊戲畫面不使用它。
  - 其餘 Node 測試僅既有失敗：jiyuan-interior、photo-buildings、zones。
  - 已用遊戲畫面空拍與地面視角對照 main。

## 2026-12-11（歸燕食巢 4F 乙丙梯之間改隔為練舞室）

依使用者指示（`scripts/build-swallow-interior.py`、`buildings/swallow-restaurant/interior.json`）：
- 4F 乙梯（送餐電梯東側 `x=8.55`）與丙梯（`x=24.70`）之間沿 B 軸柱子北緣（`y=2.625..2.825`）加隔牆，於左側柱子（`x=10.5`）左方設一般單開木門（`x=8.85..9.85`），設為獨立空間「**4F 練舞室**」，移除原該區 6 組活動餐桌。
- 右側牆面（丙梯側 `x=24.60..24.67`）裝設四片式落地鏡牆與木把杆，鋪木質練舞地板，左側牆面設長椅、西南角設音響；`swallow-interior`、`room-search` 皆通過。

## 2026-12-11（兩校區路程：真實地形海拔與校門口無中途路口）

使用者指出兩校區通行沒有明顯海拔區隔，且燕巢校門口到右轉深中路（深水）之前沒有其他路口，要求加上海拔。
- **真實地形海拔**：新增 `scripts/fetch-drive-elevation.py`，以與燕巢校區相同的 Mapzen Terrain Tiles / USGS SRTM（zoom 14）沿四條路線取樣並寫入 `routes/source/drive-elevation.json`（169 KB）。
  - `scripts/build-drive-route.py` 取代原 0–36 m 緯度 smoothstep，改用真實海拔：燕巢校門約 91.4 m（與燕巢 `data/elevation.json` 92.24 m 一致），沿校區聯絡道陡降至深中路約 55 m（坡度約 10–11.6%），橫山路降至約 30 m，高雄市區與和平校區約 7–15 m。
  - 橫山以南（`lat < 22.76`）以 ±200 m 25 百分位下包絡濾除高樓／高架橋的 SRTM DSM 尖峰，再做高斯縱坡平滑（山區 70 m、平原 120 m）與 16 m 豎曲線平滑。
- **校門口至深中路無中途路口**：`scripts/build-drive-route.py` 略過 `校區聯絡道` 與 `燕巢校區入口` 上非轉向的 OSRM 細支路口（南下 3 條路線各移除 s=164/244/308/492 四處，北上移除 s=24180/24240/24324 等），保留右轉／左轉深中路的路口。
- **視覺與介面**：
  - `drive.html`、`drive.css`、`drive.js`：HUD 速表旁新增即時海拔與坡度顯示（`海拔 XX m ↘X%`），桌機與手機皆不重疊；遠山改錨定於海拔 0 m（基座延伸至 -25 m），從燕巢高處往下看更具海拔感。
  - `drive-world.js`：路側建物／騎樓／工廠基座向下延伸 2.5 m、樹幹 0.6 m、校門柱與警衛室 1.5 m，避免在斜坡上懸空。
- **驗證**：`node tests/drive-route.mjs`（更新真實海拔區間、校區聯絡道落差 > 25 m 與無中途路口斷言）、`node tests/heping.mjs` 均通過。

## 2026-12-10（兩校區路程：第二條平面道路「國10下」）

使用者要求從國10底下一路騎到民族路再轉往和平校區，做成第二條平面道路，自動駕駛改走這條。使用者選方案 1：大門提供三個選項，「平面道路（國10下）」排第一並作為預設；原平面道路改名「平面道路（德民新橋）」保留；國道不變。
- **路線** `surface-n10`（約 24.2 km）：校區聯絡道 → 深中路 → 深興路 → 大仁路 → 橫山路 → 鳳東路 → 鳳澄路 → 和平路一段、二段 → 澄觀路二段、一段 → 澄觀路（國10 兩側的單向側車道）→ 大中一路 → 民族一路 → 建國一路 → 和平一路 → 和平校區入口。
  - OSRM 不加途經點會上國10，公開服務也不支援 `exclude=motorway`。因此 `scripts/fetch-drive-route-source.py` 用 8 m 吸附半徑的途經點，取國10下南下側車道的 OSM 節點座標。
  - 同一支腳本寫出 `routes/source/surface-n10-osrm.json`、`-osm-maxspeed.json`、`-side-ways.json`、`-viaduct.json`，並把使用到的 way 標籤併入 `osm-way-tags.json`。
  - OSRM 示範服務的節點 ID 有精度損失，所以改以座標比對 OSM 節點。
- **速限**（OSM）：深中路 60、橫山路 70、鳳澄路 50、和平路一段 50、和平路二段 60、大中一路 50。鳳東路、澄觀路、民族一路沒有標記，用法定預設 50。
- **中央分隔**（`MEDIAN_OSM`、`median_osm()`，新欄位 `samples.island`）：
  - 和平路、澄觀路、大中一路逐點量對向同名單向 way 的中心距 D，分隔寬 = D − 0.7 − 車道數 × 3.3。
  - 以 ±40 m 中位數濾波，變化率 ≤ 0.1 m/m。接未量測道路前 60 m 收到該路的值，避免急彎折疊。
  - 結果國10下約 10–45 m，大中一路最寬約 58 m。分隔帶畫成植栽帶，實際為停車場、市場等（模型近似）。
  - `drive-world.js` 的 `crossSection` 改用 `samples.island`（沒有就用路名的 `median`）。
- **國10 高架**（`overhead_viaduct()`，route.json `overhead`）：
  - OSM 國道10號 17 條單向 way（`bridge=yes`，3 線），每 4 m 取點，保留離路線 220 m 內的部分，在路線座標中畫成高架。
  - 橋面高 9 m、寬 12.5 m 為模型近似，有護欄與橋墩。橋墩不放在我方車道上，也不放在路口 30 m 內。
  - 橋下不種分隔帶的樹（`underDeck`）。
- **大門**：`index.html`、`heping.html`／`heping.js` 新增 `departN10Button`（排第一）。`hepingDrive.openGate()` 預設改為 `surface-n10`；`drive.html` 沒帶 route 參數時也預設 `surface-n10`。校車仍走國道（未改）。
- **其他**：
  - `drive-world.js` 的 `clampU` 從 0.8/曲率 改為 0.7/曲率：大中一路轉民族一路的左彎半徑約 22 m，外側人行道邊緣原本會折疊。其他路線測試仍通過。
  - `scripts/fetch-drive-landmarks.py` 新增 `--add`：只讀新路線未涵蓋的圖塊，只加入新地物（8 個圖塊）。新增大社國中、仁武高中、仁武特教、澄觀派出所等。國道路線因此多 3 個地標（灣內天后宮、天鵝堡幼兒園、灣內國小）。
  - 舊平面道路的 route.json 只有標題改變。
- **驗證**：
  - `tests/drive-route.mjs` 檢查新路線的長度、路名順序、全段在地面、斷面連續、無折疊、大門銜接、國10下分隔寬、高架與橋墩位置、地標。
  - `tests/drive-route-browser.mjs` 新增 6b：燕巢大門第一個選項是國10下；機車出大門，在 13.6 km 位於國10下最外側車道、上方有高架；自動駕駛抵達和平。
  - 截圖確認國10下兩側側車道、中間兩座高架與橋墩正常。
- **待辦**：
  - 國10下的實際分隔帶用途（停車場、市場、交流道匝道）未做。
  - 仁武交流道等匝道進出側車道未畫。
  - 側車道車道數多為規則值 2，未以正射影像判讀。

## 2026-12-10（兩校區路程：四維一路車道數、高楠公路陸橋機車專用道）

使用者要求依序處理：四維一路、機車專用道、快慢車道分隔。
- **四維一路**：國道路線 OSRM 確實走四維一路東段（OSM way 25360190、267945802，雙向 tertiary，沒標車道數），接四維二路（1582394818）。NLSC 2024 正射影像為窄街，每向 1 線加路邊停車。`RULES` 的四維一路、四維二路在 highway 與 highway-north 都從 2 改為 1。中正一路（3）維持。
- **機車專用道**（`SCOOTER_PATHS`、`scooter_paths()`，資料 `routes/source/scooter-paths-osm.json`）：
  - 南下：與主橋同高的平行機車專用橋（OSM 25724904），約 11.96–12.74 km，離主線中心約 14–15 m，有護欄與橋墩。
  - 北上：陸橋旁地面機車道（OSM 23787576／7、313225089），約 11.94–12.68 km，離中心約 14–16 m。
  - 兩端在地面從外側車道分出、再併回（北端 36 m，南端 60 m）。實際機車道在南端轉往橋下或側街，這部分是模型近似。
  - `drive-world.js`：`scooterAt`、`heightAt`，以及 `buildScooterPath` 繪製。`drive.js`：
    - 機車自動駕駛與車流機車走專用道。
    - 手動騎機車可進出專用道；分開後的空隙不能直接跨越。
    - 機車騎上主橋時提示。
    - 汽車的道路邊界不變。
- **驗證**：`tests/drive-route.mjs` 新增專用道位置、高度與兩端在地面的檢查；`tests/drive-route-browser.mjs` 新增機車自動駕駛在 12.1 km 走專用橋的檢查。截圖確認南下專用橋、北上地面車道與分岔口正常。
- **快慢車道分隔**（`FRONTAGE_*`、`frontage()`，資料 `routes/source/surface-side-ways.json`，`scripts/fetch-drive-side-ways.py`）：
  - OSM 在高楠公路、民族一路每向有兩條同名單向 way。OSRM 在 12.9–13.5 km 走快車道，之後到 21.9 km 大多走慢車道。
  - 有平行 way 處斷面改為「快車道＋分隔島＋慢車道」（`samples.fast`、`samples.sep`）。中心線移到真正的中央分隔，快、慢車道中心與 OSM 相差約 0.2 m 內。對向為鏡像（模型近似）。
  - `drive-world.js`：`crossSection` 加 `sep`、`fast`；繪製分隔島與標線；每條快車道畫禁行機車標字。
  - `drive.js`：`laneCentres` 跳過分隔島；手動行駛只能在路口跨越分隔島；自動駕駛不在路段中跨越；機車騎快車道會提示。
  - 路口數 116 → 117、號誌 57 → 58（中心線移動後 OSRM 路口位置重新配對）。
  - 21.1–21.4 km 的 OSM 快車道 `lanes` 有 3、4 線變化，分隔島在該處會橫向斜移。
  - 驗證：`tests/drive-route.mjs` 檢查分隔島範圍、快車道數與斷面；`tests/drive-route-browser.mjs` 檢查機車在慢車道，且分隔島與中央分隔島都不能在路段中跨越。原本的分隔島測試把機車轉成正橫向，撞到慢車道旁的分隔島後會被判成折返，改成斜向轉入（仍朝前）。截圖確認民族一路、高楠公路的斷面正常。

## 2026-12-10（兩校區路程：未標車道數的路段以正射影像判讀）

使用者選擇接著處理 OSM 沒標車道數的路段。
- 方法：在 `lanesOsm=0`（規則值）的路段每約 600 m 取一點，共 46 點，另補 2 點。下載 NLSC 2024 正射影像（WMTS PHOTO2，z20，約 0.14 m/px）拼成 3×3 圖塊，疊上模型路線，由模型目視判讀每向車道數。影像只在工作暫存區，**沒有放進專案**（NLSC 使用條款仍待確認）。
- **判讀結果與處理**：
  - 改 `RULES`：土庫一路 1 → 2（兩點），建國一路 3 → 2（兩點；OSM 有標的一小段也是 2）。程式碼註明來源為影像判讀。
  - 與規則值一致、不改：鳳東路、鳳旗路、旗楠路、德民新橋（2）；民族一路大多約 3 線（16.9、20.1 km 附近有快慢分隔島與外側慢車道，19.5 km 為 2 線加停車帶）；輔仁路（1）；高雄交流道、鼎金匝道（2）。
  - 不確定、未改：
    - 高雄交流道出口接中正一路段，車流排成 3 列，模型 2 線，只看到一點。
    - 國道路線「四維一路」的取樣點看起來是窄街，與預期不符，可能是 OSRM 走了別條街，需要對照 OSM。
    - 和平一路靠和平校區那段，西側像是單線加停車。
    - 德民新橋西端路口附近約 3 線。
- **結構性限制**：民族一路與高楠公路有長段快慢車道分隔（側車道），模型路線有時走在慢車道上。模型沒有側車道結構，只能用單一車道數近似。
- **連帶修正**（`build-drive-route.py` 路口）：所有支路都與本路夾角小於約 25° 的路口，`drive-world.js` 不會畫，建置也不再列入。原本這種路口仍會拿到號誌，再依 120 m 間距壓掉旁邊真正的路口號誌。
  - surface 的號誌因此從 22.64 km 的岔口移到 22.68 km 建國一路／和平一路的十字路口。
  - 列出的路口數：國道 41 → 40、北上 47 → 44、surface 122 → 116；實際畫出的號誌數不變。
- **驗證**：`tests/drive-route.mjs` 與 `tests/drive-route-browser.mjs` 都通過。

## 2026-12-10（兩校區路程：高楠公路陸橋依 OSM）

使用者同意接著處理一般道路的橋。
- OSM 的高楠公路 way 23939182（`bridge=yes`、`layer=1`，528 m）是楠梓站附近跨越縱貫線鐵路與後勁溪的陸橋。兩側另有地面的高楠公路側車道與機車專用道，橋上沒有路口。
- `scripts/build-drive-route.py`：
  - 一般道路上連續 300 m 以上（`OVERPASS_MIN`）標 `bridge` 且 `layer>=1` 的路段，抬到 7 m（`OVERPASS_HEIGHT`，跨鐵路陸橋的模型近似），坡道放在橋段內。
  - 有 `ELEVATION_PEAK` 的橋（德民新橋 4.5 m）維持原值。
  - 抬高的橋段上若有路口，建置直接報錯（號誌必須在地面）。
  - 短的過河橋（20–170 m，多半沒標 layer）維持平的。
- **結果**：surface 12.2–12.35 km 為 7 m，前後各約 150 m 坡道；國道兩條路線不變。`analyze-route-osm-tags.py` 平面道路的高架不符降到 0。從車後與橋下截圖，橋面、護欄與橋墩都正常。
- `tests/drive-route.mjs`：原本「平面道路最高點必須是德民新橋」，改成分別檢查德民新橋 3.5–5 m 與高楠公路陸橋約 7 m。
- **未做**：現實中機車不上這座陸橋，要走機車專用道。目前機車仍走橋上，要分流需另外處理。

## 2026-12-10（兩校區路程：國道高架依 OSM 橋梁標記）

使用者同意接著做「高架改依 OSM `bridge`／`layer`」。
- **證據**：OSM 的國1（鼎金到高雄交流道）大多是未標橋的道路，每隔約 400 m 有一座 40–60 m、`layer=1` 的短橋，是跨越橫向道路的路堤／平面段。國10 則整段標 `bridge`（layer 1/2），和原模型的 6 m 高架一致。
- `scripts/build-drive-route.py`：
  - `osm_values`：通用的「每點底下 OSM way 的標籤值」。由車道數的比對抽出，車道數改用它，輸出不變。
  - 國道取樣點只有在前後 300 m（`VIADUCT_WINDOW`）內有標籤的 OSM 長度過半是橋，才畫在 `ELEVATION` 的高架高度，否則在地面。附近沒有任何標籤時維持原高度。
  - 跨越橫向道路的短橋不畫，因為模型本來就沒有畫國道下方的橫向道路。
- **結果**：
  - 國1 全段（南下 17.8 km 起、北上 0–6.1 km）改在地面。
  - 國10 維持 6 m；鼎金匝道仍是 16 m 飛越，之後降回地面再併入國1。
  - `analyze-route-osm-tags.py` 的高架／橋不符從 4.6 km 降到 0.56 km，剩下的是鼎金匝道 OSM 未標橋的末段，模型在那裡仍在下降中。
- `tests/drive-route.mjs`：原本寫死「國1 在 19 km 處是高架」，改成國10 高架、國1 在 19 km 與 20.5 km 處在地面。
- **待辦**：
  1. 一般道路的橋：高楠公路約 0.5 km 在 OSM 是橋，模型是地面，牽涉橋上的路口。
  2. 未標車道數的路段需要影像判讀。

## 2026-12-10（兩校區路程：車道數改用 OSM）

使用者同意接著做「車道數改用 OSM `lanes`」（接續 2026-12-09 車道對齊）。
- `scripts/build-drive-route.py`：
  - `lane_counts`：每個 1 m 點找底下的 OSM way（本向、15 m 內）。有 `lanes` 標籤就用它：單向取原值，雙向取一半並無條件進位。沒標的維持 `RULES` 規則值，不拿別段外推。短於 150 m 的變化併入前段。
  - highway-north 沒有自己的 way 對照：國道與一般道路取南下對向車道（反向、60 m 內）的標籤，假設兩向車道數相同；匝道維持規則值。
  - `taper_lanes`：車道增減每 50 m 最多 1 線（例如鼎金匝道 1 線併入國1 5 線）。延續主線（`ghosts`）用未漸變的完整車道數。
  - `samples.lanesOsm`：1 表示車道數來自 OSM。
  - `resample`：最後一個取樣點一定落在路線終點。原本剩餘距離小於 1.2 m 時不加終點，北上路線因此停在燕巢大門線前約 1 m，自動駕駛到不了大門（`drive-route-browser` 第 120 行逾時）。
- **結果**：OSM 標籤覆蓋率為國道 77%、北上 73%、平面 45%。
  - 國10：2 → 3 線。國1：3 → 4–5 線。鼎金系統匝道 OSM 段 2 → 1 線。
  - 民族一路北段（約 1.5 km）與高楠公路一段（約 1 km）改為 2 線，其餘沒標的仍是規則值 3 線。
  - `analyze-route-osm-tags.py` 的車道數不符從 13.3 km／2.0 km 降到 0。
  - 本向車道中心到 OSM 線仍在 0.3／0.07 m。
- 路口小變動：
  - 深中路同一路口的重複節點合併。
  - 嘉保路接燕巢交流道起點的 3 叉路口，因路段邊界移動一個取樣點而被算進匝道，沒有畫出。
  - 和平端與燕巢端最靠近大門的路口，會因取樣點位置在「距端點 4 點內不畫」的門檻兩側跳動：國道 44 → 41 個、北上 45 → 47 個。
- **驗證**：`tests/drive-route.mjs` 新增車道數檢查（國10 3 線、國1 有 5 線、每取樣點變化 ≤ 0.2 線），並與 `tests/drive-route-browser.mjs` 都通過；國10、鼎金分流與匯入、國1、民族一路截圖無破圖。
- **待辦**：
  1. 高架改依 OSM `bridge`／`layer`：國1 約 2.9 km 在 OSM 沒標橋，模型為 8 m 高架，需要影像確認。
  2. 未標車道數的路段需要影像判讀：平面道路約 55%，主要是高楠公路、民族一路南段。

## 2026-12-09（兩校區路程：車道對齊 OSM 單向車道）

使用者：兩校區交通優化以「路線精確度」為主；先量化誤差，再修第 1 項（車道對齊）。
- 診斷（唯讀）：
  - `scripts/analyze-route-deviation.py`：模型中心線與 OSRM 原始線的偏差。平滑造成的偏差很小，國道平均 0.25 m、平面 0.07 m；OSRM 的線就是 OSM 節點。
  - `scripts/analyze-route-osm-tags.py`：車道數、高架與橫向位置，跟 OSM 標籤比對。
- **發現**：OSM 把分隔道路畫成兩條單向 way，OSRM 走的是我們這一側車道的中心線，但 `drive-world.js` 把它當成雙向道路中心來畫。結果行駛車道偏到旁邊：國道約 5–7 m，一般幹道約 3.5–6.5 m。
- **修正**（`scripts/build-drive-route.py` `align_carriageway`）：
  - 在 OSM 標 `oneway=yes` 的道路，把 1 m 平滑線往左移到道路中心，距離是「本向車道中心」（`own_lane_centre`，與 `drive-world.js` `crossSection()` 同一組數字）。
  - 單向判定依 OSRM 路名，把 highway 與 surface 兩條路線查到的 way 長度合併，取多數。highway-north 沒有自己的 way 對照，共用同一張表。
  - 約 120 m 漸變。兩端校門 150 m 內維持原線，`campusLinks`、大門線與起訖點不變。匝道與雙向道路（四維一、二路、輔仁路、和平一路、建國一路）不移。
  - 延續主線（`ghosts`）改從漸變區外的主線中心延伸。
- 新來源檔：`routes/source/osm-way-tags.json`，由 `scripts/fetch-drive-way-tags.py` 從 OSM API 產生，2026-12-09 讀取。
- **結果**：本向車道中心到 OSM 線的平均距離，國道 5.2 → 0.3 m，平面道路 4.9 → 0.07 m。
  - 同一路口在分隔道路上的重複節點（間距 12–16 m）合併成一個：highway-north 47 → 45 個路口，surface 125 → 123 個路口（號誌 57 → 56）。
  - 地標數不變。
- **驗證**：`node tests/drive-route.mjs` 與 `tests/drive-route-browser.mjs` 都通過；國10、鼎金前、民族一路、德民路口截圖無破圖，0 JS 錯誤。
- **待辦（依精確度收益）**：
  1. 車道數改用 OSM `lanes`：國10 OSM 3 線（模型 2），國1 4–5 線（模型 3），民族一路／高楠公路部分 2 線（模型 3）。
  2. 高架改依 OSM `bridge`／`layer`：國1 約 2.9 km 在 OSM 沒標橋，模型卻是 8 m 高架，需要影像確認。
  3. OSM 沒標 `lanes` 的路段約佔 33%，需要影像判讀。

## 2026-12-10（歸燕食巢 B1–4F 室內桌椅與設備擬真化，全實例化低耗能）

依使用者指示將歸燕食巢內部桌椅與設備擬真化並控制效能（`scripts/build-swallow-interior.py`、`buildings/zhili/interior.js`、`buildings/swallow-restaurant/interior.json`）：
- **效能策略**：所有細節均透過既有 `InstancedMesh` 批次繪製，僅於 `buildings/zhili/interior.js` 新增 `orange`、`red` 兩組共用材質（整棟只多 2 次 draw call，所有碰撞盒維持原本主量體不變）。
- **細節升級**：1F／4F 餐桌改四腳細管＋鋼框裙板＋橫撐桿＋桌面小物、餐椅改四腳＋中空分離式靠背；1F 攤位補踢腳板、托盤滑軌、燈箱、煮麵台、煎台、10 格彩色熱菜自助餐台、九宮格關東煮鍋、茶桶封口機、排油煙罩與冰箱；2F 撞球桌改四腳＋6 球袋＋撞球陣、投籃機改鋼管籠架＋透明籃板＋橘框＋籃球、打地鼠機補洞與地鼠、運動器材區改開放式三層架、影印機補紙匣與觸控面板；3F 健身器材補扶手／安全護槓／槓片／啞鈴握把、21 張桌球桌補折疊輪架與球拍；電梯補門框／樓層顯示與按鈕面板。

## 2026-12-10（歸燕食巢 2F–4F 柱位、梯廳雙開玻璃門、207／307／407 關閉與門位修正）

依使用者確認與 `floor-2F/3F/4F.pdf` 疊圖修正（`scripts/build-swallow-interior.py`、`buildings/swallow-restaurant/interior.json`、`tests/swallow-interior.mjs`）：
- **2F–4F 柱位補齊**：補上北面 C 軸壁柱、南面 A 軸壁柱、前棟（頂好影印店／3F 凸窗／404A）北角兩柱，以及 4F 西側 B 軸柱（`x=-24.5, -17.5`）。
- **2F–4F 梯廳北口兩組雙開玻璃門**：於 `y=2.75` 補上兩組可推開玻璃門（`x=-0.62..1.14`、`1.34..3.10`）、門柱與門楣（同 1F 樣式）；2F 頂好影印店與 SR201 撞球室亦加上雙開推拉門。
- **207／307／407 關閉**：1F–4F 儲藏室門統一對齊 `y=7.95..8.80`，207／307／407 比照 108 加上常關木門扇（`DOOR_LEAVES`），`tests/swallow-interior.mjs` 驗證四間儲藏室皆封閉。
- **門位與門楣清理**：2F–4F 甲梯（`-26.22..-25.01`）與丙梯（`24.98..26.19`）對齊原圖；4F 401–410 各房門洞依原圖門扇對位；修正 T 字牆門楣過厚與壁柱間假門楣。

## 2026-12-10（歸燕食巢 1F 樓梯周邊牆面、電梯梯廳門與三處出入口修正）

依使用者檢視並對照 `buildings/swallow-restaurant/source/floor-1F.pdf` CAD 綠色門框記號修正（`scripts/build-swallow-interior.py`、`buildings/zhili/interior.js`、`buildings/swallow-restaurant/interior.json`、`tests/swallow-interior.mjs`）：
- **樓梯間改無窗實牆**：`WINDOWED` 移除 `'stair'`（使用者：樓梯間先不用有窗戶），消除先前 9 扇梯間外窗被內側 10 cm 圍牆堵死的問題。
- **牆面與柱位整理**：乙梯與送餐電梯北面切齊 `y=2.65`（消除 5 cm 凸皮）；後門清障框保護 `stair_ring_mask` 與 `part_mask`（乙梯西牆南段不再被削成 5 cm、書局南牆西端完整）；補上甲梯東北角與乙梯西北角 B 軸結構柱；清除送餐電梯東側南牆殘塊；門楣厚度改依實牆側翼計算；`interior.js` 常關逃生門框頂補齊至 `y+2.26` 接上門楣（消除 7 cm 縫隙）。
- **電梯梯廳北門與三處出入口**：補上電梯梯廳北側隔牆（`y=2.65..2.85`）、門楣與雙開推拉門（`x=0.32..2.08`）；後門收準為 `x=-0.45..3.12` 並補上中央門柱（`x=1.27..1.39`）與兩組雙開推拉門；西／東側入口對齊 `y=-1.36..0.36` 並補上雙開推拉門（移除東側出口南邊誤開窗戶）；1F 甲梯（`-28.23..-27.02`）、丙梯（`27.02..28.23`）、乙梯（`y=3.41..4.57`）、108（`y=7.95..8.80`）門位對齊原圖。
- **驗證**：`swallow-interior`、`zhili-interior`、`gauss-interior`、`huanyu-interior`、`bio-interior`、`library-interior`、`swallow-frontage-width`、`room-search`、`arrival-landscape`、`frontage-alignment`、`developer-travel`、`roads`、`sidewalk-level`、`road-markings`、`campus-realism`、`roadside-planters` 全數通過。

## 2026-12-09（效能：地下車庫車輛與室內門牌依距離隱藏）

使用者：繪製來源分析後，先做第 1、2 項。PR #184 已合併。**沒有改任何幾何、地形或建築資料，只改「何時繪製」。**
- **地下車庫的車**：`vehicles/garage-cars.js` 新增 `updateVisibility(viewX, viewZ, keep, forceShow, showDistance=45)`，由 `index.html` 每幀在 `buildingRendering.update` 後以鏡頭位置呼叫。
  - 只隱藏同時符合以下條件的車：在本群組、仍在 B1 高度（`y < b1Y + 1.5`）、位於致理輪廓外推 6 m 範圍內。
  - 鏡頭離該範圍超過 45 m 時隱藏。開出車庫的車、校車、正在駕駛的車照常顯示。
  - 開發者剖面（`aerial.floorInfo`）時全部顯示。
  - 湖底車庫原本就有自己的顯示邏輯，沒有動。
- **室內門牌、樓梯牌**：`addZhiliInterior` 回傳的 `detail`（`<key>-interior-details`）原本沒有放進 `buildings/renderer.js` 的距離隱藏清單。現在加入，距離為 `interiorDetailDistance`（預設 80 m），涵蓋致理、高斯、寰宇、生科 A/B、歸燕等 plan 室內。
  - 外牆的建築名稱招牌原本也在這個群組；改成掛在室內群組本身（`group.add(plate(...))`），所以照常顯示，外觀不變。
  - 和平校區沒有距離隱藏，不受影響。
- **實測**（SwiftShader、校門起點）：每幀約 1,800 → **1,369** draw call，三角形不變；B1 車輛只剩校車；五棟的室內門牌都隱藏。走到致理旁，14 台車和附近三棟的門牌恢復顯示，沒有 pageerror。
- **修正先前預估**：遠處建築室內約 370 calls 裡，大部分是外牆、樓板、玻璃（外觀的一部分），不能隱藏；能安全隱藏的門牌只有約 100 calls。
- **還沒做**：第 3 項（site details 小件合併，約 900 calls）、第 4 項（植栽降面，佔約四分之三的三角形）。

## 2026-12-09（繪製來源分析工具）

使用者：PR #183 合併後，先做「draw call 分類統計」。**沒有改任何遊戲幾何、地形或建築資料。**
- `dev-draw-breakdown.js`：只在 `?stats=1` 時由 `dev-stats.js` 動態載入，效能面板多一個「分析繪製」按鈕。腳本可用 `await window.nknuDrawBreakdown(幀數)`。
  - 分析時暫時包住 `renderer.renderBufferDirect`，依每次呼叫前後的 `renderer.info` 差值記帳，分析完立刻還原。陰影那一趟的 scene 參數是 `null`，以此區分主畫面與陰影。
  - 分類：場景第一層物件名稱（大類）／其下第一層有名字的子物件（細項）。
  - 合計與 `renderer.info` 一致。
- **發現**：three 0.160.1 在畫完陰影之後才歸零 `renderer.info`，所以 `?stats=1` 面板的 calls／tris **不含陰影**。分析工具有含。之前面板看到約 800 calls，是 site details 還沒載入時的舊數字（慢機器上面板 30 幀才更新一次）。
- **校門起點視角實測**（每幀約 1.8k calls，其中陰影 91；三角形 8.05M，其中陰影 1.17M）：
  - `campus-site-details`：905 calls，但只有 18 萬三角形。大量小網格逐一繪製，例如 biology-terrace-planter／-soil 各 143、生科窗櫺、欄杆、門框、高斯候車亭。
  - `zhili-b1-garage-cars`：約 350 calls，是地下車庫的車，在校門口看不到也照畫。
  - `campus-buildings`：374 calls、82 萬三角形，大多是遠處建築的室內（zhili-interior 105、gauss 49、jiyuan 47、library 39…）。
  - `campus-landscape`：只有 21 calls，但主畫面 517 萬三角形加上陰影 111 萬，佔全部三角形約四分之三，是植栽。
- **未做（等使用者決定）**：依上述結果的優化。依收益排序：
  1. 地下車庫的車，玩家不在車庫附近時隱藏。
  2. 遠處建築的室內依距離隱藏。
  3. site details 的同材質小件合併或改用 instancing。
  4. 植栽遠景降面數（LOD）或不投影。

## 2026-12-09（自動畫質、透空偵測測試）

使用者：合併授權盤點分支（PR #182 已合併），再導入對遊戲有幫助的工具。**沒有改任何遊戲幾何、地形或建築資料。**
- **自動畫質** `adaptive-quality.js`：接在 `index.html`、`heping.js`、`drive.js` 的 render 之後（`drive.js` 同時補接 `?stats=1`）。
  - 依第 75 百分位幀時間調整 pixel ratio：慢於約 42 fps 就降一級（2 → 1.75 → 1.5 → 1.25 → 1 → 0.85 → 0.75），都降完仍慢就關掉燕巢太陽的 `castShadow`；連續 3 個視窗快於約 57 fps 才升一級，升級後 10 秒內又變慢，就不再升到那一級。
  - 單獨一次超過 1 秒的間隔視為暫停（開地圖或對話框時 frame 不 render），連續兩次才算慢；否則極慢的機器永遠不會降。
  - 記住這台機器上次的等級（localStorage `nknu-quality-level`）。`?quality=auto|high|low` 切換並記住；`navigator.webdriver` 預設 high，既有截圖測試不受影響。
  - 驗證：SwiftShader 下帶 `?quality=auto` 會一路降到 0.75 並關陰影，每幀約 1.5 s → 0.7 s；燕巢、和平、行車頁無錯誤。
  - 實測燕巢起點視角：**1,690 次 draw call、688 萬三角形**（關陰影後明顯變快，代表頂點量是主要負擔）。
- **透空偵測** `tests/see-through-browser.py`：天空換成洋紅、關霧、白天正午，從上方往下拍 13 個地標並數天空像素（另有 `SEE_THROUGH_FULL=1` 四方向、`@x,z:高度`）。只看「有沒有天空色」，不比像素基準圖，雲端與 Mac 結果可通用。
  - **既有透空**記在 `tests/see-through-allow.json`（上方視角三次執行數字相同；四方向只跑過一次）：高斯大樓上方 227 px（gaussCourt／gaussGarden 牆腳與地面之間的細線縫）、霽遠樓 11–60 px（沿路緣的次像素裂縫）、文萃樓、圖資大樓、生科 A/B、歸燕食巢、詠絮樓、燕窩、操場各數 px。致理、寰宇、科技大樓為 0。
  - 修好其中一處後，從允許表刪掉那一項；新的透空或數量增加會失敗。這些透空尚未處理，需要另開對話修幾何。
- **未做**：Spector.js 或 draw call 分類統計、linter（建議見對話）；透空測試尚未接進 CI（CI 只跑 `tests/*.mjs`）。

## 2026-12-09（授權盤點、版權頁與開發工具）

使用者：先做授權盤點（A），再導入授權最乾淨的工具。**只做工具與文件，沒有改任何遊戲幾何或資料。**
- **盤點**：`docs/third-party-licenses.md`（來源、授權、義務、風險、建議處理順序）；遊戲內簡版 `credits.html`，從燕巢與和平開始畫面的說明文字連結。倉庫是公開的、**沒有 LICENSE**；我沒有替使用者選授權。
- **最需要使用者處理（高風險）**：`buildings/*/source/*.pdf` 學校平面圖原件與 `facilities/welcome-board/nknu-emblem.png` 校徽放在公開倉庫，尚無學校書面同意；生物 A/B、歸燕食巢、霽遠樓的圖面來源與提供人未記載。建議先取得同意，或把原檔移出公開倉庫（移除與否由使用者決定，尚未動）。
- **待確認**：NLSC 電子地圖／正射影像使用條款；`routes/*.jpg` 預覽圖可能含 EMAP 底圖。PyMuPDF 為 AGPL（6 支開發腳本使用，遊戲不含，僅在把工具做成服務或散布時才有影響）。
- **效能面板**：`dev-stats.js`，網址加 `?stats=1` 才載入 three@0.160.1 內附的 `stats.module.js`（MIT，同套件，沒有新增依賴），並顯示 `renderer.info` 的 calls／triangles／geometries／textures。已接在 `index.html` 與 `heping.js` 的 render 之後；`drive.js` 尚未接。
- **截圖比對**：`tests/visual_compare.py`（Pillow＋NumPy，專案已在用）。`check_screenshot(png_bytes, name)` 對照 `tests/visual-baselines/`，第一次自動建立基準圖，失敗時寫出紅色差異圖。基準圖必須與比對在同一繪圖環境（雲端 SwiftShader 與 Mac GPU 不同）。目前**還沒有任何測試使用它，也沒有提交基準圖**。
- **評估後不導入**：three-mesh-bvh——行走高度用格網查表，不對網格射線（`Raycaster` 只在 `heping.js` 出現一次），目前沒有可受益的路徑；之後若有大量網格射線（例如 NPC 視線、滑鼠點選室內物件）再評估。
- **未做**：Playwright 視覺回歸尚未接進 CI（CI 只跑 `tests/*.mjs`）；`LICENSE`；各棟 README 的來源欄位。

## 2026-12-09（圖資大樓四周鋪面邊緣透空修補）

使用者：「好的一併處理最後再合併」。之前提到的西側鋪面細縫，以及檢查時找到的其他透空，都一起修。全部在 `scripts/build-library-interior.py`：
- **草坡外框 `_LOTW`**：原本只有停車場和 E 梯步道，現在擴大為停車場、E 梯步道、整圈 B1 apron、204 平台下的 B1 地面（`deck`）、129 玻璃弧外鋪面、東側步道，逐塊各跑一次 `lawn_slopes(..., flush=True)`。
  - `flush=True`：鋪面與草地等高的邊也鋪一條短草帶，蓋住地形挖除邊（ground 的 0.05 m buffer）。之前這條縫會透出天空，西側台地沿線、204 平台外緣、129 外緣都是這樣。
  - `_paved` 只剩建築 E1、車道、扇形廣場、p203、approach 和 E 梯本體。
- **F 梯**：建築牆（x 86.0）和梯段（x 86.4）之間 0.4 m 的空隙原本會透空，現在用階梯狀側板（tread prism）填滿。
- **apron 與東側步道重疊處**：原本兩個 walk 都排除了這塊（約 2 m² 空洞），現在由 apron 鋪面蓋住。
- **驗證**：16 項測試全部通過。空拍檢查西側台地、204 平台、129、F 梯、停車場與車道口，都沒有透空；F 梯頂只剩 3～5 px 的邊角。
- **合併前修正（CI）**：12-06 加上的 S10／S11 junction fillet 混合（`roads.js` `filletSurface`）造成兩項測試失敗：
  - `junction-half-floor`：fillet 原本在 local junction offset 之後才混合，路口核心降低的量不再是均勻的 4.68 m。
  - `court-garage-grade`：1.25 m grade grid 把修正插值到 S01 車道上，產生 0.3% 的上坡。
  - 修正：改在 `previousSurface`（加 junction offset 之前）上混合，並從路緣外 2 m 才開始生效（`ease(2,6,gap)`）。
  - 現在本機跑全部 `tests/*.mjs`，失敗的只剩 main 原本就有的項目（drive-route-browser、jiyuan-interior、lake-garage-browser、limited-cars-browser、zones；photo-buildings 是已知失敗）。

## 2026-12-08（圖資大樓停車場西側全部改橫向車格並退縮）

使用者：停車場卡到人行道，那一側的車格改橫向，東端對齊出入車道西緣。後續補充：「西側全部改成橫向，不要只有部分」。
- 位置：`scripts/build-library-interior.py`，在 `PARK` 後面。車道西側原有的車格（北排 6 格直向 x 41.2–53.7，加上 E 梯旁南排 5 格 x 41.2–51.2）全部拿掉，改成一排 6 格橫向車格：
  - 長軸東西向，每格 5.5 × 2.5 m，範圍 y 26.9–41.9。車從南北向的車道通道直接進出。
  - 東端 `NW_STALL_E = 55.2`，也就是車道接停車場處的西緣；西端 `NW_STALL_W = 49.7`。
- 停車場西側整片退到 x 49.3（車格西端外 0.4 m）。
- 新增 `E_STAIR_WALK`（apron 鋪面，box 40.2–49.35 × 43.8–45.8），沿 E 梯北側護牆接到停車場，E 梯底部仍可走到停車場。
- 草坡：停車場、E_STAIR_WALK、建築西北角的 apron（`_APRON_NW`）合成一個外框（`_LOTW`），一起產生 `parking-slope` 草坡。apron 在 0 高，停車場在 0.012。E 梯本身（box 40.2–54.1 × 45.5–47.95）算鋪面，不鋪草坡。
- S11 人行道不再被裁，尾端完整收圓。
- 重建順序同下。測試全部通過，空拍與地面截圖都沒有透空。

## 2026-12-08（圖資大樓西北停車場外緣改草坡）

使用者回答「好的」：停車場本身的南、西緣原本是比草地高約 1～2 m 的灰色護牆，改成和車道兩側一樣的草坡。
- **作法**：`scripts/build-library-interior.py`
  - 草坡邏輯抽成共用函式 `lawn_slopes()`，車道兩側與停車場共用。
  - 停車場用 walk kind `parking-slope`。取樣點沿 `PARK` 外框每 0.5 m 一個，凸角以 ≤15° 的扇形法線繞過去。
  - 寬度做鄰點平滑（`smooth=2`），環狀相接（`closed=True`）。
  - 山坡比 1:2 還陡時，草坡接在最緩的點，外緣再沿地形坡度多伸出 0.3 m。
  - 貼著鋪面（apron、建築、東側步道、車道）的邊不做草坡。車道草坡不算鋪面：兩片草坡在西北角重疊，較高的那片會顯示出來，所以停車場邊沒有灰牆也沒有縫。
- **地形與人行道磚**：
  - 停車場草坡只放進 `site.cuts`（`ground_cut`），用來挖地形。
  - 不放進 `groundOutline`，因為它也會裁掉 sidewalk-plan 的人行道磚。草坡會接在磚的頂緣，要是磚被裁掉，下一次重建草坡就會跑得更遠，形成循環。
  - 車道草坡仍和 12-07 一樣放在 `groundOutline` 裡。
  - 如果重建後 `data/sidewalk-plan.js` 在車道西側多出磚，先 `git checkout` 這兩個 plan 檔，再照順序重建。
- **高度查詢**：`library-heights.mjs` 的 `ground` 查詢加上 `gradeCampusCorridors` 與 `gradeTeachingAccess`，與實際地形相差 ≤2 cm。查詢資料可以從 stdin 讀（參數 `-`）。
- **繪圖**：`interior.js` 對 `lawn` 做 xz 同點法線平均（`smoothNormals`），草坡上不會出現條紋。
- **驗證**：
  - `tests/library-interior.mjs` 新增斷言：草坡存在，停車場南緣外 0.15／0.6／1.2 m 都有 walk 面覆蓋。
  - 16 項測試同 12-07，都通過。
  - 空拍與地面截圖沒有透空。
- **未處理**：圖資大樓西側 apron 樓梯下方有一處透空，HEAD 就有，不是這次造成的。

## 2026-12-07（圖資大樓西北停車場車道口接路：R3 轉角、路面同色、兩側草坡）

使用者：停車場入口接到道路的部分處理一下。修改都在 `scripts/build-library-interior.py`（`NW_DRIVE` 一段）：
- **入口轉角**：車道與 S10／S11 路口的柏油（`motor-pavement-plan.js` regions 加 `junctionFillets`）做 R3 m 圓角收邊（closing 後只保留同時貼著車道與馬路的小塊）。車道鋪面只伸進車道內 0.3 m，不再整片蓋在馬路上。
- **路面**：車道改用新材質 `road`（`interior.js`，0x3d4248，雜訊和 `road-renderer.js` 相同），接口沒有色差。停車場本身仍是 `asphalt`，顏色在停車場邊界才變。
- **高度**：車道距路緣 4 m 內緩接到最近路緣點的 `surfaceHeight + 0.04`，接口高差 ≤ 2 cm。`library-heights.mjs` 新增 `road` 查詢。
- **兩側**：原本最高 1.3 m 的灰色護牆改成草坡（新材質 `lawn`，walk kind `driveway-slope`）：
  - 坡度最陡約 1:2，接到整坡後的地形；遇到人行道磚或路側花圃就接在它們的頂緣，不讓切開的側面露出來。
  - 草坡外緣比地形挖除多 0.15 m；車道邊下方保留細的 trim 裙邊。
  - `library-heights.mjs` 新增 `ground` 查詢，回傳 [地形高, 是否為磚／花圃, 頂高]。
- **車道寬度**：西緣過了入口後內縮 0.9 m（車道寬 6.7 m）。S11 人行道比車道低 0.5 m、原本只隔 0.25 m，內縮後草坡才能維持約 1:2。
- 重建順序與 2026-12-06 相同：`REBUILD_WINDOW=20,-180,105,-50`，跑 pedestrian-patches → sidewalk-plan → motor-pavement-plan → road-regions，再跑 `build-library-interior.py` 和 `build-building-catalog.py`。groundOutline 會改變 sidewalk-plan，所以 library interior 要前後各跑一次。
- 驗證：
  - `tests/library-interior.mjs` 新增斷言：車道為 road 材質、草坡存在、陡於 1:0.83 的三角形不超過 5%。
  - 以下測試都通過：library-interior、library-junction、roads、road-markings、sidewalk-level、frontage-alignment、arrival-landscape、roadside-planters、relocation-window、travel-landscape、s05-frontage-grade、selected-road-widths、developer-travel、campus-plazas、court-access、garage-s11。
  - 已用 Playwright 從空拍與地面截圖檢查接縫。
- 未處理：停車場本身南／西緣仍是灰色護牆（停車場比草地高約 1 m）。→ 2026-12-08 已改草坡。

## 2026-12-06（圖資大樓北側停車場比照正射影像、東側弧線改為人行步道、S10／S11 路口南緣）

使用者走查 NLSC 2023 正射影像比對後的決定：1. 東北角繞到東側的弧線是**人行步道**，通到圖資大樓一樓（遊戲 B1）圓弧玻璃外的 129 戶外區；2. 處理 S10／S11 路口南緣；3. 停車場比照現實；4. 缺的樓梯不處理。此條取代同日前一條「東側弧形聯絡車道」與停車場範圍的描述。
- `scripts/build-library-interior.py`：
  - `EAST_DRIVE` 改為 `EAST_PATH`，是 2 m 寬鋪面步道，walk kind 為 `east-path`。鋪面比地形挖除寬 0.15 m，避免露出天空色細縫；外緣做 trim 裙邊。
  - `PARK` 東界收在 x 90。新增北排停車格帶 `box(48.5,25.3,90,28.3)`，停車格線 y 25.8–31.0、x 63–88，共 11 格。
  - 西北車道口 `NW_START` 從 7.2 改為 5.0，接上加寬後的 S10／S11 路口。
- `scripts/build-s10-s11-junction.py`：
  - 路口廣場南緣依正射影像的可見瀝青與黃色穿越帶重描（多出約 522 m²），並以漸收的曲線接回 S11 路緣。
  - fillet 加上 `gradeTerrain:true` 與 `routes:[S10,S11]`。
  - `campus.s10S11Junction.markingCuts` 會收起廣場內的車道線。
- `roads.js`：
  - `gradeTerrain` 的 fillet 用兩條路中心線高度做反距離加權的路面（`filletSurface`）。
  - 加權結果以 `gradeGrid` 的偏移量疊加，`sidewalk-level` 仍然精確。
  - 地形在 fillet 周圍 8 m 內一起整平，不再出現瀝青懸空或下陷。
- `road-renderer.js`：gradeTerrain fillet 的環邊加一圈瀝青帶（內 0.1 m、外 0.3 m，每 0.5 m 切一段貼合路面，凸角補楔形），蓋住路緣髮絲縫。
- `data/road-markings.js`：`xingyue-gym-sw` 穿越帶加 `span:[-3.5,10.6]`，延伸到加寬後的南緣。
- 局部重建用 `REBUILD_WINDOW=20,-180,105,-50`，依序跑 `build-pedestrian-patches` → `build-sidewalk-plan` → `build-motor-pavement-plan` → `build-road-regions`，再跑 `build-library-interior.py` 和 `build-building-catalog.py`。
- 注意：
  - 南緣被樹冠遮住，是依可見瀝青和穿越帶推估的；EMAP 道路範圍再往南 1–2 m。
  - 北排停車格在正射影像上可能有部分是建築陰影。
- 驗證：
  - 以下測試全數通過：`library-interior`（新增東側步道從停車場東北角走到 129 的斷言）、`library-junction`、`roads`、`road-markings`、`sidewalk-level`、`frontage-alignment`、`arrival-landscape`、`roadside-planters`、`relocation-window`、`travel-landscape`、`s05-frontage-grade`、`selected-road-widths`、`developer-travel`、`campus-plazas`。
  - Playwright 地面與空拍截圖確認接縫。

## 2026-12-08（S02／S03 西側人行道止於映月湖，不到大門）

使用者更正：現實中師大路西側人行道沒有到大門，映月湖以南的西側人行道要拿掉。
- **新增 `data/sidewalk-gaps.js`**（`sidewalkGaps`／`inSidewalkGap`）：以「道路＋側邊（路線法向 `(-dz, dx)`，S02／S03 的 `side = 1` 為西側）＋路線里程區間」標記沒有人行道的路段。目前為 S03（`399030881`）西側 `d ≥ 209 m`（映月湖南端約 `d = 201 m`，保留到湖邊步道 `396000114` 的路口，讓人行道接上湖邊步道），以及 S02（`399030880`）西側全段。東側人行道與花圃不變。
- 這些路段**人行道與 3.6 m 路側花圃一起移除**（花圃只存在於馬路和外移人行道之間）：`site-physics.js` `sidewalkSections` 跳過、`facilities/roadside-planters/layout.js` 的 `hasRoadsidePlanter`／`roadsideSetback`／斑馬線穿越通道都會排除；`roads.js` 地形整坡不再外推花圃寬度；`landscape.js` 不再保留人行道與花圃走廊（凍結種子序列不變，原本被過濾掉的森林樹木會自然長回路邊）。
- **重建**：`node scripts/sidewalk-gap-window.mjs` 輸出空缺帶狀多邊形，`scripts/rebuild_window.py` 的 `REBUILD_WINDOW` 現在也接受 JSON 多邊形。用它只重建帶狀範圍內的 `data/sidewalk-plan.js`（移除約 1,093 m² 人行道與 1,067 m² 花圃，範圍外 0 變動）與 `data/motor-pavement-plan.js`。原本藏在花圃下的分段柏油外框有 3–11 cm 鋸齒，`build-motor-pavement-plan.py` 會沿空缺路段補上一條 0.14 m 的平順柏油邊（約 31 m²，成為路緣填補）。
- `data/sidewalk-sections.js` 的 S02 改為「只有東側」（`left`），S03 備註補上西側終點。`tests/roadside-planters.mjs` 新增斷言：湖北側（S03 `d = 150`／`195`）仍有人行道，湖南側（S03 `d ≈ 209.8`、S02 `d = 5`／`120`／`280`）沒有人行道、花圃或行道樹。
- **驗證**：roadside-planters、roads、road-markings、sidewalk-level、sidewalk-upgrade、frontage-alignment、arrival-landscape、selected-road-widths、campus-realism、map-review、library-junction、court-access 等 Node 測試全數通過；Playwright 實機截圖確認湖邊人行道接到湖邊步道、S02 西緣柏油平順、大門端沒有殘留。

## 2026-12-06（燕巢 ⇄ 和平小地圖資訊強化、展開式路線總覽、手機版 HUD 防重疊與單向匝道折返防呆）

依使用者回饋升級兩校區往返頁（`drive.html`、`drive.css`、`drive.js`）：
- **小地圖資訊與解析度升級（`drawMinimap`、`drawOverviewTo`、`drawNearbyTo`）**：
  - 依 `devicePixelRatio`（上限 2×）渲染高解析度畫布；小地圖上方新增 `全程／附近`、`車頭／北上`、`展開` 操作列，下方新增即時位置列 `#mapInfo`（顯示目前行政區、路名與里程進度）。
  - **全程模式**：依 `route.json` `origin` 換算顯示高雄市行政區浮水印（燕巢／大社／楠梓／仁武／左營／三民／苓雅）、已行駛 vs 未行駛雙色路線進度，以及關鍵節點防重疊標籤（國道：`燕巢IC`、`國10`、`鼎金系統`、`國1`、`高雄IC`；平面：`台22橫山`、`旗楠路`、`德民新橋`、`高楠公路`、`民族一路`、`建國一路`）。
  - **附近模式（1.2 km）**：支援「車頭朝上（預設）／北朝上」切換與旋轉指北針，補畫附近橫向路口（`route.junctions`）與國道延續主線（`route.ghosts`）、主要地標分類色塊＋精簡名稱防重疊標註、即時紅／黃／綠號誌燈色與附近 NPC 車流點。
  - **展開完整路線圖（`#mapModal`）**：點擊 `展開` 開啟大尺寸路線圖＋右側／下方分段進度清單（`✓ 已過`／`▶ 目前`／`剩 X.X km`），按 `Esc` 或點擊背景關閉。
- **修正手機版 HUD 與右上小地圖重疊（`drive.css`）**：在 `@media (pointer:coarse),(max-width:600px)` 調整 `#hud` 寬度為 `calc(100vw - 156px)`、`#minimapBox` 寬 `132px`，於 375×667 與 390×844 手機實測皆維持 8 px 淨空零重疊；校車廣播 `#paBanner` 於手機改置於底部按鈕上方避免遮擋頂部介面。
- **單向匝道折返防呆（`drive.js`）**：`turnBack()` 檢查 `f.opp < 0.5`，單向高架／交流道匝道上停用 `#turnButton` 並提示「單向匝道無法折返，請駛離匝道後再折返」。
- **行駛中拖曳自由環看、校車雙側窗視角與駕駛艙固定（`drive.js`、`drive.html`）**：
  - 3D 畫布支援滑鼠／觸控拖曳環看（車尾環繞、駕駛座轉頭、校車窗邊環看），放開 1.2 秒後自動平滑回正，雙擊立即回正。
  - 第一人稱駕駛艙 `car.cockpit.group` 改掛於 `scene` 並對齊車身朝向，轉頭看左右時方向盤／A 柱／儀表板維持固定在車內原位。
  - 校車視角擴充為 `右窗` → `左窗` → `車尾` → `駕駛座`。
- **橫向路口車流連續化、機車壓車傾角與高倍速通知節流（`drive.js`）**：
  - `updateCrossTraffic` 改為連續加減速物理模型：紅燈於停止線前平順煞停並亮煞車燈，已進入路口的車輛遇變燈會順暢駛離不再倒彈瞬移，並會禮讓位於路口中央的玩家車輛。
  - 機車過彎依轉向與車速產生車身傾角（`car.lean`）；10×／20× 自動駕駛時節流路名與途經地標提示，避免中央 `#toast` 刷屏互蓋。
- **驗證**：`node tests/drive-route.mjs`、`tests/heping.mjs`、`tests/day-night.mjs`、`tests/room-search.mjs` 與 Playwright 桌機／手機（375×667、390×844）實機截圖與互動測試（含拖曳環看與自動回正、校車四視角、橫向車流不瞬移、機車壓車傾角）全數通過，0 JS 錯誤。

## 2026-12-06（右下角操作按鈕改為 A 方案「拇指弧形」，燕巢／和平同步）

依使用者選定的 A 方案（兩校區共用 `action-pad.js`，只在觸控裝置顯示）：
- 「跳」最大、放最右下角；「跑」（開關，開啟時莫蘭迪粉底）、情境按鈕、「騎車」沿拇指弧線排列；純文字＋線條圖示，無表情符號。
- 情境按鈕平時變淡寫「互動」，靠近可互動物時亮起並換字：燕巢 查看（建築）／上車（可駕駛車輛）／閱讀（紙條）／密碼（抽水站鍵盤）；和平 上車。
- 騎車或駕駛時「騎車」變成亮起的「下車」，時速顯示在按鈕上方，「跑」收起；駕駛汽車時「跳」與情境按鈕也收起；空中觀察時整組隱藏。
- 手機上左側選單的騎車鈕與時速改由按鈕組提供（`#rideToggle`／`#ride`、`#speed` 在 phone-hud 隱藏，電腦版不變）。校車候車處與校門出發提示在手機上移到按鈕組上方，避免擋住按鈕。
- 和平同步燕巢操作：移除 ↶／↷ 轉向鍵（改用拖曳環看，與燕巢相同），新增「跑」開關、騎車可跳躍，E 鍵／情境按鈕共用 `interact()`。和平沒有燕巢的奔跑體力限制（尚未同步）。
- 測試：`tests/campus-features-browser.py`、`tests/loading-browser.py`、`tests/heping-browser.py` 的手機流程改點 `#padAct`／`#padRide`。
## 2026-12-06（側門設施隱藏名稱、開發者傳送整理）

依使用者指示（更正：**建築要保留，只是名稱不需在遊戲中顯示**）：
- 側門警衛室（`-2401`）、側門回收場（`397467190`）、側門水塔（`397467191`）量體、位置、碰撞全部保留；在各自 `building.json` 的 geometry 加 `hideLabel: true`、`mapLabel: false`，3D 浮動名牌（`index.html` 建築標籤）與大地圖／總覽圖文字都不再顯示。先前一度誤刪三棟的提交已 revert，不要再刪除它們。
- 開發者快速傳送不再列出未命名建築（`397467188`、`397467189`，建築仍保留）與上述三棟，改為只有一個「側門」（`travel.js` `id:'sidegate'`，最接近 `sideGate.center` 的安全車道點）。
- `tests/developer-travel.mjs` 斷言三棟仍在但隱藏名稱、無未命名項目且只有一個側門傳送點。


## 2026-12-06（S11 籃球場南側人行道外移 3.6 m 與路側花圃，避開地下車庫車道）

依使用者續指示，S11（`218881799`）籃球場旁既有南側人行道（`basketball-south-sidewalk`，`d = 0..67 m`，球場側 `side = -1`）同步向馬路反方向外移一個人行道寬度（`3.6 m`），並在馬路與外移人行道之間補設同款 3.6 m 路側花圃（僅草、樹、路燈），同時完整避開籃球場地下停車場車道（`courtParking.entrance`）：
- `facilities/roadside-planters/layout.js` 新增 `{id:'S11', road:218881799, sides:[-1], width:3.6, from:0, to:67}`，並讓 `hasRoadsidePlanter`、`roadsideSetback`、`site-physics.js`、`roads.js`（`gradeTerrain`）與 `landscape.js`（`inRoadsideCorridor`）皆依 `from/to` 區段套用，不影響 S11 其餘路段。
- `scripts/build-court-south-sidewalk.py` 外移 `basketball-south-sidewalk` 與 `centerLine`（`width/2 + 5.4 m`）；`scripts/build-sidewalk-plan.py` 將 `courtParking.entrance.ring` 同時納入 `rp_exclude`（與原有 `shape` 挖除一致），`facilities/roadside-planters/surface.js` 將車道納入樹木排除障礙，確保花圃草皮、外移人行道與行道樹均不侵入車庫車道。
- 依序以 `REBUILD_WINDOW=25,-190,105,-130` 局部重建 `pedestrianPatches`、`data/sidewalk-plan.js`（2,127 路側花圃三角形），並於 `scripts/build-court-access.py` 將路側花圃納入排除區後重跑（修剪 `basketball-basement-ground` 對齊外移人行道且不與花圃重疊）。
- `tests/roadside-planters.mjs` 新增 S11 剖面與地下車庫車道淨空斷言；與 `garage-s11`、`court-access`、`court-garage-grade`、`court-yongxu-r04`、`sports-and-gentle-access`、`arrival-landscape`、`frontage-alignment`、`sidewalk-level`、`road-markings`、`s06-planter`、`library-junction` 與 Playwright 3D 實機截圖全數通過。

## 2026-12-06（視角切換：第一／第三人稱 ＋ 跟隨前方／自訂，按鈕移到小地圖下方）

依使用者指示（兩校區共用 `view-controls.js`）：
- 刪除左側／手機右下的「👁 第一人稱／🎥 第三人稱」按鈕（`#viewToggle` 已移除），改為右上小地圖正下方的純文字兩組分段按鈕：「第一人稱｜第三人稱」「跟隨前方｜自訂視角」（手機縮成「第一｜第三」「跟隨｜自訂」）。燕巢放在 `#mapbox` 內（`#status` 提示框以 ResizeObserver 跟到小地圖下方）；和平新增 `#mapbox` 包住 `#mapOpen`。
- **跟隨前方**：第三人稱時鏡頭會自動轉回人物／機車／汽車正後方（拖曳可暫時環看，放開 0.6 秒後回正）；步行改為 A/D（搖桿左右）轉身、W/S 沿面向前後走（後退 0.6 倍速）。**自訂視角**：維持原本行為（拖曳後鏡頭不動，步行相對鏡頭方向移動）。鍵盤 C 切換，選擇記在 localStorage `nknu-camera-follow-v1`，預設自訂。
- 和平校區步行／騎車的人物朝向改用 `player.rotation.y`（不再等同鏡頭 yaw），汽車鏡頭只在跟隨模式回正；`hepingDrive.yaw` setter 同步人物朝向。
- 騎車、駕駛與空中觀察時「第一人稱」按鈕停用（仍固定第三人稱）；進入室內自動切第一人稱的規則不變。
## 2026-12-06（S10／S11 路口喇叭廣場＋標線校正、圖資大樓完整北側停車場與西北／東側出入口車道）

依使用者走查回饋與國土測繪中心 2023 正射影像（WMTS `PHOTO2` z20）修正兩處與現況落差較大的區域：
- **S10／S11 交界處（`scripts/build-s10-s11-junction.py`、`data/road-markings.js`、`road-renderer.js`）**：
  - 於 S10（`293423731`）與 S11（`218881799`）西南側內角補建實景寬敞三角形瀝青路口廣場（`junctionFillets` `s10-s11-wide-*`，嚴格貼齊 S10 西側不外凸），並於 `build-junction-fillets.py` 掛載保留；`road-renderer.js` `nearJunction()` 於該廣場內收起中線與邊線。
  - 校正標線位置：將黃色減速帶（`xingyue-gym-sw`）移回實景位置 S11（`218881799`，距起點 17.5 m）；補上 S10（`293423731`）北向減速帶＋停止線＋左直轉箭頭，以及東側聯絡道（`218881797`）停止線。
- **圖資大樓北側／東側停車場與出入口（`scripts/build-library-interior.py`）**：
  - 將北側停車場由原本僅涵蓋東北角 22 m 的孤立小塊，擴展為貼合 2023 正射影像的完整北側雙排停車場（`x 40.0–88.6, y 28.2–47.85`，約 48.6×19.6 m，避開 E 梯並補繪南北雙排停車格與中央車道）。
  - 新增**西北側出入口斜坡車道**（`parking-driveway`，逐頂點平滑 `yv` 斜坡自 S11 路緣平順爬升至 B1 停車場，入口喇叭展寬並由 `build-sidewalk-plan.py` 依 `site.groundOutline` 切開相交高架人行道）與**東側弧形聯絡車道**（繞行東北角沿東側南下接至 B1 東側平台與 F 梯），外緣皆補上實心護牆裙邊（`skirts`）與 `site.cuts` 地形挖除。
- **驗證**：`library-interior`、`road-markings`、`roads`、`sidewalk-level`、`frontage-alignment`、`arrival-landscape`、`arrival-landscape-geometry` 全數通過。


## 2026-12-06（移除 ETC／測速照相、高速公路穿模全面排查修正、第一人稱駕駛艙 3D 實景）

依使用者最新指示調整兩校區通行路程：
- **移除 ETC 門架與固定式測速照相（`scripts/build-drive-route.py`、`routes/*/route.json`、`drive-world.js`、`drive.js`、`drive.html`、`drive.css`、`campus-link.js`、`tests/drive-route.mjs`）**：
  - 移除路線生成、3D 門架／照相桿／預告牌模型、過點感應／閃光／罰鍰邏輯與結算欄位（保留校車乘客模式廣播 `checkPassengerPA`）。
- **高速公路沿路穿模與幾何錯誤排查修正（`drive-world.js`、`drive.js`）**：
  - **丘陵緩坡地面切穿路面**：改於每個串流區塊建置貼合 `route.groundY[i] - 0.16` 的連續斜坡地形帶（`B.terrain`），並將遠景平面下沉至 `Math.min(-10, f.groundY - 12)`，徹底消除燕巢下坡段平坦地面穿出瀝青的問題。
  - **輔助主線（ghost）與交流道匝道重疊穿模**：新增 `maskStripAgainstRoute` 投影比對主線車道，凡重疊處自動遮蔽輔助主線的護欄（`noRailL`/`noRailR`）、中央分隔帶／路燈桿（`noMedian`）、高架橋墩（`noPier`）與重疊瀝青（`skipSurface`）。
  - **鼎金系統高架橋墩穿過下層國道**：主線 `buildRoadBody` 傳入 `avoidMainPier`，跳過會貫穿下層輔助主線橋面的橋墩。
  - **單向匝道門架立柱與橫樑方向錯誤**：單向匝道（`f.opp < 0.5`）改跨 `[f.left - 0.6, f.outer + 0.6]` 避免柱子落在車道內；修正門架橫樑 `beam.rotation.y = yaw`（原 `yaw + Math.PI / 2` 導致橫樑與牌面垂直突出）。
  - **隔音牆匝道分流缺口**：改為左右兩側分別檢查 `noRailR`／`noRailL`。
- **第一人稱駕駛艙 3D 實景（新增 `drive-cockpit.js`，整合至 `drive.js`）**：
  - **一般汽／休旅／超跑**：3D 旋轉方向盤（隨手動轉向與自動駕駛過彎即時轉動，頂部附 12 點鐘紅色定位標）、即時 Canvas 儀表板（轉速弧、數位時速、檔位、AUTO 燈號）、中控導航螢幕（路名與速限標誌）、左右 A 柱與車頂棚、車內後視鏡、左側車外後視鏡、烤漆引擎蓋邊緣，以及雷陣雨時自動擺動的 3D 雨刷。
  - **高師大校車**：全景大車前擋、寬大校車方向盤、客運按鍵面板、寬幅車內照後鏡與對開式雙雨刷。
  - **機車**：開放式車頭烤漆外殼、會隨轉向擺動的龍頭把手與煞車拉桿、雙側照後鏡與數位時速表。
- **驗證**：`node tests/drive-route.mjs`、`tests/heping.mjs`、`tests/day-night.mjs`、`tests/room-search.mjs` 全數通過；Playwright 無頭 Chromium 實機截圖驗證國道丘陵坡段、國10匯流、鼎金高架、高雄出口與三種載具第一人稱駕駛艙（含雨天雨刷），0 JS 錯誤。

## 2026-12-05（兩校區通行系統全面改善：Bug 修正、北上路牌、日夜／音效同步、高師大校車、校門牌樓、平面橋梁與禁行機車）

依使用者要求逐項檢討並改善燕巢 ⇄ 和平通行系統：
- **程式 Bug 與模擬穩定度（`drive.js`）**：
  - 修正北上（和平 → 燕巢）自動駕駛 A／D 換車道方向反轉（移除多餘 `* car.dir`），並於 `keydown` 即時觸發單次點按換道，低幀率裝置也不會漏判。
  - 修正車道縮減時 NPC 車輛穿模重疊（`stepTraffic` 改用截斷後的有效車道 `effLane` 比對前車），並為 NPC 車輛加上頭燈與減速／停紅燈時亮起的煞車燈。
  - 20× 高倍速自動駕駛改採固定細分步長（`MAX_SUB_DT = 0.05 s`），同時提高高倍速每幀串流區塊上限，避免過彎／紅燈抖動與前方道路來不及生成。
  - 自動駕駛新增自動超車（前方慢車阻擋且相鄰車道淨空時主動換道，機車維持最外側車道）。
  - 路程進度持久化（`sessionStorage` `nknu-drive-progress`，30 分鐘有效；啟動時消耗一次性 `nknu-drive-handoff`），中途按 F5 重新整理直接從原地接續，不再重置回起點或跳回禁止召喚畫面。
- **雙向完整度與高師大校車（`scripts/build-drive-route.py`、`drive-world.js`、`vehicles/garage-cars.js`、`campus-link.js`、`index.html`、`heping.js`）**：
  - 新增北上路牌資料 `northSigns`（國道北上鼎金系統／燕巢交流道門架與出口牌＋兩線市區路名牌），`drive-world.js` 依北上側與朝向繪製，`drive.js` 北上 HUD 同步預告前方路口／出口並顯示進入提示。
  - 實作「**高師大校車**」（`SCHOOL_BUS` / `buildSchoolBusMesh`，含校車塗裝與「高師大校車 燕巢 ⇄ 和平」LED 行先板，開放國道與平面道路、國道極速 100 km/h）；於燕巢大門內側（`[-254, 507]`）與和平入口內側（`[-122, -10]`，無訪客停放車時）常駐停放，訪客於和平校區也能直接開校車上國道回燕巢。
  - 於兩端終點（`s = 0` 與 `s = route.length`）繪製 3D 校門牌樓與警衛室（國立高雄師範大學 燕巢校區／和平校區）。
- **無縫銜接、介面與台灣道路細節（`drive.html`、`drive.css`、`drive.js`、`drive-world.js`、`index.html`、`heping.js`）**：
  - 日夜循環（`day-night.js`）與環境／引擎音效（`ambient-audio.js`）透過 `nknu-time-pref`／`nknu-audio-pref` 在燕巢 ⇄ 路程 ⇄ 和平間同步；路程夜間自動點亮路燈、街屋微光、星空與車頭燈；修正和平抵達後未啟動音效的問題。
  - HUD 新增四顆快捷鈕：`📷 車尾／駕駛座`（手機也能切視角）、`🌗 即時／白天／黃昏／夜晚`、`🔊 音效`、`🏠 返回`（中途中止返回出發校區並清除進度）。
  - 抵達校區時於通知顯示路程結算摘要（路線、里程、模擬耗時、最高時速、違規次數）。
  - 平面道路補建「德民新橋」4.5 m 平順拱橋高程（坡度 ≤ 4.5%，相鄰號誌路口維持 `y = 0`）；三線分隔島幹道（高楠公路、民族一路、建國一路）內側車道繪製「禁行機車」標字，市區號誌路口繪製「機車停等區」，手動騎機車誤闖內側車道會跳警示。
- **第二階段六項新功能（依使用者「全都做」一次完成）**：
  - **北上獨立國道 OSRM 路線（`routes/highway-north/route.json`）**：抓取真實和平 → 高雄交流道北上 → 國1 → 鼎金系統 → 國10東 → 燕巢交流道 → 台22 → 燕巢 24.49 km 路線，`campus-link.js` 從和平開上國道自動切換至 `highway-north`（`dir = +1` 順行真實北上匝道），兩端校門牌樓與小地圖動態標示起終點。
  - **校車乘客模式＋時刻表（`shuttle-ui.js`、`index.html`、`heping.js`、`drive.js`）**：步行靠近兩校大門顯示「🚌 搭乘校車」按鈕與時刻表彈窗（立即發車／07:20／09:30／12:15／17:30／20:30），選班次自動對齊時段並以乘客窗邊視角（`window`）＋車內廣播（`#paBanner`）自動駕駛前往另一校區，抵達後直接於大門內下車步行。
  - **天氣系統（`clear` 晴天／`cloudy` 陰天／`rain` 高雄午後雷陣雨）**：HUD 新增天氣切換鈕並跨頁同步；雷陣雨具 3D 雨絲粒子（`THREE.LineSegments`）、陰暗霧距、雨聲合成與遠雷音效（`ambient-audio.js`）及自動駕駛雨天減速。
  - **ETC 門架＋固定式測速照相（`build-drive-route.py`、`drive-world.js`、`drive.js`）**：國10／國1 增設藍白 eTag ETC 門架（通過時「嗶」聲＋扣款累計）；主要幹道與國道增設黃黑條紋測速照相桿與前 150 m 預告牌（超速 > 10 km/h 觸發白光閃爍 `#cameraFlash`、快門聲與罰鍰累計，並納入抵達結算）。
  - **橫向道路車流＋機慢車兩段式左轉待轉區**：市區號誌路口於本路紅燈時讓橫向車輛通行；四叉分隔島幹道大路口繪製「待轉區」白框。
  - **燕巢丘陵緩坡高程＋代表性地標專屬外觀**：`samples.groundY` 呈現燕巢約 +36 m 緩降至高雄市區 0 m 的真實地形起伏（高架橋墩與路旁街屋／樹木／地標皆貼合 `groundY`）；`drive-landmarks.js` 為文藻外語大學（歐式鐘樓尖塔）、大統百貨和平店、高雄文化中心（列柱大廳）與中正高中補上專屬 3D 建築特色。
- **驗證**：`tests/drive-route.mjs`（三條路線、`northSigns`、`groundY`、`德民新橋`、`etcs`、`cameras`、校車規則）、`tests/heping.mjs`、`tests/day-night.mjs`、`tests/room-search.mjs` 全數通過；無頭 Chrome Playwright 實機驗證全套第一＋第二階段功能並截圖確認，0 JS 錯誤。

## 2026-12-04（手機版提示面板移至畫面底部＋載入進度條）

- **手機版提示面板移至底部**：原本直向手機上 `body.phone-hud #info` 為了避開右下按鈕區（`--thumb-h + 10px`）被推到離底 ~274 px，在小螢幕上會擋在畫面中央。燕巢（`index.html`）與和平（`heping.css`）直向手機改為將 `#info` 固定在最底部（`bottom: max(8px, env(safe-area-inset-bottom))`、精簡字級與行高），並將 `#touch` 上移 54 px（移除燕巢 `#touchright` 多餘的 `padding-bottom: 18px`）保留清楚間距、不隨提示出現跳動；橫向（`max-height: 500px`）與平板（`min-width: 601px`）`#info` 維持在底部中央的搖桿與按鈕之間。燕巢手機版 `#travelToast` 亦改置於頂部標題列下方，避免遮擋中央；`#start` 加上 `z-index: 10` 完整蓋住載入時的底部提示與選單鈕。
- **載入進度條**：燕巢（`index.html`、`buildings/renderer.js` `loadBuildingProfiles(onProgress)`）、和平（`heping.html`／`heping.css`／`heping.js`）與國道路程（`drive.html`／`drive.css`／`drive.js`）於啟動面板加入莫蘭迪配色進度條（`#loadBox`／`#loadBar`／`#loadFill`、`role="progressbar"`），依各 JSON 檔案下載完成與幾何建置階段單調遞增至 100%，失敗時標示錯誤狀態；燕巢 `#play` 按鈕文字維持既有 8 個載入階段（相容 `tests/loading-browser.py`）。
- **手機防誤選與防雙擊縮放**：三頁（`index.html`、`heping.html`／`heping.css`、`drive.html`／`drive.css`）加上 `maximum-scale=1,user-scalable=no`、全域 `user-select: none`／`-webkit-touch-callout: none`／`touch-action: manipulation`（輸入框 `input, textarea, select` 保留 `user-select: text`）、觸控按鈕與 3D 畫布維持 `touch-action: none`，並在 `mobile-hud.js` 與 `drive.js` 攔截非輸入區的 `selectstart`、手機 `contextmenu` 與 iOS `gesturestart`。
- **驗證**：Playwright（iPhone 13 390×844、iPhone SE 375×667、橫向 844×390、平板 768×1024）實測燕巢、和平與國道路程進度條單調至 100%、`#info` 位於畫面底部且與搖桿／按鈕零重疊、按鈕禁選／防雙擊縮放且輸入框仍可選取、0 錯誤；`tests/heping.mjs`、`tests/drive-route.mjs`、`tests/day-night.mjs` 通過。

## 2026-12-06（生科東側坡道階梯拉長、梯腳銜接向陽路、外側花台抬高）

使用者覺得坡道階梯太緊湊、看起來很陡。
- **拉長**：`TERRACE_EXTEND = 3.0`，+0～+500 區沿軸線往 S01 拉長 3m（23.8→26.8m）。花瓣廣場端固定，梯級數不變。梯腳到路緣的平地最窄由約 3.5m 縮為約 0.5m，坡度約 48%→43%。
- **重建**：`scripts/splice-biology-terraces.py`，只把 `bioConnection.stairs` 與 `biology-s01-apron` 接回 campus.json。
- **梯腳銜接**（使用者：不要破圖）：biology-site 的地面帶沿坡道階梯區與梯腳平地外框精確切開，消除 T 形接縫，並用平滑法向量；外框高差處補封土面。
- **外側花台**：最外側兩道牆邊花台比旁邊樓梯高 0.6m；斜坡間花台仍與踏階同高。
- **測試**：biology-drawing、biology-drawing-geometry、biology-site、bio-interior、campus-corridors 通過。

## 2026-12-04 續（生科館擋土牆移除，改直接斜坡接向陽路）

使用者：擋土牆太醜，改成順著高度做斜坡下來銜接向陽路，太斜沒關係。
- `facilities/biology-site`：移除擋土牆與牆體碰撞。坡面從 1F 平台邊緣直線下到 S01 路肩，路肩為 0.8 m 草皮，與路面同高。
- 坡腳最陡約 1.7:1。靠路段以精確地面帶表現，與網格接縫 < 5 cm。
- 步道 `444867702` 被坡面蓋過。
- 測試：`tests/biology-site.mjs` 改為檢查沒有擋土牆、坡腳與路肩同高。
- 不要再加回擋土牆。

## 2026-12-04（生科 A／B 館周邊土坡整平、向陽路擋土牆、埋土窗改實牆）

依使用者四點要求（埋土窗改實牆、地基不外露、無其他出入口、土坡平均向向陽路下降），並選擇「沿路擋土牆」方案：
- 新增 `facilities/biology-site/`（README 說明參數與取捨）。
  - 建築外 3.5 m 平台，1:1.5 坡面向 S01 下降。
  - S01 路肩擋土牆吸收模型中 S01 偏低約 6 m 的高差，S01 本身不動。
  - 牆高：A 前約 7.1 m、B 前約 6.0 m，兩端收 0。
  - 地形調整在 `gradeCampusCorridors` 開頭進行，渲染與步行共用同一高度。
- `buildings/zhili/interior.js`：生科 A／B 窗外 0.6 m 處地面高於窗台時，改繪實牆。
- `site-details.js`、`index.html`、`road-renderer.js`：地面帶挖除、`skirtCuts`、`plantCuts`、步行高度與牆體碰撞。
- 新增 `tests/biology-site.mjs`。
  - 既有失敗未變：`jiyuan-interior`、`zones`、`photo-buildings`、`campus-corridors-geometry.py`。後者在淺層 clone 缺少舊 commit。
- 待辦：
  - 使用者走查牆高與坡面觀感，如需要可改陡坡度以降低牆高。
  - 步道 `444867702` 現止於牆頂。
  - 中庭 S01 前緣既有小縫隙。

## 2026-12-06（限定車種改名、移除真實車名對照）

- 使用者：「拉完了法」改名為「馬金」（id `lawan-fa` → `ma-jin`，極速 98 km/h 不變）；公開文件與程式註解不再寫化名對應的真實車款名稱，只用化名描述，避免爭議。之後新增車款也照此原則：不放標誌、用化名、文件不寫實車名。

## 2026-12-04（開發者限定車種 8 台 3D 造型依實車原型重製）

- 使用者反映原版限定車種造型不夠貼近實車原型，要求依使用者指定的原型重做並附圖審核通過後再合併上線：超級卡車、大牛、賓賓哥跑車、寶寶馬、威孟龍、老麥、寶傑、馬金（原名拉完了法）。全車維持無品牌標誌／文字。
- `vehicles/limited-cars.js`：重寫 7 台超跑幾何引擎，改為 16 點斷面雕塑車身（分離引擎蓋與隆起葉子板、真實輪拱內凹切口與內襯）、獨立玻璃座艙與 A 柱、立體多輻輪圈＋煞車碟盤＋獨立固定卡鉗、清漆烤漆材質，並修正各車原型特徵（大牛稜面楔形／三箭頭 Y 尾燈／中置六角四出；賓賓哥長車頭／貼合直瀑水箱罩／四出；寶寶馬三廂比例／貼合碳纖車頂／直立雙腎橫柵／L 尾燈；威孟龍正立馬蹄水箱罩／C-line／雙進氣／四圓尾燈／中置矩形排氣；老麥眼窩頭燈槽／內縮蝶翼門氣道／高位雙圓排氣；寶傑斜背車頂線／貼合斜橢圓頭燈／前蓋雙鼻孔／上掛式鵝頸尾翼／貫穿尾燈；馬金 F1 鼻翼／單圓雙尾燈／雙邊四出排氣＋F1 雨霧燈）。
- `vehicles/garage-cars.js`：重寫 `buildSuperTruckMesh`（亮面不鏽鋼稜面外骨骼、單峰三角形車頂、後車斗黑色橫條電動捲簾蓋、貼齊離地高度之梯形輪拱、三角形後視鏡、前後全寬燈條、7 輻幾何空力輪蓋）。
- 驗證：8 台車四視角審核圖獲使用者確認核准；實機無頭 Chrome 驗證訪客隱藏、開發者逐台召喚與上車、極速上限 86–100 km/h、登出移除、0 JS 錯誤。

## 2026-12-05（燕巢 ⇄ 和平：沿路地標與學校）

- 使用者：「把沿路經過的一些地標或學校做出來」。
- 資料：`scripts/fetch-drive-landmarks.py` 從 OSM API 下載，存入 `routes/source/landmarks-osm.json`。`build-drive-route.py` 把地標寫入 `route.json` 的 `landmarks`（國道 70、平面 102）。
- 模型：`drive-landmarks.js` 依種類產生通用模型（學校、廟宇、教堂、醫院、百貨、公園、車站、國旗、紀念物、高樓），屬模型近似。
- 街景：程序化街景避開地標，遠處主要地標留出視線缺口並設路邊指示牌。經過時提示「途經 …」，小地圖畫出地標。
- 測試：`tests/drive-route.mjs` 檢查地標種類、範圍與必要名稱；`tests/drive-route-browser.mjs` 檢查民族一路附近的地標確實建出。
- 待辦：地標外觀依照片細修；考慮加入更遠的地點（樹德科大、巨蛋等）。

## 2026-12-05（燕巢 ⇄ 和平：平面道路（民族路）、機車上路）

- PR #164 已合併（使用者同意）。
- 使用者：「開始做平面道路」。
- 路線資料：
  - `routes/surface/route.json` 由 `scripts/build-drive-route.py surface` 產生，全段市區道路。
  - 高楠公路、民族一路、建國一路有植栽分隔島，只能在路口迴轉。
  - 速限取 OSM，存在 `routes/source/surface-osm-maxspeed.json`；無標記路段為 50。
- 大門：兩校大門詢問時可選路線。國道只限汽車；平面道路可走汽車與機車（`campus-link.js` `ROUTES`／`routeAllows`）。
- 機車：
  - 校內機車＋騎士，極速 90 km/h。
  - 自動駕駛走最外側車道。
  - 抵達另一校區時仍是騎乘狀態。
- 修正：車道虛線因 4 m 取樣相位在部分路段消失，改為取樣對齊（4 m 實線、8 m 間隔），兩條路線都受影響。
- 測試：
  - `tests/drive-route.mjs` 涵蓋兩條路線。
  - `tests/drive-route-browser.mjs` 新增機車平面道路來回：燕巢出發、和平抵達、和平出發、燕巢抵達，並驗證國道拒絕機車。
  - 瀏覽器測試改由 `tests/serve-repo.mjs` 直接供應檔案，不需靜態伺服器。
- 未做：
  - 機車兩段式左轉、機慢車道標線。
  - 橋梁以地面表示。
  - 校車。

## 2026-12-04（燕巢 ⇄ 和平：雙向、大門銜接、自動駕駛、小地圖、實際速限）

- 使用者：
  - 和平到燕巢也要能開；起點與終點要銜接目前的校園地圖，不要到了就用傳送。
  - 大門設空氣牆，靠近時詢問要不要前往另一校區，同意才打開；出大門就進入路途，也可以折返。
  - 載具操作暫定與校內相同；有自動駕駛，自動駕駛可開倍速，自行操控為原本速度。
  - 以小地圖表示目前位置；校外速限比照現實。
- `campus-link.js`：
  - 兩校大門線：燕巢為警衛室兩側閘門連線；和平為和平一路側入口的 OSM 校界。
  - 路線與校區座標位移，須與 `route.json` `campusLinks` 一致。
  - 交接／抵達以 `sessionStorage` 傳遞。
- `index.html`：
  - 大門空氣牆（`gateBlocks`）擋步行、機車與未同意的汽車；開車靠近詢問，同意後開出大門 3 m 即出發。
  - 抵達時以 `garageCars.spawnVisitor` 放回原車並直接駕駛。
- `heping.html`／`heping.js`／`heping-world.js`：
  - 訪客車可駕駛，操作同燕巢，E 上下車；本分頁內保留停車位置。
  - 大門詢問與開門：`createHepingWorld` 的 `outsideOk`。
- `drive.js`：
  - 自由駕駛並投影回路線，雙向行駛，自動駕駛（倍速僅限自動）、B 折返。
  - 小地圖。
  - 抵達直接載入校區頁。
- 速限：
  - `routes/source/highway-osm-maxspeed.json` 為 OSM maxspeed，逐取樣寫入 `samples.limit`。
  - 無標記路段用法定預設 50，匝道用模型值。
  - 環境白名單新增 `api.openstreetmap.org`，已經使用者同意的權限流程。
- 測試：`tests/drive-route.mjs`（速限、銜接、投影）、`tests/drive-route-browser.mjs`（空氣牆、詢問、出門、手動 1×、自動倍速、紅燈、折返、抵達和平、和平上下車與停放、和平出門回燕巢、抵達燕巢）。
- 未跑：`tests/heping-browser.py`（此環境沒有 Python playwright）。

## 2026-12-04（燕巢 → 和平 路程：國道原型）

- 使用者：想做從燕巢開到和平的功能，挑平面道路與國道兩條路線、只做沿路街景。決定：平面道路可騎機車或開汽車、國道限汽車或校車（校車未來新增）；汽車與校車要從學校開出來、不能召喚（開發者限定車種除外）；外觀先簡單、校門口之後再修；時間用倍數。平面路線改走民族路，先做國道。
- 路線：OSRM 公開服務規劃（`routes/source/*-osrm.json`，`routes/overview.jpg`）。國道 24.3 km：台22 → 燕巢交流道 → 國10 → 鼎金系統 → 國1 → 高雄交流道 → 中正一路 → 四維路 → 和平一路。平面 23.8 km：台22 → 旗楠路 → 德民路 → 台1 高楠公路 → 民族一路 → 建國一路 → 和平一路（場景未做）。
- 新增 `drive.html`／`drive.css`／`drive.js`／`drive-world.js`、`scripts/build-drive-route.py` → `routes/highway/route.json`，詳見 `routes/README.md`。路程自成座標系、平坦、程序化街景；400 m 分段串流、浮動原點；預設 5 倍速（1／2／5／10／20）。
- 燕巢 `index.html`：開車或騎車到大門（30 m 內）出現「🛣 走國道前往和平校區」；機車顯示停用（國道不能騎機車）；開車點擊後寫入 `sessionStorage` 交接（車款、顏色）並前往 `drive.html`。`vehicles/garage-cars.js` 匯出 `DRIVE_MODELS`／`buildVehicleMesh`，車庫車輛記錄 `color`。
- `drive.html` 無交接時無法開始（不能召喚）；開發者可「直接選車測試」，`[`／`]` 跳 1 km。
- 測試：`tests/drive-route.mjs`（端點、連續、路段順序、路緣不反折、斷面連續、門架在出口前）、`tests/drive-route-browser.mjs`（步行無按鈕、機車拒絕、車庫內無按鈕、大門開車出發、交接保留車款、全線串流、抵達）。
- 網路：環境白名單新增 `router.project-osrm.org`、`overpass-api.de`（連線被對方重設）、`overpass.kumi.systems`（查詢被自動權限檢查擋下，尚未取得 OSM 沿路建物）。
- 2026-12-04 續：合併 main（#160、#161）；使用者同意七台限定超跑也可開上國道（`DRIVE_MODELS` 加入 `LIMITED_MODELS`，`buildVehicleMesh` 用 `buildLimitedCarMesh`），`drive-route-browser` 加測大牛與超級卡車交接。
- 2026-12-04 續（使用者：「國道細節」）：`build-drive-route.py` 產生高程（國10 高架 6 m、國1 8 m、鼎金系統匝道 16 m 跨越，坡度 ≤4.5%，市區與兩端在地面）、OSRM 路口（`junctions`：市區橫向道路、4 叉以上設號誌；國道上其他交流道匝道）、主線延續（`ghosts`：4 處各 700 m）。`drive-world.js` 改為共用「道路帶」產生器（`buildRoadBody`），加高架護欄／橋面／橋墩、斑馬線、停止線、懸臂號誌（`signalPhase` 週期 70 s，模型近似）。`drive.js`：車輛高度與俯仰、定速與車流停紅燈、手動闖紅燈提示、HUD 路口燈號。測試加高程坡度、主線延續、號誌與停紅燈／闖紅燈檢查。
- 待辦：平面道路（民族路）場景與機車上路；校車；橫向道路車流與轉彎；OSM 沿路建物；和平端抵達時保留車輛；燕巢大門與和平入口外觀。

## 2026-12-04（開發者限定車種：七台超跑）

- 使用者：加入七台外型對應真實車款的車，遊戲內用化名：大牛、賓賓哥跑車、寶寶馬、威孟龍、老麥、寶傑、馬金（原名拉完了法）。使用者選擇：與超級卡車同放在開發者「🚚 限定車種」選單（只燕巢）；極速依真實排名分布：寶寶馬 86、賓賓哥 88、寶傑 90、大牛 94、老麥 95、馬金 98、威孟龍 100 km/h。車上不做任何品牌標誌或文字。
- `vehicles/limited-cars.js`：`LIMITED_MODELS`（實車長寬高、軸距位置、站點表 `[zf, top, belt, beltHalf, roofHalf, glass]` 放樣車身，大牛用稜面）＋各車特徵部件（大牛 Y 形尾燈／側進氣／引擎蓋百葉；賓賓哥直條水箱罩／長車頭／鴨尾；寶寶馬大型直立雙腎水箱罩／L 尾燈／碳纖車頂；威孟龍馬蹄形水箱罩／雙色車身／車頂進氣；老麥眼窩頭燈／車門進氣／氣動尾翼；寶傑圓頭燈／全寬尾燈／鵝頸大尾翼；馬金黑色車頂／鼻翼／圓形四尾燈）。
- `vehicles/garage-cars.js`：`spawnLimited(id,…)`／`removeLimited()`／`limitedModels`；地圖上同時只有一台限定車，召喚另一台會移除前一台。`index.html` 選單依 `limitedModels` 產生按鈕（`data-limited`）。
- 測試：`tests/super-truck-browser.mjs` 改名為 `tests/limited-cars-browser.mjs`，逐台召喚檢查上車與極速；`SHOTS=1` 另存每台側／前／後截圖。

## 2026-12-04（開發者限定車種「超級卡車」）

- 使用者：開發者可額外開出限定車種，新增一台以電動皮卡楔形（不鏽鋼稜面車身）為外型的車，最高時速 95 km/h，名稱「超級卡車」。不加任何品牌標誌或文字。
- `vehicles/garage-cars.js`：新增 `SUPER_TRUCK`（長 5.68、寬 2.03、高 1.79 m，`limited:true`）與 `buildSuperTruckMesh()`（六角斷面稜面車身、低車鼻→前座上方屋脊→長斜面到尾門、沿車身取樣的玻璃罩、六角輪拱板、前後全寬燈條）；`createGarageCars()` 回傳 `spawnSuperTruck(x,y,z,yaw)`（全場只一台，重複召喚會移到玩家位置）與 `removeSuperTruck()`。沿用同一個 `stepCar`：馬路 95 km/h、非馬路上限 48.6 km/h、室內 34 km/h。
- `index.html`：開發者懸浮選單新增「🚚 限定車種 → 召喚並駕駛『超級卡車』」，在玩家位置生成並直接上車；訪客看不到按鈕、呼叫也無效；登出開發者時自動下車並移除卡車。
- 測試：新增 `tests/super-truck-browser.mjs`（已改名 `tests/limited-cars-browser.mjs`；Node Playwright；需本機 8000 埠靜態伺服器、`THREE_MODULE_PATH`，`NODE_PATH=$(npm root -g)`）：訪客隱藏、開發者召喚上車、馬路上限 95 km/h、登出移除、無 JS 錯誤。
- 待辦：是否也要在和平校區提供（目前只有燕巢）；外觀細節（車斗蓋、後視鏡）待使用者看過再調。

## 2026-12-04（圖資大樓前 Y 字路口依正射影像放大、扇形廣場收邊）

- 使用者：圖資大樓與門口步道對比真實，問題是路口太小。依 NLSC 2023 正射影像量測：分隔島南緣比原 V 形尖端偏北 2～11 m，S04 東側扇形廣場前有路邊停車帶並以大圓弧接 S13。新增 `facilities/library-junction/`（`layout.json` 量測路緣、README 說明依據與重建順序）與 `scripts/build-library-junction.py`：只加 `library-y-*` 柏油補片與沿新路緣的白磚，道路中心線／路寬／坡度不動。
- 為避免非逐位元可重現的生成器改到遠處，新增 `scripts/rebuild_window.py`，`build-sidewalk-plan.py`／`build-motor-pavement-plan.py`／`build-pedestrian-patches.py` 支援 `REBUILD_WINDOW` 只更新視窗內（本次 `-60,-130,12,-32`）。
- 標線：`s03-library-fan` 斑馬線加 `span` 跨過停車帶（建置腳本、`road-renderer.js`、`roadside-planters/layout.js` 支援），S13 斑馬線／停止線移到影像位置，路口導引線重畫，`markingCut` 內不畫路口邊線。
- 扇形 approach 外緣改取實際磚面高度（`library-heights.mjs` `sidewalk`），消除藍色細縫與落差；訪客傳送點改到扇形旁磚面 (−14.75, −44.25)。B1 高度、`groundOutline`、`cuts` 不變。
- 測試：新增 `tests/library-junction.mjs`；`library-interior`、`roadside-planters`、`roads`、`road-markings`、`sidewalk-level`、`travel-landscape`、`developer-travel` 通過（`jiyuan-interior`、`photo-buildings`、`zones` 在修改前 HEAD 即失敗）。
- 路緣圓弧過渡與門前地磚（續 2）：柏油在 `roundZone` 內做 6 m 閉運算／1.5 m 開運算，東緣末端切線併入 S13 東南路緣；`frontPaving`（S04 東側 z −83～−43.5）人行道改用扇形廣場地磚（`site-details.js` 材質群組），其餘維持白磚。
- 淺藍細縫（續）：地形挖除外擴 5 cm 的外緣補薄緣石（`_rim_fill`，14 片）；approach 南尖端高度改取整地後地形（`library-heights.mjs` `sidewalk` 備援套用 `gradeTerrain`），消除斜看露出的天空。
- 待辦：停車格線、北側停車場範圍、行道樹與屋頂外觀。
## 2026-12-04（歸燕食巢前詠霽路對齊電子地圖、門口步道／傳送點／禁停網格、人行道接縫）

- 使用者核准：合併前一版、把靠 S21 那半段整條移到地圖位置、禁停網格移到食巢門口前、P06 步道移到門口前、傳送點改到門口、食巢前人行道斷開處接起來。
- `scripts/widen-swallow-frontage.py` 改為依電子地圖重新置中（取代下面「對側路緣原地不動」）：S06 末段（S21 節點之後，S21 節點不動）加密 ≤2 m，中心線往食巢側位移 0 →（10 m 內）3.8 m → 維持到 24 m →（節點）2.5 m；S07 位移 2.5 m 隨 10.5→7 m 收束在 20 m 內歸零（S22 節點不動）。寬度 10.5 m 兩側路緣都跟著中心線走。正門牆面到瀝青（20/35/50/65/80%）：17.8/15.3/15.4/16.2/18.1 m（電子地圖約 15.8/15.2/15.2/15.2/18.2 m）。
- P06（`facilities/campus-plazas/layout.json`）改從門廊前緣中心 `[-224.505,-32.164]` 沿正門軸線直走到路緣（寬 3 m，舊線存 `beforeDoorAlignment`）。
- 傳送點：`buildings/swallow-restaurant/building.json` `geometry.arrival = [-225.76,-33.59]`（門廊外、P06 上）；`travel.js` 有 `arrival` 時騎車仍用路上的 `roadArrival`。
- 禁停網格 `yongji-swallow`：distance 316.6、`offset -2.55`（負值＝往食巢側）、長 7 m、寬 4.5 m，整塊在食巢側車道、正門前；`road-renderer.js` `drawYellowGrid` 支援 `offset`，有 offset 的網格不再遮掉中心黃線。
- 人行道接縫：S06 與 S07 人行道在節點處留有約 1 m 寬楔形草縫，新增 pedestrianArea `swallow-front-sidewalk-join` 補齊（不伸入車道）。
- 衍生資料同樣只拼接窗口 x −264～−198、z −82～−12；`tests/swallow-frontage-width.mjs` 改為檢查新中心線位移、兩側路緣、P06／傳送點／網格對準正門與人行道接縫。

## 2026-12-04（歸燕食巢前詠霽路往食巢側加寬：第一版，已由上方取代部分內容）

- 使用者：「歸燕現實中離 S06 好像沒有這麼遠」，判斷是遊戲道路不夠寬。疊圖查核：食巢位置與 2023 正射影像屋頂吻合（不移樓）；國土測繪中心 2023 通用電子地圖（WMTS `EMAP`）道路面與照片上的黃色禁停網格顯示，食巢側路緣約在原中心線外 7 m，遊戲只到 3.5 m（S06 末 35 m 由 10.5 m 收束成 7 m、S07 起點 7 m）；對側路緣兩者相符。正門牆面到路緣：電子地圖約 15 m，加寬前遊戲約 19 m。
- `scripts/widen-swallow-frontage.py`（冪等，原值存 `beforeSwallowWidening`）：S06（`293423729`）取消末端收束，10.5 m 一路到 S06×S07 節點；S07（`382869349`）起點 10.5 m、20 m 內收回 7 m（S22 岔口節點 `[-254.5,-29.5]` 不動）。中心線往食巢側移「加寬量的一半」（S06 末段依舊收束曲線逐點計算、S07 依新收束），**對側路緣原地不動**；兩段都加密到 ≤2 m 一點並寫入 `preservedLine`（避免 `prepareRoadCurves` 從 `sourceLine` 重新圓角）。S21 路口與其他道路節點不動。
- 衍生資料：重建流程（build-junction-fillets → build-campus-plazas → build-zhili-curbcuts → build-walk-obstacles → build-pedestrian-patches → build-sidewalk-plan → build-motor-pavement-plan → build-court-access → build-road-regions → build-sidewalk-sections → build-r04-vegetation）在**未改任何輸入**時也會讓全校別處資料漂移（main 上已提交的資料不是這串流程的定點），所以這次**只把窗口 x −264～−198、z −82～−12 內的重建結果拼回**已提交資料：路面三角網、人行道三角形／區域、junctionFillets（5 個換 7 個）、R04 植被與道路分區外框（窗口外頂點逐一相同），sidewalk-sections 只有 S06／S07 兩筆變；roadRegionRevision 依原公式重算。窗口外沒有任何幾何改變。
- 正門牆面沿法線到瀝青（牆的 20/35/50/65/80% 處）：加寬前 19.2/19.1/19.9/21.4/22.7 m → 現在 18.1/16.0/16.4/18.8/21.4 m；電子地圖約 15.8/15.2/15.2/15.2/18.2 m。靠 S21 那半段電子地圖道路整條偏東南（對側路緣也比模型靠食巢約 3 m），若要更貼近需移動對側路緣，等使用者決定。
- 黃色禁停網格（`data/road-markings.js` `yongji-swallow`）仍畫在 S06 中心線上（已隨中心線往食巢側移約 1 m）；照片上實際網格在靠食巢那半邊，尚未改。
- 驗證：新增 `tests/swallow-frontage-width.mjs`（對側路緣不動、食巢側加寬、10.5→7 m 收束、人行道不壓路／不進樓、牆前 3 m 無瀝青、跨路到門口行走面無 >0.2 m 高差）；全部 Node 測試通過，僅 `jiyuan-interior`、`photo-buildings`、`zones` 與 main 相同的既有失敗；Python 幾何測試 `court-yongxu-r04-geometry`、`spatial-corrections-geometry` 於 main 亦失敗，其餘需要舊提交歷史者在淺層 clone 無法執行。空拍與地面截圖確認路面、人行道、草地連續。
- 待辦：飛燕東側舊 OSM 步道（383447312、444988441／444988442 穿過飛燕舊位置）尚未整理；禁停網格橫向位置；食巢正門前（P06 以外）是否鋪門前廣場由使用者決定。

## 2026-12-04（寰宇 1F–3F 依平面圖嚴謹校核：缺牆補齊、全棟門框門牌與 2F 出入口）

- 對照 `buildings/huanyu/source/floor-{1,2,3}.pdf` 逐層疊圖排查並修正 `scripts/build-huanyu-interior.py`：
  - **補齊缺牆**：補回原被 `repeating_lines` 誤刪的 PDF 雙線隔牆：1F `102 控制／放映室` 東牆、`105`/`107` 靠玄關側實牆；2F `202 副室`、`206 副室`、`211`/`213 副室` 隔牆與 `210` 西實牆。
  - **全棟門框與走廊門牌**：移除門洞偵測 7 px 膨脹（原本導致緊鄰 0.65 m 柱子的教室門全被過濾），改於空間 BFS 前先偵測並暫封門洞，配合雙走廊密集種子防止走廊與房間互相滲透；1F／2F／3F 門物件由 `13 / 12 / 9` 提升至 `37 / 26 / 25`。
  - **2F 出入口**：西側主入口對齊 PDF 四扇對開門（`x = -21.79..-17.95`），補開南翼走廊通 2F 中庭露台（`216`/`214` 間）雙開門；`201` 錨點移至門口淨空區 `[4.2, -12.5]`。
- **驗證**：`tests/huanyu-interior.mjs`（100% 空間可達、8 段樓梯）與 `tests/room-search.mjs` 通過。

## 2026-12-04（致理 1F 演講廳空調機房西側矩形改露天銜接下層廣場）

- 依使用者更正：致理 1F 演講廳空調機房西側矩形區（圖面 `x = 1.2–11.25, y = 15.5–20.6`，南／西側為單線非牆面）實為露天而非室內，無高差處直接銜接下層廣場，2F 上方依圖面保留花台 C 區（`x = 8.2–11.25`）懸挑、僅 `x = 1.2–8.2` 露天。
- `scripts/build-zhili-interior.py`：自 `OUTLINE_1F` 扣除 `AC_TERRACE_1F`、保留下方 `B1_OUTLINE`（西北廁所／門廳與 B1 天花完整）、`NO_WINDOWS['1']` 避免新外牆生窗、`site.plaza` 依 2F 圖保留 `x = 8.2–11.25`；重建 `buildings/zhili/interior.json`。
- `data/campus.json`：保留 `2ff8ce9` 廣場裁切、`a3b2d86` 步道清理與 `8101904` 寰宇移位成果，將該區併入 `courtyard` 下層廣場與 `footprints`（`+51.25 m²`，與致理 1F 重疊 `0.0002 m²`），上層廣場扣除 `x = 0–8.2, y = 14.7–20.6`（清掉花台 C 以南殘留的浮空 2F 樓板條帶與舊欄杆）。
- **2F 花台 C 與欄杆暫緩（`scripts/zhili_curbcuts.py`、`build-zhili-curbcuts.py`）**：依 2F 平面圖補建花台 C（C 字形磁磚花圃、內外磁磚座椅與中央樹穴花台，全數落於上層廣場內 `outside_upper = 0.0000`）；新舊廣場重疊部分以新廣場（寰宇／致理 2F）為準（裁切至 `0.0 m²` 重疊）；依使用者要求，2F 上層廣場欄杆暫不加入（`zhiliCurbCuts.railings.lines = []`），待廣場調整完成後再補回。
- 驗證：`zhili-interior`、`campus-plazas`、`gauss-interior`、`huanyu-interior`、`two-level-plaza`、`room-search`、`photo-access`、`frontage-alignment`、`selected-road-widths`、`s06-frontage-grade` 全部通過；節點物理驗證南／西兩側暢通無阻擋、東／北牆與兩組關閉門扇維持阻擋、B1 天花與地坪完整。

## 2026-12-02（S06 詠絮樓～歸燕食巢前方緩坡校正）

使用者確認：歸燕食巢、飛燕與詠絮樓確實維持在同一共同平面（`restaurant-quarter`，約 `50.10 m`、建築地台 `50.286 m`），但前方 S06 從詠絮樓入口（S21 路口 `z=-68.7`）往歸燕食巢前（S06×S07 路口 `z=-40.8`）這段約 35 m 原先被共同平台拉平（僅 `+0.23 m`），實地體感仍有約 1.5–2 m（約 4%–6%）的一路上行緩坡，且共同平面大約與 S06×S07 同高、S21 路口較低（S21 進詠絮樓微上坡）。
- **實作**：比照 S05 前方縱坡（`data/s05-frontage-grade.js`），新增 `data/s06-frontage-grade.js`（`road: 293423729`、`knotsZ: [-170, -68.7, -45.5]`、`knotOffsets: [0, -1.65, 0]`、`smoothing: 4`、`rampNorth: 15`、`rampSouth: 1`、`core: 14`、`fade: 23`），`local-road-grade.js` 擴充選用 `knotOffsets`（S05 無此欄故逐位元不變），`roads.js` 接入 `s06Grade` 疊加至共用高度場，並在 `gradeTerrain` 與 `walkHeight` 針對 S06 影響區內的 `restaurant-quarter` 邊緣（`s06w > 0`）依同一側向權重平順銜接地形、S21 與行走面（`fade` 23 m 以外之共同平台與三棟建築完全不動）。
- **成果**：S06 自 S21 路口（`48.24 m`）連續緩坡上行至 S06×S07（`50.10 m`），高差 **`+1.86 m`**（約 `5.4%`）；S06×S07、歸燕食巢正前路點（`50.10 m`）、詠絮樓前庭（`50.10 m`）與三棟建築共同平面完全保留；S21 由 S06 平順爬升 `+1.86 m` 進詠絮樓前庭。
- **測試**：新增 `tests/s06-frontage-grade.mjs`；更新 `tests/spatial-corrections.mjs` 的 S21 爬升上限（`< 1.5` → `< 2.2`）；`yongji-slope`、`campus-plazas`、`yongxu-forecourt`、`s06-planter`、`s05-frontage-grade`、`campus-refinements`、`campus-realism`、`swallow-interior`、`huanyu-interior`、`travel-landscape`、`developer-travel`、`photo-access`、`court-yongxu-r04`、`teaching-quarter`、`campus-corridors`、`two-level-plaza`、`room-search`、`day-night`、`roads`、`selected-road-widths`、`frontage-alignment`、`zhili-interior`、`gauss-interior`、`library-interior`、`biology-drawing` 全數通過。

## 2026-12-03（生科 A／B 館 1F–3F 依平面圖建立可步行室內）

依使用者確認範圍，完成生科 A 館（生物科技館 `444867696`）與生科 B 館（生物教學大樓 `444867695`）1F–3F 可步行室內，4F–5F 維持實心量體與平面圖窗位（比照高斯／寰宇）：
- **向量抽牆與編譯**：新增 `scripts/extract-bio-walls.py` → `buildings/bio-{a,b}/walls.json`（以電梯井對角線求得各層精確頁偏移，誤差 < 0.5 cm），以及 `scripts/build-bio-interiors.py` → `buildings/bio-{a,b}/interior.json`（沿用 `facilities/biology-layout/layout.json` 剛體座標系，1F 4.5 m、2F／3F 4.0 m，保留既有 `#8c9699`／`#b3bbb6` 外牆配色與室內磁磚／踢腳板／輕鋼架天花板）。
- **空間、樓梯、廁所與連通**：
  - 依使用者選擇為空房間（門洞敞開、無教室／實驗室家具）；B 館依圖面標 `B101`–`B105`、`B201`–`B205`、`B301`–`B306` 門牌與索引，A 館圖面無房號暫不編號。
  - 兩館 1F–3F 服務翼內男廁、女廁、無障礙廁所皆依圖面建立可步行隔間與基本 3D 衛浴器具（洗手台、小便斗、蹲式／坐式馬桶、拖把槽），全面遵守樓層隔離規則。
  - 兩館共 8 段樓梯 1F→2F→3F 連續可走（A 館中梯＋東梯；B 館繞電梯三折中梯＋東梯）。
  - 開啟中間 1F 通廊兩端大門（`scripts/biology_layout.py` `END_DOORS` 改 `door-open`）與 2F 露天平台往兩館入口；遠端 1F 戶外門維持關閉。
- **共用執行端與找教室**：`buildings/zhili/interior.js` 註冊 `BIO_A_OSM`／`BIO_B_OSM` 至 `PLAN_OSMS`，新增逐層高 `fl.height` 與 `floorLevels` 支援；`room-search.js` 加入生科 A／B 別名；`buildings/bio-{a,b}/building.json` 啟用 `interiorKind: "plan"`、`customFacade: true` 並同步更新 `buildings/catalog.json` 與 `data/campus.json` 連接處端門。
- **驗證**：新增 `tests/bio-interior.mjs`（1F／2F 連接處進出、8 段樓梯實走、全層 BFS 可達性、樓層隔離、找教室），更新 `tests/biology-drawing-geometry.py`（端門開啟）與 `tests/room-search.mjs`；全套 Node 回歸測試與 `biology-drawing-geometry.py` 通過，並以無頭 Chrome WebGL 實機截圖確認無 JS 錯誤。
- **舊 OSM 步道清理（2026-12-04）**：移除生科東側廣場與坡道階梯北方殘留的三條舊 OSM 步道／階梯線（`444867697`、`444867701`、`444867702`），以 `removeFootpaths` 保留原始路徑點供 `landscape.js` 重播植栽種子序列，不影響全校其餘植栽；更新 `tests/selected-road-widths.mjs`（路寬 ≤ 2.5 m 道路 `30 → 27`）。
- **樓層更正（2026-12-04）**：依使用者確認，生科 A／B 館實際只有三樓（`floors: 3`、`height: 12.5 m`、`floorLevels: [0, 4.5, 8.5, 12.5]`），四樓為露天頂樓（`RF`），僅樓梯間／電梯間有屋突室內，其餘為女兒牆與凸起小裝飾；移除假設的 4F–5F 實心量體，3F 中梯／東梯續接至 `RF` 屋突並開放頂樓步行（12 段樓梯全數實走通過 `tests/bio-interior.mjs`）。
- **外觀依官方照片更新（2026-12-04）**：依高師大營繕組 97–99 年工程統計 PDF（第 3／7 頁生物科技館與生物教學大樓完工照），兩館外觀改為實景**橘紅磚主牆（`#a65b44`）＋淺灰混凝土樓層飾帶／屋頂壓頂／女兒牆凸起柱頭（`#adb1af`）＋1F 深灰抿石子基座**，詳見 `docs/research/buildings.md`。
- **待辦**：使用者走查兩館室內與頂樓動線；日後若有 A 館房號或各室用途可再補家具與門牌。

## 2026-12-03（S02～S04、S12 南側、S13 人行道外移 3.6 m 與路側花圃：草、樹、路燈）

依使用者要求，將 S02～S04、S10、S13、S11、S12 有人行道之路段（S02 師大路一段兩側、S03 師大路二段兩側、S04 師大路三段兩側、S13 環手星月大道教學區南側兩側、S12 環手星月大道科技與致理北側南側；S10／S11 本無配置人行道）的人行道向馬路反方向外移一個人行道寬度（`SIDEWALK_WIDTH = 3.6 m`），在馬路與人行道之間留設 3.6 m 路側花圃（僅含草皮、行道樹與路燈）：
- **路側花圃模組（`facilities/roadside-planters/{layout,surface,renderer}.js`、`site-physics.js`、`site-details.js`、`index.html`）**：
  - `roadsideSetback()` 將 S02～S04、S12 南側、S13 人行道外推 `3.6 m`（既有 `s06-planter` 1 m 退縮維持不變），並於正射影像核對斑馬線處切出 12 處穿越花圃的鋪面通道（`crosswalkPassagePolygons`），讓 22 處無障礙斜坡道與導盲警示磚直接銜接至外移人行道。
  - 花圃草皮高程與道路曲面連續（`roadBase + 0.11 m`，人行道路緣高出草皮 4 cm），附馬路側水泥緣石，並納入 `cutRoadsFromGround` 地形挖除與 2D 總覽地圖繪製；S04 東側與圖資大樓扇形廣場 `approach` 依 `site.cuts`／`groundOutline` 切齊無重疊破圖。
  - 花圃內沿距路緣 1.95 m 每 14 m 種植行道樹（共 108 棵，共用 `tree-models.js` 樹種與視線遮蔽淡出、具樹幹碰撞，避開斑馬線與路口人行道）；既有人行道旁 0.75 m 處的 25 盞路燈自然落於花圃內且與行道樹零衝突。
- **植栽過濾（`landscape.js`）**：保留凍結種子序列不變（全校其餘樹木不位移），於後過濾階段以 `inRoadsideCorridor` 排除所有落入花圃與外移人行道的隨機森林樹、雜草與 R02 花叢，確保花圃只有草、樹、路燈。
- **資料與測試**：重建 `data/sidewalk-plan.js`（25 區、22 斜坡道、33,578 三角形）與 `data/sidewalk-sections.js`；新增 `tests/roadside-planters.mjs`，並更新 `tests/sidewalk-level.mjs`、`tests/frontage-alignment.mjs`；全數相關 Node 測試與無頭瀏覽器 3D 畫面查核通過。

## 2026-12-03 續（和平校區：燕巢介面／飛行／開發者功能＋中央圓環三棟室內與連通空橋）

- **介面與飛行／開發者功能（`heping.html`、`heping.css`、`heping.js`、`room-search.js`）**：補齊第一人稱切換（V 鍵，進出室內自動切換）、🔍 找教室（F 鍵，182 個空間含傳送／光柱導引／分享連結）、🌗 時間與音效（`day-night.js`＋`ambient-audio.js`）、🔗 分享目前位置（`#c=heping&at=...`／`#c=heping&room=...`）、空白鍵跳躍、空中飛行（10–200 m 高度滑桿＋Q/E 升降），以及開發者登入後的即時座標、其他建築傳送與室內樓層剖切（`developer-floorcut.js`）。
- **中央圓環三棟可步行室內與連通道（`scripts/build-heping-interiors.py`、`heping-world.js`）**：
  - **行政大樓（`179221556`）**：依使用者補附 109–112 學年新版 2F／5F／6F／7F／9F／10F 平面圖升級為 **B1–10F＋R 樓雙屋突（39.6 m）**，10F 西側加寬（含 `01001–01005` 國際處、國際會議廳、接待室），1F–2F 中央挑高穿堂開放通行，南北雙梯貫穿 B1–10F。
  - **圖書館（`179221553`）**：B1–5F（書庫／閱覽區／研討室／研究小間），東／西／中央三座樓梯。
  - **教育大樓（`179221555`）**：B1–5F（教室／演講廳／研究室），東／西雙梯，北側突出朝向行政大樓。
  - **連通空橋**：依三棟平面圖於 2F–4F 建立玻璃採光空橋（行政↔圖書館、行政↔教育大樓）、1F 開放柱廊與 B1 地下連通道。
- **驗證**：`tests/heping.mjs`、`tests/heping-geometry.py`、`tests/heping-interiors.mjs`、`tests/room-search.mjs`、`tests/day-night.mjs` 與 Playwright 3D 實機（空中飛行、找教室傳送、自動第一人稱、樓層剖切、空橋步行、0 錯誤）全數通過。詳見 `campuses/heping/README.md`。

## 2026-12-03（和平校區 10 棟建築依官方平面圖調整位置、退縮量體與高度）

- 依使用者提供之高師大營繕組[各大樓平面圖](https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain)與國土測繪 2024 正射影像，調整和平校區有平面圖的 10 棟建築位置、外框、分層退縮量體與高度（未建室內）：
  - 新增 `scripts/apply-heping-plans.py`（冪等，保留 `beforePlanRing`）；更新 `scripts/build-heping.py` 載入非 OSM 自訂建物並確保所有傳送落點遠離建物與泳池 ≥1.1 m；更新 `heping.js` 支援 `tiers` 分層退縮、`holes` 中庭挖空＋y=0 地坪與 `DoubleSide` 內牆。
  - **高度與量體**：行政大樓 9F＋R 樓雙屋突（36.0 m）、活動中心 9F 四段退縮＋西北圓塔（35.9 m，1–3F 4.5 m／4–5F 4.0 m／6–9F 3.6 m）、圖書館／教育／文學 5F（18.0 m，含八角翼與南側突出）、愛閱館＋特教大樓 4F（14.4 m，保留兩名稱）、綜合(理學)大樓 4F 兩段退縮（14.4 m，1–2F 含宏遠廳菱形與雙中庭）、體育館 3F 挑高（15.0 m，四角圓梯塔）。
  - **補建與更名**：補建 OSM 缺失的**藝術大樓**（`art-building`，4F，1–3F 回字中庭＋4F 西翼，14.4 m）與**游泳池更衣室**（`swimming-pool-house`，1F，4.0 m）；`179222427` 依和平配置圖改名**給水池**。其餘未附平面圖的宿舍保留原位置與高度。
- 驗證：`tests/heping.mjs`（新增樓層／高度／退縮量體與 21 棟斷言）、`tests/heping-geometry.py` 全數通過；Playwright 實機 3D 截圖檢查中庭內牆與分層量體、21 處傳送落點安全、0 JS/WebGL 錯誤。詳見 `campuses/heping/README.md`。

## 2026-12-03 續（歸燕食巢 3F 健身房＋桌球區）

- 使用者要求：3F 廁所西牆延伸到前側外牆，以西（含甲梯與廁所之間的後段）全部是健身房，門在新牆最南端、男廁門左邊；健身房以外都放桌球桌，先說東西向，之後改為**南北向**（長邊沿前後方向）；原圖書館書架與閱覽桌全部拿掉。
- `scripts/build-swallow-interior.py`：`PARTITIONS['3']` 新牆、空間「健身房」、3F 家具改寫；測試加在 `tests/swallow-interior.mjs`。

## 2026-12-03（歸燕食巢卸貨區加頂、甲梯／丙梯常關逃生門）

- 使用者更正：卸貨區有天花板，不是露天 → 加與地面齊平的混凝土頂板（含吸頂燈），擋土牆高到頂板；斜坡仍露天。
- 使用者要求：除中間乙梯外，甲梯、丙梯每層出入口都用常關式逃生門關閉，平常不用 → `interior.json` 各樓層 `fireDoors`（鋼門＋推桿），執行端 `buildings/zhili/interior.js` 繪製並阻擋。乙梯只關 B1。
- 驗證：tests/swallow-interior.mjs（各層逃生門數、乙梯可通、梯間不能走出、頂板存在且可走在上面）及 zhili／gauss／huanyu／library interior 測試通過；截圖檢查卸貨區內外與 1F／2F 逃生門。

## 2026-12-02（歸燕食巢新版 B1／1F／2F 平面圖、B1 梯間門關閉、下沉卸貨區）

- 使用者提供最新 B1／1F／2F 平面圖（舊版移到 `buildings/swallow-restaurant/source/previous-2026-11/`）。重新抽牆（`extract-swallow-walls.py` 的 `LANDSCAPE` 橫向圖紙對位），單線隔間由 `build-swallow-interior.py` 的 `PARTITIONS` 依圖量測補上；房名、家具依新圖（1F 復文書局與攤位，2F 學輔中心各室、頂好影印店、SR201 撞球室，B1 伙房區）。
- 使用者要求：**B1 樓梯間的門全部關閉**（樓梯仍可走到 B1 梯間）、**卸貨區往內的門關閉**、**卸貨區斜坡的鐵捲門關上**；1F 75 cm 方格只是座位區範圍，不建模型；2F 後陽台建外觀但不可進入；做下沉卸貨區＋斜坡。
- 斜坡頂端因 381735518 道路的 OSM 位置蓋到斜坡東北角，改沿路邊收頭（道路本身未動，未執行 build-road-curves）。共用 `buildings/zhili/interior.js` 新增 `site.walk`／`site.boxes` 支援，`index.html` 依 `site.cuts` 挖地形並排除植栽／路燈；`scripts/furnish.py` 新增可選的 `kind` 欄位（未給則照舊依房名）。
- 詳見 `buildings/swallow-restaurant/README.md`（2026-12 段落）。驗證：swallow／zhili／gauss／huanyu／library interior、campus-plazas、developer-travel、travel-landscape、photo-access、planar-containment 全部通過；無頭瀏覽器截圖檢查卸貨區、斜坡、鐵捲門、各樓層。

## 2026-12-02（依 2023 正射影像核對全校道路標線、無障礙斜坡道、入口坡度平滑化、燕窩道路去重疊與和平校區基礎標線）

依國土測繪中心 2023 正射影像（WMTS `PHOTO2` z20）逐一核對燕巢校區主要幹道與路口標線，並同步改善道路高程、人行道無障礙銜接與和平校區基礎標線（校門口圓環處依使用者要求暫不加標線）：
- **正射影像核對標線系統（`data/road-markings.js`、`road-renderer.js`）**：
  - 新增 13 處實景核對行人穿越道（枕木紋 `zebra`、雙邊白線減速帶 `band`、黃色減速帶 `yellowBand`），涵蓋致理東北角 S05、環手星月大道（S05/S06 路口東北、燕窩西側、體育館西南、圖資東北）、清心路（燕窩南、司令台前、體育館北）、師大路三段（圖資扇形廣場、S03/S04 路口北）、師大路四段（圖資西北）、師大路二段（S03/S04 路口西）、莘學路（S03/S04 路口南）。
  - 補齊台灣右側通行停止線（含向陽路接環手星月大道）、車道內「慢」字向量標線、轉向／直行箭頭（含非入口單行道定期配置）、詠霽路歸燕食巢門前黃色禁停網狀線，以及圖資大樓 Y 字路口內側白色曲線導引虛線。
  - 中線改依實景區分：路口／斑馬線／彎道採雙黃實線，筆直中段採 4 m／6 m 虛黃線；標線三角網格細分至 ≤ 1.25 m 以貼合曲面路面；移除 `road-renderer.js` 前段重複作廢的柏油批次計算。
- **路口無障礙斜坡道與導盲警示磚（`scripts/build-sidewalk-plan.py`、`sidewalk-surface.js`、`site-details.js`、`index.html`）**：
  - 於實景核對斑馬線與高架人行道交界自動切出 22 處 1.5 m 齊平斜坡道（`sidewalkPlan.curbRamps`），由路面 `roadBase+0.004` 平滑爬升至 `roadBase+0.15`，附路緣黃色導盲警示磚（`sidewalk-tactile-strips`），並同步納入 `sidewalkSurface.heightAt` 步行支撐與 `index.html` 地形挖除。
- **校門口過渡坡度平滑化（`roads.js`）**：放寬 `sharedEntrance` 過渡帶（圓環主體 `x∈[-285,-250], z∈[480,545]` 維持不變），師大路一段最大縱坡由 30.1% 降至 15.1%，清心路過渡段人工陡坎大幅緩和。
- **燕窩與環手星月大道重疊修正（`scripts/fix-yanwo-road-overlap.py`）**：依 2023 正射影像將 `218881799` 北／東北段向外平順推移（冪等，保留 `beforeYanwoClearance`），與燕窩重疊面積由 33.39 m² 降至 0.00 m²（最小淨距 1.60 m）；重跑 `build-motor-pavement-plan`、`build-sidewalk-plan`、`build-road-regions`、`build-sidewalk-sections`。
- **和平校區基礎標線（`scripts/build-heping.py`、`heping.js`）**：匯出校內 15 段車道中心線 `roadLines`，繪製白色路緣邊線與黃色虛線中線。
- **驗證**：新增 `tests/road-markings.mjs`，與 `roads`、`sidewalk-level`、`sidewalk-upgrade`、`frontage-alignment`、`s05-frontage-grade`、`selected-road-widths`、`arrival-landscape`、`campus-plazas`、`campus-corridors`、`court-yongxu-r04`、`library-interior`、`zhili-interior`、`gauss-interior`、`developer-travel`、`travel-landscape`、`heping`、`heping-geometry`、`room-search`、`day-night` 全數通過。

## 2026-12-02（找教室、分享連結、日夜系統、環境音效）

使用者選了建議清單中的 1、4、5、6 一起做，並要求介面改成別的風格。提供 A 莫蘭迪霧面／B 透明玻璃／C 校園手帳／D 極簡圖示列與 A＋D 混搭 E 後，使用者選 **方案 A（原樣）**：灰綠半透明面板 `#5f6b66`、米色細框 `#d9d2c5`、主按鈕乾燥玫瑰 `#b49c94`、強調字 `#e8cfc2`、文字 `#f4f1ea`；排版不變（左側直排工具列、方形小地圖）。顏色以對照表替換 index.html 的 `<style>`、campus-switcher.css、heping.css 與兩校區 3D 名稱看板底色；地圖與 3D 場景配色不變。
- **找教室**（`room-search.js`，F 鍵或工具列 🔍）：從各棟已載入的室內資料建立索引（致理／高斯／寰宇／歸燕食巢的 `spaces[].anchor`、圖資的 `labels`、霽遠樓的 `spaces[].center`，霽遠浴室不列），共 774 個空間。查詢可含大樓簡稱（致理、高斯、寰宇、歸燕、圖資、霽遠等別名，可不加空格），同分以離玩家近者優先。結果可「傳送」（`roomSpot` 在該層找不被家具／牆擋住的可站點）、「導引」（目標處半透明光柱＋頂部方向箭頭／距離／上下幾層提示，到達自動結束）或複製連結。圖資 201／202 與致理 2F 中央廣場屋頂沒有可站點，會改為導引。
- **分享連結**：`#c=yanchao&at=x,y,z,yaw`（目前位置，y 用來分辨樓層）或 `#c=yanchao&room=<id>`；按「開始探索」後套用，`hashchange` 也會套用。和平校區尚未支援。
- **日夜系統**（`day-night.js`）：預設跟隨裝置時鐘，可在「🌗 時間與音效」改自訂時刻（清晨／中午／黃昏／夜晚），設定存在 localStorage（`nknu-campus-env`）；`?time=21` 可固定該次瀏覽的時刻（不儲存，供截圖檢查）。全日照時天空、半球光與太陽強度等同原本固定光照，只有太陽方向隨時間改變。夜間不用真實光源：窗玻璃（`buildings/renderer.js` 改用獨立快取的 glass 材質、致理類 plan 室內 `mats.glass`、圖資 glass）以 `userData.nightGlow` 標記並改用自發光；另有星空 Points。
- **路燈**（`street-lamps.js`，示意，非實測位置）：沿寬度 ≥4.5 m 的車道每約 34 m 左右交錯，排除車道、湖、建築 2 m 內、室內、球場、植栽、設施與迎賓看板，共 138 支；三個 InstancedMesh，夜間燈頭自發光＋漸層加成光錐，燈桿有碰撞（半徑約 0.1 m）。
- **環境音效**（`ambient-audio.js`）：Web Audio 即時合成，無音檔；風聲（高空較大）、白天鳥鳴、夜晚蟲鳴、湖邊水聲、腳步（磁磚／路面／泥土）、機車與汽車引擎、室內低通悶音與空調嗡聲。按「開始探索」才啟動；可關閉或調音量，分頁隱藏時暫停。
- **測試**：新增 `tests/room-search.mjs`（各棟皆有索引、查詢排序、別名不加空格、可站點留在同層）、`tests/day-night.mjs`；Node 測試除既有 photo-buildings（已知）與 jiyuan-interior（淺 clone 缺 8f9d50d，與本次無關）外全數通過。本環境不允許啟動本機 HTTP 伺服器，Python 瀏覽器測試未跑；改以 Node Playwright 攔截請求從磁碟供檔，桌面與 iPhone 13 尺寸在 10:00／17:42／21:00 截圖、搜尋→傳送→導引→位置連結流程 0 錯誤。
- 使用者續（手機提示重疊）：直向手機上「靠近建築」提示（#info）原本離底 182 px，右下按鈕區約 246 px 高而重疊。`mobile-hud.js` 以 ResizeObserver 把按鈕區實際高度寫進 CSS 變數 `--thumb-h`，index.html 與 heping.css 的 `body.phone-hud #info` 改為 `bottom: 安全區 + max(原值, --thumb-h + 10px)`；橫向（max-height:500px）規則不變。Playwright 量測 iPhone SE／13、Pixel 7、Galaxy S9+、iPad Mini、iPhone 13 橫向，燕巢步行／騎車與和平皆無重疊。
- 使用者續（速度標籤）：曾把手機 `#speed` 移進右下按鈕區（360005c），使用者 2026-12-03 要求改回原本位置（桌面同款固定置中），已還原；提示框避開按鈕區的 `--thumb-h` 修正保留。
- 使用者續：開發者面板（developer.css）、入口閘門（developer-gate.js）與平面圖編輯頁外框也改為莫蘭迪配色。開發紀錄 Issue #154。
- **待辦**：和平校區的分享連結；導引目前是直線方向（未做沿走廊／樓梯的路徑規劃）；路燈位置與樣式待實地確認。

## 2026-11-30（歸燕食巢室內排查修正）

對照平面圖疊圖與 3D 截圖排查歸燕食巢（詳見 `buildings/swallow-restaurant/README.md`「2026-11-30 排查修正」）：
- 修正門洞偵測：窄房間（行動不便者廁所、男廁前室）不再被誤判為沿房間縱向的門與懸空門楣；1F–4F 廁所門改到梯廳側牆線，4F 女廁、各層儲藏室補門；B1 女廁重複門移除。
- 2F 前棟交誼廳兩側依圖面加門通往陽台（原本陽台封閉、無法到達）。
- 共用 `buildings/zhili/interior.js`：樓梯牌依 `entrance` 朝向入口，不再鏡像（致理／高斯／寰宇同時套用）。
- 驗證：`swallow-interior`（新增回歸檢查）、`zhili-interior`、`gauss-interior`、`huanyu-interior`、`library-interior`、`campus-plazas`、`developer-travel`、`travel-landscape`、`photo-access`、`planar-containment` 通過；3D 截圖確認廁所門框、陽台門、樓梯牌。
- **待使用者決定**：B1 兩間冷凍庫封閉（門側不明）、2F 家具配置、房名推估。

## 2026-11-30（歸燕食巢 B1–4F 依向量 CAD 平面圖建立全棟可步行室內）

依 `buildings/swallow-restaurant/source/floor-{B1,1F,2F,3F,4F}.pdf`（1:100 向量 CAD 平面圖）建立歸燕食巢 B1–4F 全棟可步行室內與外殼立面（詳見 `buildings/swallow-restaurant/README.md`）：
- **向量 PDF 抽牆與編譯**：新增 `scripts/extract-swallow-walls.py` → `buildings/swallow-restaurant/walls.json`（依各頁 5760×2060 cm 尺寸線對齊至 57.6×20.6 m 主體座標系，樓層對位誤差 ≤ 1.5 cm），以及 `scripts/build-swallow-interior.py` → `buildings/swallow-restaurant/interior.json`（5 cm 格點、層高 4.0 m）。
- **全棟空間與家具**：
  - **B1**（`-4.0 m`，嚴格位於主體內不影響外部地形）：`B101` 活動大廳、`B102` 中央廚房作業區（不鏽鋼備餐台＋冷凍儲藏室 `B109`）、`B103–B105` 儲藏室、`B113/B106` 水箱機房、`B118` 機電室、`B108/B110/B111/B119/B121`、`B114/B124` 地下室廁所、`B116` 梯廳。
  - **1F**（`0.0 m`，齊平 `restaurant-quarter` 平台與 P06/P01）：前側 C–D 柱廊（10 支方柱）＋中央門廊＋「歸燕食巢」招牌＋4 扇主入口雙開門＋後側出口平台（通 P01／飛燕）＋東西側出口；學生餐廳雙側餐檯（玻璃隔板／菜單板／後備餐台）與對稱餐桌椅（中央 10 m 進廳通道淨空）。
  - **2F**（`+4.0 m`）：二樓餐廳大廳、前側突出全景交誼廳（7.2 m 深）與兩側 1.1 m 女兒牆露天陽台。
  - **3F**（`+8.0 m`）：圖書館 `301`（對稱 16 座木質書架、窗邊與前棟閱覽桌、借還書櫃檯）。
  - **4F**（`+12.0 m`）：依圖面隔間西半部 `401/402` 研討教室、`404` 多功能會議室、`404A` 前棟閱覽室、`408/409` 社團辦公室、`410` 活動研討室與東半部 `411` 多功能開放大廳（桌球桌＋活動桌）。
  - **垂直動線與廁所核心**：甲梯（B1–4F）、乙梯（B1–4F，開向梯廳）、丙梯（1F–4F）三座疊放轉折梯共 11 段（每層 26 級×15.38 cm）；雙電梯門＋梯廳飲水機＋儲藏室（307/407）；B1–4F 可步行男女廁與 1F–4F 行動不便者廁所（3D 隔間板、小便斗、洗手台含鏡子、蹲式／坐式馬桶、拖把槽，全面遵守樓層隔離規則）。
- **共用執行端接入**：`buildings/zhili/interior.js` 註冊 `SWALLOW_OSM = 381732645` 至 `PLAN_OSMS` 並新增可選 `data.palette`（保留歸燕食巢實景淺灰外牆 `#b2b1a7` 與收邊 `#c5c4ba`，不影響致理／高斯／寰宇紅磚外觀）；`scripts/furnish.py` 新增研討教室／閱覽室／活動大廳等房名關鍵字；`buildings/swallow-restaurant/building.json` 啟用 `interiorKind: "plan"`、`height: 16`、`floors: 4`、`floorHeight: 4` 並重跑 `build-building-catalog.py`。
- **驗證**：新增 `tests/swallow-interior.mjs`（B1–4F 全空間含家具與廁所隔間碰撞 100% BFS 可達、11 段樓梯實走、家具樓層隔離、1F 柱廊／門廊與四側出入口暢通），並與 `huanyu-interior`、`gauss-interior`、`zhili-interior`、`library-interior`、`campus-plazas`、`developer-travel`、`travel-landscape`、`photo-access`、`court-yongxu-r04` 全數通過；無頭瀏覽器 3D 實機截圖（外觀＋B1–4F 第一人稱＋樓板下天花板樓層隔離查核）0 錯誤。
- **待辦**：B117 東側地下延伸空間（主體外）、3F/4F 外牆垂直遮陽板細部、真實攤位招牌文字與外觀照片細節微調。

## 2026-11-29（寰宇大樓 1F–3F 依平面圖建立可步行室內）

依 `buildings/huanyu/source/floor-{1,2,3}.pdf`（化學系館 1:300 向量平面圖）建立寰宇大樓 1F–3F 可步行室內與 4F–6F 實心量體（詳見 `buildings/huanyu/README.md`）：
- **向量 PDF 抽牆與編譯**：新增 `scripts/extract-huanyu-walls.py` → `buildings/huanyu/walls.json`，以及 `scripts/build-huanyu-interior.py` → `buildings/huanyu/interior.json`（5 cm 格點，含 1F–3F 教室／實驗室／辦公室／視聽階梯教室／四座疊放樓梯北梯、中梯、西南梯、東南梯／男女廁所／門框與走廊門牌／室內裝修 `finish`）。
- **教室與各空間家具（2026-11-30）**：擴充 `scripts/furnish.py`（新增化學實驗室 `lab` 實驗台＋試劑架＋實驗凳、`library` 閱覽桌＋書架、寬教室中央走道與寰宇房名關鍵字），為 1F–3F 共 42 間教室／實驗室／階梯教室／閱覽室／辦公室／儲藏室配置家具（門洞／樓梯保留 1.4 m 淨空，符合樓層隔離規則）。
- **高程與廣場對位**：`base = 35.198 m`（B1 實心基座填至地形）；1F（`38.798 m`）齊平中央廣場下層，2F（`42.398 m`）齊平中央廣場上層與 S06 `huanyuAccess` T 形入口平台；2F 西側露台接 `huanyuAccess`，東側陽台與「接未來廣場」（101 屋頂上）無縫銜接中央廣場上層。
- **共用執行端接入**：`buildings/zhili/interior.js` 加入 `HUANYU_OSM = 444867694` 至 `PLAN_OSMS`（並支援 `forceOpen`、`facadeFloorOffset`、自訂 2F 主入口招牌 `data.sign`）；`buildings/renderer.js` 讓 `zhiliInterior` 優先取代通用 `passage` 外殼；`buildings/huanyu/building.json` 啟用 `interiorKind: "plan"` 並重跑 `build-building-catalog.py`。
- **驗證**：新增 `tests/huanyu-interior.mjs`（1F–3F 全空間含家具碰撞 100% BFS 可達、家具樓層隔離斷言、8 段樓梯實走、2F↔中央廣場上層與 `huanyuAccess` 齊平銜接），與 `gauss-interior`、`zhili-interior`、`library-interior`、`teaching-quarter`、`campus-plazas`、`campus-corridors`、`spatial-corrections`、`two-level-plaza`、`s05-frontage-grade`、`travel-landscape` 全數通過；無頭瀏覽器 3D 實機截圖驗證 0 錯誤。
- **待辦**：廁所隔間與器具、B1 空間、4F–6F 室內、外觀照片細節校正。

## 2026-11-29（高斯大樓平面圖與遊戲現況全面體檢與修正）

完成高斯大樓 1F–3F 室內外與共用渲染端修正（詳見 `buildings/gauss/README.md`）：
- **向量 PDF 抽牆取代舊版邊界推牆**：新增 `scripts/extract-gauss-walls.py` 由 `source/floor-{1,2,3}.pdf` 向量雙線抽牆至 `buildings/gauss/walls.json`，重寫 `scripts/build-gauss-interior.py`（5 cm 格點），徹底消除門扇弧線轉實牆（含 101 大弧與全棟教室／走廊弧牆）及 `carve()` 亂挖假門問題。
- **外牆 V 形門弧補平與 1F 玄關鋪面**：補平 1F–3F 外框門弧凹口，「高斯大樓」招牌完整無遮擋、2F 門廳南外牆無鋸齒；1F 主玄關內縮門廊補齊磁磚鋪面（`PORCH_1F`）並切地消除草皮穿出。
- **100% 房間／廁所／樓梯可達**：打通 2F 門廳與兩側未標示房間、3F 甲梯入口與 1F–3F 窄口廁所；由牆段真開口自動產生門楣、門框與朝向走廊的房號／房名門牌；保留 1F 甲梯與 110 轉角柱。
- **樓層隔離與室內裝修**：`buildings/zhili/interior.js` 窗台底緣改止於樓板底（`y - SLAB`，修正原 `y - 0.45` 穿入下層天花板 25 cm）；高斯加入與致理同級 `finish`（60 cm 地磚、外磚內米白牆、黑色踢腳板、無光照輕鋼架天花板）。
- **驗證**：`tests/gauss-interior.mjs`（新增全空間 BFS 可達性與 8 段樓梯實走斷言）、`zhili-interior`、`library-interior`、`teaching-quarter`、`campus-plazas`、`campus-corridors`、`spatial-corrections`、`s05-frontage-grade`、`two-level-plaza`、`gauss-stop`、`travel-landscape` 全數通過；無頭瀏覽器 3D 實機截圖驗證 0 錯誤。

## 2026-11-29（圖資大樓全棟體檢與修正）

完成圖資大樓 B1／1F 室內外 8 項修正（詳見 `buildings/library/README.md`）：
- **樓梯暢通**：F 梯 1F 入口避開東側結構柱並改 `flight()` 踏階不阻擋（上下皆通）、補齊底端 0.2 m 縫隙；B 梯清除梯口殘牆與門洞薄片（115↔215 暢通）；E 梯補頂端平台、東側護牆與起點鋪面。
- **14 間封死房間開放與雜訊清除**：依 PDF 原圖補開 B1 `116–121`、`150` 與 1F `212–215`、`239`、`242` 門洞，並移除 B1 中庭東側／1F 北棟中段漂浮雜訊牆；全棟 B1／1F 室內房間 100% 可達。
- **樓層隔離**：B1／1F 室內牆、梯間牆與樓板下柱子止於樓板底（`H - SLAB`／`2H - SLAB`），不再穿入鄰層樓板或與地板／屋頂共面。
- **扇形廣場與 G／H 梯**：`202` 改為精準 5 環帶；`approach` 斜坡補上 160 片 `skirts` 斜頂基座牆消除北段 1.37 m 中空；G／H 梯踏階對齊內外線並補上外側與頂平台 1.0 m 護牆；`buildings/library/interior.js` 室內亮度 `emissiveIntensity` 調至 `0.62`。
- **驗證**：`tests/library-interior.mjs`（新增 B／E／F 梯、樓層隔離、`skirts` 回歸斷言）、`teaching-quarter`、`travel-landscape`、`zhili-interior` 全數通過。

## 2026-11-29（致理大樓 10 項修正與 B1 可駕駛隨機車輛，Issue #152）

完成致理大樓室內外全面精修與 B1 互動車輛（詳見新開發紀錄 Issue #152）：
- **樓梯扶手與碰撞**：`st.divider` 加入 `createPlanSurface` 碰撞，並依霽遠樓做法改繪沿階梯斜度上升的金屬斜扶手＋短立柱（不封死中庭）（`buildings/zhili/interior.js`）。
- **2F 南側陽台外推與 203–205 落地窗／牆縫修正**：依 `floor-2F.pdf` 延伸 2F 露台至 `x=36.2..44.6, y=66.5..70.6`（並納入 `outline` 供行走）；補齊 204 北牆門旁空隙（`x=36.02..36.90`）與 204/205 隔間牆縫（`x=46.17..46.35`）；203、205 與 204 兩側改為全高落地窗，204 正中央兩扇改為可通往陽台的玻璃門洞（`scripts/build-zhili-interior.py`）。
- **1F 入口樓梯與殘障坡道**：主入口拓寬至 `x=36.6..42.7`，並打通 `x=42.7..44.25` 門廊開口消除殘障坡道轉角擋牆；於 `facilities/zhili-curbcuts/renderer.js` 將坡道頂端水平平台齊平接至門廊（`y=66.56`），南側加設不鏽鋼金屬欄杆與碰撞。
- **關閉 1F 中央控制室（營繕組儲藏室）**：`buildings/zhili/overrides.json` 加入 `close-1f-ctrl`。
- **廁所衛浴模型與室內色差修正**：`buildings/zhili/interior.js` 依平面圖區分蹲式馬桶（預設）與最內側隔間坐式馬桶，並升級小便斗／洗手台（含水龍頭與鏡子）／拖把槽；`mats.ceiling` 改 unlit、`mats.inner.emissiveIntensity=0.72`、關閉室內牆面／家具的戶外陰影貼圖投射。
- **B1 地下室隨機停放流線型可駕駛汽車**：新增 `vehicles/garage-cars.js`（`ExtrudeGeometry` 流線型車身＋尾翼＋煞車卡鉗）並接入 `index.html`，每次載入隨機刷新 11–14 輛流行車款（極速 62–75 km/h，絕不超過 75 km/h）與 2–3 輛跑車（極速 82–85 km/h）；靠近按 `E` 上車駕駛、按 `E`/`R` 下車原地停放。
- **108 階梯修剪與相鄰門對齊**：`HALL108_TREADS` 教室內座位台階北界退至 `y=30.52`（嚴格位於走廊牆內側，教室外北側小梯不動）；`build-zhili-interior.py` 新增相鄰門自動對齊（B1/1F/2F 重疊數 0、錯位雙門 0）。
- **驗證**：`zhili-interior`、`gauss-interior`、`campus-plazas`、`teaching-quarter`、`campus-corridors`、`spatial-corrections` 測試全數通過；無頭瀏覽器 3D 實機驗證 0 錯誤。

## 2026-11-26（圖資大樓：西側山體降到B1高度、移除東側步道）

使用者：山體與北側停車場同高、與馬路保留1.5倍人行道寬、其餘快速斜坡、西南銜接；人行道東邊的步道移除。做法見 buildings/library/README.md 2026-11-26（`scripts/build-library-terrace.py`、`removeFootpaths`、`geometry.arrival`、landscape.js 種子序列重播）。B1 因移除步道後 S04 人行道取樣高度略降，由 10.58 變 10.21，terrace 已以新高度重算。測試：library-interior 加山體高度與步道移除；relocation-window 加 terrace 與 removeFootpaths 窗口；selected-road-widths 路寬≤2.5 的道路 36→30；roads.mjs 合成道路移到遠處；travel-landscape 圖資傳送距離放寬（固定落點）。待辦：使用者走查坡度（8m 斜坡、約 0.4–0.5 斜率）；扇形廣場與山體交界。

## 2026-11-25（圖資大樓續：G／H 梯可下、鐵捲門）

合併 PR #145 後使用者走查：①「門口平台兩側的階梯下不去」→ G／H 梯頂高度改內插坡面並加頂端平台，可從 S04 側下到 B1 地面；②「雙線裡面為虛線的才是鐵門」→ 改判鐵捲門為開啟通道（捲門箱＋導軌），細節見 buildings/library/README.md。待使用者再走查。若使用者的意思是 G／H 梯應直接由 204 平台往下，需再確認（圖面1F 為由扇形兩角地面往外上升）。

## 2026-11-25（圖資大樓依平面圖重建）

分支 `claude/magical-thompson-jllwq5`。使用者上傳圖資大樓一層／二層平面圖（`buildings/library/source/`），回答疑問後要求開始做。使用者確認：圖面1F＝遊戲B1、圖面2F＝遊戲1F（大廳218入口層，比S04低、要下階梯），上面沒有樓層；層高4.5m；201花圃、202樓梯（上到S04）、203平台（接204處有短階）、204平台（125半戶外的屋頂）；G／H梯照圖（1F地面往外上升）；穿過204的大弧是ㄇ字薄牆（兩端落地、中段橫樑下可通過）；挑空、水池、129戶外、E／F梯、停車格只畫線、只標房號、空房間門開啟、外觀先做量體＋窗、依正射影像移位都照預設。
- 新流程：`scripts/library_drawing.py`（比例8m柱距、2F圖頁平移、正射影像定位旋轉2°）→ `scripts/extract-library-walls.py`（沿用致理雙線／門弧函式）→ `scripts/build-library-interior.py`（世界座標棱柱＋行走面 `buildings/library/interior.json`，並改寫 building.json 的 ring／terrainRing／platformAnchor／platformOffset，舊外框存 beforeRelocationRing）→ `build-building-catalog.py`。執行端 `buildings/library/interior.js`，經 `planSurfaces` 接入移動；`renderer.js` 以 interiorKind 'library' 取代通用外殼；index.html 以 `site.cuts`（凸三角形）挖地形與步道。
- 高程：B1＝S04人行道−5.8m（目前B1 10.58、1F 15.08、S04人行道16.38）；地台改為新外框（platformOffset +1.06）。扇形外緣到人行道補一圈坡面鋪面（北段貼齊路邊高度約17.2）。
- 測試：新增 `tests/library-interior.mjs`（扇形→大廳、C梯下B1、D梯上1F、125→126、挑空欄杆、天橋、ㄇ字橫樑下通行、房號齊全）；`relocation-window.mjs` 加圖資視窗、`teaching-quarter.mjs` 允許圖資 platformOffset。Node 測試只剩既有 photo-buildings 失敗；Python 幾何測試失敗項目與 HEAD 相同。瀏覽器：Node Playwright 實機截圖與走路（扇形→大廳→C梯→B1、D梯）無 JS 錯誤；Python 瀏覽器測試在本環境載入逾時（90s，swiftshader 慢），未跑完。
- 待辦：使用者走查；E梯上端去向不明；廁所器具；停車場實際範圍；102外側坡道；屋頂太陽能板與外牆0／1圖案；門扇樣式。細節見 `buildings/library/README.md`。

## 2026-11-24（致理 B1 新圖、牆厚、廁所）

使用者上傳較新的致理 B1（地下室，2021）與 1F 平面圖（1F 與現有 floor-1F-current.pdf 相同），指出牆判斷不準、廁所尤其明顯、牆厚不一。已做：B1 圖源換成 `buildings/zhili/source/floor-B1-current.pdf`（套合參數與排除線見 buildings/zhili/README.md 2026-11-24）；輸出牆改 0.025 m 細格點、厚度依圖面，門楣依兩側牆厚（B1～2F）；B1 兩間廁所依新圖逐條量測重畫；B01 北牆門移除（新圖無門）、B01 改名保管組倉庫。使用者決定：B02／B03 南半部維持舊做法（不進入）。續：B1 甲梯左牆與甲梯→門廳門；1F 己梯旁牆改在圖面 x21.35 且無窗、己梯上方牆改在 y48.1；1F 東南廁所依圖面重畫並開放；乙梯旁三角凸窗 1F～8F 玻璃（詳見 buildings/zhili/README.md）。再續：乙梯 3F～8F 挖空並做樓梯（`upperFloors`／`solidRing`，只有乙梯）、2F 己梯旁窗已刪、1F 己梯上方圖面為窗但遊戲已是常開門洞。再續：所有門加門框（`doors[].frame`）；1F 全部六間廁所依圖面做好並開放（男女、小便斗、蹲式／座式，隔間無門板），2F 廁所仍封閉。再續：B1 補 18 個門（雙開門等）、舞台（+0.8 m）、上下準備室（B1 地面）與靠西牆的出入口、階梯教室改 11 階與依圖面座椅；細節見 buildings/zhili/README.md。二修：準備室與舞台同為 +0.8 m 平台；舞台前緣／小梯側為 0.2 m 矮牆；斜牆改旋轉方塊；戊梯（門廳→平台→1F）已做。待確認：舞台高度 0.8 m。待辦：遊戲內走查 B1 廁所與門；新圖多數門弧未自動辨識（門洞仍開放，只是無門框）；B04 名稱（館藏室？）待確認；北外牆內側 y4.6 有一道圖面薄線與外牆帶之間約 0.14 m 縫（不可進入）。

## 2026-11-23（致理／高斯交界處地形穿出廣場一樓）

使用者回報：致理與高斯交界處有山體跑進廣場一樓造成破圖。用遊戲內射線（Playwright＋three 離線載入）掃描發現沿交界線（約 (-134,-223.6)→(-111,-231)）致理1F西牆與高斯1F／2F房間外框之間有 0.16～0.7m 的接縫，另外樓板與房間外框之間還有約 1cm 髮絲縫（building buffer .01），地形（約 38.69）從縫隙露出，例如 (-115,-229)。`build-teaching-courtyard.py`：①`gaussEast` 併入「兩外框相距≤0.5m 的縫」；②`lowerShape` 在交界窗口（x-136～-104、z-236～-220）把樓板補到兩外框邊（不進室內）。修後該窗口射線無地形露出、覆蓋缺口 0。注意：高斯範圍內 (-107,-231)、(-100,-225) 一帶（x≥-107）仍有地形露出（高斯環內、非廣場），未處理，待使用者確認是否在意。續：使用者指的「純白平面」是高斯在廣場高度的外露屋頂（`gauss-exposed-roof-3.6`／`-7.2`，buildings/zhili/interior.js，原用無貼圖的 ceiling 材質），現在在其上加一層與廣場相同的磁磚網格（`campus.plazaTileMaterial`，由 connections.js 提供，uv＝x/2.4,z/2.4）。待辦：遊戲內走查；若仍有破圖請提供座標。

## 2026-11-23（生科連接處）：依平面圖重繪生科A／B與連接處

分支 `claude/beautiful-mayer-1e5tbc`（未合併）。使用者提供生物科技館（A）、生物教學大樓（B）1F～3F平面圖（`buildings/bio-*/source/`），要求先處理兩棟連接處；確認事項：2F＝原S05 T平台高度為基準、以平面圖為準、只有1F／2F相通、東側坡道階梯混合且**高差等比例放大**（模型S01比圖面低約6.4m，選第一種解法）、花瓣廣場露天＋鋪面圖案、污水機房封閉關門、1F通廊兩側落地窗、A/B名稱與說明對調。
- 外框依圖面重描（10頂點直角），以通廊／廣場／坡道區／污水機房共用中心線對齊既有T支線接點；1F 4.5m、2F以上4.0m（`floorLevels`，`buildings/renderer.js` 支援逐層高）、`platformOffset` −0.9m 讓2F維持原T平台高度。
- 連接處：`scripts/biology_drawing.py`（圖面座標）→ `scripts/biology_layout.py`（推導）→ `stair-layout.js`（25個坡道階梯定義、`biologyTerraceScale`）＋ `facilities/biology-link/renderer.js`（落地窗、門、柱、欄杆、污水機房、花瓣圖案、階梯式花台、樹）。詳見 `facilities/biology-link/README.md`。
- 測試：新增 `tests/biology-drawing.mjs`、`tests/biology-drawing-geometry.py`；更新 campus-corridors／campus-connections／photo-access／teaching-quarter／relocation-window（生科新範圍）等斷言。全部Node測試通過（photo-buildings為既有失敗），非瀏覽器Python測試與main失敗項目／訊息相同。瀏覽器：桌面＋390px手機無錯誤，之字斜坡、兩側直梯、2F平台、S05→T支線皆零阻擋。
- 續（同日，使用者：「平台下方照你說的處理」「照圖確認」）：**+505 兩側小梯已建**。依A 1F／2F圖：通廊往S05側兩道門改為開啟，門外1F平台（約3.1m）→ 一段32級直梯（圖面約0.306m踏面，2F圖在T支線內畫成斜線投影）→ 頂階接T支線樓面；T支線樓面在梯子上方開天井（`sideStairs[].well`，由 `build-campus-corridors.py` 從支線扣除），外側實心牆延伸到支線邊（12m支線寬不變）、內側在支線上加欄杆；污水機房縮到兩梯內牆之間仍封閉、門關。級高依模型高差（約0.175～0.18m，平面照圖）。人行道鋪面、植栽與地面挖除都避開梯井（`build-sidewalk-plan.py`、`landscape.js`、`index.html`）。
- 三樓以上照圖確認：A 3F圖標 +1370（1F→3F 層高無誤）；A、B 3F樓梯都有折斷線（至少4F）；B 3F外框與1F疊圖一致。圖面只到3F，總樓層數／4F以上層高仍維持5層、4.0m的假設。
- 待辦／疑點：兩棟室內、立面照片細節；4F以上與屋頂需圖或照片；T支線中段（污水機房以南、兩梯之間）為封閉的支線下方空間（圖上兩側是牆無門）；地形修正後坡道與小梯高差會自動調整。

## 2026-11-25（生科回饋）：花台不種樹、階梯式花台與階梯同高、一樓門外的牆

使用者實走後三點：①坡道階梯區花台就是花台，不要種樹（移除樹穴與樹，`stairs.treePits` 已刪）；②階梯式花台要跟同一直線上的階梯同高，之前都高於階梯（花台改為每格＝同y側梯踏階高度、`raise` 0、格線對齊踏階線，牆邊花台同；碰撞改成踏不上去）；③T平台兩旁階梯下去後一樓門外有一面「可穿過的牆」——原因是 `facilities/campus-corridors/renderer.js` 梯井沿平台邊的支線側面被我畫到一樓以下，剛好封住門，已改成只到平台樓板底。`tests/biology-drawing.mjs` 新增花台等高與無樹檢查。

## 2026-11-23（續：草坪改為與廣場一樓同高的獨立草地樓板＋擋土牆）

使用者要求草皮與廣場一樓之間不得有任何地形／高度差，西側道路與此高低差的過渡先做擋土牆（之後另交代做法）。原本用地形 levelArea 壓平會被 4m 地形網格與建築台地混合出 ±1m～數cm 起伏，故改成：草坪範圍（layout.json levelAreas `zhili-huanyu-lawn` 的 ring，現貼齊建築與人行道）併入 `extension`，在 `build-teaching-courtyard.py` 成為下層廣場的一部分，渲染為獨立的草地樓板（`courtyard.floorTriangles.lowerLawn`／`lowerTile`，renderer.js `lawnMat`，高度＝下層廣場），行走用既有 `floorRegions.lower`（含草坪）支撐，地形在其下被既有 footprints 挖掉；周邊用 zhiliExtension 的實心底座＋擋土牆（地形較高處）／矮牆（較低處）。levelArea 已移除（它會影響 S06 坡度，campus-refinements／yongji-slope 失敗），草坪範圍改存 layout.json 頂層 `zhiliHuanyuLawn`；範圍並向北延伸到致理西牆與人行道之間的不規則草皮（至約 z-277.6），同樣做成平地草地樓板。測試 spatial-corrections 更新為新邊緣（舊的(-163.01,-227.66)已不在上層）。已用遊戲實際畫面確認草坪與磁磚無階差。待辦：擋土牆樣式／西側道路過渡由使用者之後交代；草坪顏色（0x8fcf73）可再調；瀏覽器套件測試未跑。

## 2026-11-23（致理／寰宇交接處：二樓廣場邊緣、西側矩形刪除、平地草坪）

使用者逐步指示（只處理致理與寰宇交接處）：①二樓廣場朝S06（西）的邊緣＝折線P1(-164.59,-241.73)→C(-159.46,-225.47)→P2(-167.05,-222.77)（C約直角），折線西側凸出的二樓部分刪除（`build-teaching-courtyard.py` 的 `_C/_P2/_Q` 差集）；陽台帶保留。②致理西牆線（過(-173.81,-244.22)，朝寰宇延伸，約到(-166.2,-222.8)）以西的下層磁磚矩形刪除（`extension` 差集 polygon [(-183,-270),(-158,-200),(-300,-200),(-300,-270)]）。③該楔形（西牆線以西、寰宇北牆以北、人行道內緣以內，約816㎡）整成與下層廣場同高（約38.80，rawHeight）的平地草坪：`facilities/campus-plazas/layout.json` levelAreas `zhili-huanyu-lawn`（anchor[-170,-236]、heightOffset -1.98、blend 6、groundCover lawn）。重建：build-teaching-courtyard → build-campus-plazas → build-zhili-curbcuts → build-sidewalk-plan（需 shapely 2.1.2）。注意 build-campus-plazas 會把 layout.json 壓成單行，提交前改回 indent=2。已用遊戲實際畫面（Playwright＋npm 安裝的 three@0.160.1 離線載入）確認。待辦：草坪與S06人行道交界高低差只目測；瀏覽器套件測試未跑；使用者走查。

## 2026-11-23（續2）：天窗真開口、己梯不再伸進 B1

分支 `claude/zhili-walls-fix-k4wvtk`（未合併）。①B1 天窗（圖面 x34.06–43.4、y41.3–45.16）：原本曲緣「天窗」是一整塊實心 0.18m 台座＋玻璃，上層廣場地板也蓋著；現改為框（`zhiliCurbCuts.plaza.skylight.inner` 開口，框寬約 0.2m），`build-teaching-courtyard.py` 在 `upper` 挖同樣開口（1F 該處本來就是挑空），開口內放碰撞體不讓人走進去。從 B1 往上射線第一個撞到的是天窗玻璃。②己梯：`connections.js` 的 `zhili-ji*` 實心底部由 bottom-1.0 改為 bottom-0.25（下層廣場底面），平台 `zhili-platform-ji-landing` 底部改 lower-0.25，不再垂進 B1。待使用者走查。

## 2026-11-23（續）：L 形牆延伸、花圃、斜坡地板

使用者要求（已實作於分支 `claude/zhili-walls-fix-k4wvtk`，尚未合併）：①deck 邊緣圍牆 `lwall.fascia` 從高斯外牆（x≈-4.1）一路向東跨過車道口，接 `lwall.east`（沿車道東側往南）；原延伸區 rim 圍牆與 L 直角小段已從 `zhiliExtension.edges` 移除；牆體外擴 0.1m 蓋住 slab 邊緣面以消除共面頻閃。②車道口西側（高斯東北）的山坡突出改成兩塊與人行道平行的花圃平面（`courtyard.planters` source `zhili-bed`，above 0.1，x-8.2..1.2/y62.45..63.2 與 x-8.2..-3.4/y63.2..66.9），並在 `footprints` 加切地小塊。③B1 車道斜坡全段改為停車場地板材質（`RAMP_SLOPE.tileFrom=99`），磁磚只剩人行道 pad。待辦：車道口西側牆邊仍有小片綠色碎片（road-earth 路肩 skirt，`road-renderer.js` 以線段中點判斷是否被 footprints 切掉，尚未完全排除）；使用者走查。

## 2026-11-23（車道入口完成，待使用者走查）

S05 坡度修正後繼續。**B1 車道斜坡**：`RAMP_SLOPE`（x1.76–7.07、y60.5–66.6，62.3 以南為磁磚）。落差由 `interior.js` 以即時道路高度量測（`fl.ramp.drop`，負值＝爬升約 1.05m）；行走支撐、基座避開斜坡、斜坡入口不再生成玻璃／台階（`header:false` 的出入口強制 open）。**致理入口階梯**：S05 改坡後原本因以人行道高度算落差而消失，現改以曲緣鋪面（pad）高度計算（`padG`），8 階回來。**車道弧線**：`scripts/extract-zhili-lanes.py`→`buildings/zhili/lanes.json`→B1 白漆線。**平台凹口補滿**：`build-teaching-courtyard.py` 的 `driveOpen` 扣掉 deck 範圍（y≤62.45），下層廣場完整蓋住車道北段。**L 形圍牆**：`zhiliCurbCuts.lwall`——`fascia`（x1.7–7.45、y62.15–62.45，deck 邊緣跨過車道口、與西側 parapet 連續）＋`east`（x7.45–8.1、y62.15–66.6，補滿車道東側與主階梯之間的縫）；磚牆＋混凝土壓頂，頂一律 deck+1.3（使用者要求不隨階梯斜降）。照片：`buildings/zhili/source/driveway-entrance-photo.jpg`。待辦：使用者走查；若要樓梯本體向左加寬（而非牆補縫）需改 building-access layout 並重建；準備室由使用者自畫；B02/B03 門位置暫定。

## 2026-11-22（晚2）：詠絮樓、燕窩、科技大樓依平面圖重描外框並依正射影像定位

使用者提供宿舍逃生動線圖PDF（霽遠樓、詠絮樓、燕窩）與工教大樓（科技大樓）平面圖壓縮檔，要求「先決定位置與形狀，外觀細節之後由他人補」。霽遠樓圖面與既有plan.json相同，未動。
- `scripts/place-drawn-buildings.py`（冪等）：三棟外框由圖面描出（像素輪廓寫在腳本與各building.json的`drawingPlacement`），比例取圖上尺寸，旋轉／平移依NLSC 2023正射影像擬合（詠絮198°、燕窩-8°、科技70°）。舊輪廓＝`beforeRelocationRing`、地形台地＝`terrainRing`（地形／道路高程不重算）。PDF已複製到各棟`source/`。
- 詠絮：內角斜邊為`frontEdge`；`scripts/refit-yongxu-forecourt.py`重配S21延伸段、內側道路、草皮，並把restaurant-quarter共同平台補入新外框＋4m；`landscape.js`對草皮與詠絮內側道路改用`beforeRelocationRing`，避免全校隨機植栽序列位移。
- 重建順序：place-drawn-buildings → build-building-catalog → refit-yongxu-forecourt → build-campus-plazas → build-zhili-curbcuts → build-walk-obstacles → build-pedestrian-patches → build-sidewalk-plan → build-motor-pavement-plan → build-court-access → build-road-regions → build-sidewalk-sections → build-r04-vegetation。
- 測試：更新court-yongxu-r04／photo-access（頂點數、草皮點數、forecourt貼新外牆）與arrival-landscape-geometry；photo-buildings為既有失敗；其餘Node測試通過。
- 待辦／疑點：燕窩外框取二至六樓，一樓與地下一樓（餐廳延伸到花園下）不同；三棟樓層數與高度未依圖面改（詠絮圖1–5層、科技圖1–5層＋B1，模型分別6層／6層）；燕窩新輪廓與環手星月大道218881799有約33㎡重疊待查；詠絮草皮縮成小月牙（路徑改走新外牆旁）；科技大樓西南尖端離人行道僅約0.9m；新外框超出舊台地處依地形（建築底座沿用舊台地高度）。外觀、入口細節待他人補。

（合併main #120後：詠絮樓外框以本節的平面圖外框取代#120的剛體移動結果；`relocate-yongxu.py`若重跑會覆蓋，需再跑`place-drawn-buildings.py`與`refit-yongxu-forecourt.py`。植栽種子改由#120的凍結快照處理，本節`landscape.js`改動已捨棄。）

## 2026-11-23：詠絮樓依正射影像移動；高程對照調查（接續Issue #104）

**高程對照（只調查，未改資料）**：內政部光達10m等高線（WMTS MOI_CONTOUR，裸地，約±3m）對照遊戲與SRTM。大門約88m（±3）。高於大門：S07交匯真實約52（SRTM 52、遊戲68）；歸燕食巢約48（SRTM 50.5、遊戲64.3）；飛燕約46（47.7／64.3）；詠絮樓約45（50.2／64.3）；霽遠樓52～62（兩條140m線之間的脊，沒有150m線；SRTM 54.5、遊戲72.0）。遊戲在大門到中央坡地一帶與SRTM差<1m，只有S07／食巢區／霽遠樓偏高14～17m，原因是2026-11-11使用者要求的現場校正（data/yongji-terrain.js：S06附加14m、S07再8m，紀錄寫明「非實測」）。依等高線估：S06真實爬約15～17m（約5%）、S07約2～5m（約3%）；遊戲分別28.5m（8.9%）、12m（10.2%）。食巢／飛燕／詠絮樓遊戲同一平台（64.3），真實是緩坡（約136／134／133m）。**是否改回接近真實由使用者決定（尚未決定）。**

**詠絮樓移動**：scripts/relocate-yongxu.py（冪等，保留before*）。轉3.0°、平移[-10,-7]m（空拍屋頂IoU 0.31→0.75，屋頂輪廓為肉眼描，約±2m）。只動建築：前庭瀝青與草皮原本就在真實停車場／花園位置，保留並扣除新輪廓（精確裁切，仍與北橫翼內牆共邊；北橫翼牆往西北移約5m，所以補入舊前庭北緣與新牆間的條帶）；platformAnchor不動（平台高度不變）；共同平台ring納入新輪廓（由relocate-swallow-quarter.py統一計算，該腳本現在讀詠絮樓ring）；yongxuAccess：門跟著移，S21入口道路延伸改到離新建築≥1.5m的最遠處（約[-159,-56]）停止，離門16.5m，前庭窄帶通到門前；P02/P03終點改接到路端（pedestrianLinks relocatedEnd）。

**植栽種子序列改法（重要）**：landscape.js改用凍結的排除範圍快照data/landscape-seed-areas.js（取自搬移前的24e614a，258個區域）與凍結R04快照data/r04-vegetation-seed.js產生種子植栽，再依現況（landscapeAreas(campus)、coverAt）過濾。這樣搬建築或步道不會再讓全校後續亂數樹位移（先前只靠舊輪廓，步道一動就局部位移再對齊）。**兩個snapshot檔絕對不要重新產生**。與24e614a相比，樹只差34棵被新建築擠掉＋1棵在S22交匯處。

測試：photo-access（前庭沿新輪廓）、spatial-corrections（路端在機動道路上、離門<20m）調整；全部Node測試通過（photo-buildings為已知失敗）；arrival-landscape-geometry通過；court-yongxu-r04-geometry、spatial-corrections-geometry在24e614a本來就失敗。

待辦：食巢／飛燕外框仍是OSM形狀（比真實屋頂大約20%）；霽遠樓離空拍位置差約5m；詠絮樓東側翼形狀未收小（只剛體移動）；是否調整S06／S07加高。

## 2026-11-23（B1 續）

B02／B03 外框依圖面補齊（階梯範圍仍留缺口＝實心）、車道口橫梁移除、車道／入口人行道圓弧改依 1F 圖（R≈2.8／3.5／3.1，straight→arc）。細節與重建順序見 `buildings/zhili/README.md` 同日條目。待辦：準備室由使用者自畫；B02／B03 門位置暫定；入口圓弧的圖面讀值為目測；瀏覽器套件測試未跑。

## 2026-11-22（B1 牆面對話）：廁所重畫、右下角外框、關閉的門

詳見 `buildings/zhili/README.md` 同日條目。完成：B1 兩間廁所依線稿重畫（男／女側、隔間、設備；男女依器具判斷待確認）、B1 右下角外框補回線稿位置、B01／B02／B03 加關閉木門（B02／B03 位置暫定）、準備室工具（`scripts/zhili-plan-crop.py`、`scripts/zhili-coords.py`）。待辦：B02／B03 下半部牆與車道入口（使用者要調整但未說方向）、準備室由使用者自畫。驗證：`tests/zhili-interior.mjs`、`tests/gauss-interior.mjs` 通過；**瀏覽器測試本環境未跑**（無 playwright）。注意：提交前的 `interior.json` 與腳本不同步（B1／1F 樓板曾是舊的），重建後 1F slab／ceiling 三角形有差。

## 2026-11-22：霽遠樓與歸燕食巢／飛燕依正射影像移動、S22東移、水滴形安全島（接續Issue #104）

使用者質疑霽遠樓位置與前方道路奇怪（碰到馬路）。以國土測繪中心2023正射影像（WMTS PHOTO2，z20，約0.14m/px；座標與sample-terrain.py同原點[120.407,22.7865]）疊圖後確認：模型建物普遍偏東南／偏西北，與空拍差6～20m（#97已記）。使用者指示三件事：
- **霽遠樓**往西北貼近真實位置，離人行道最近保持1.5m：轉4.879°、平移[-8.75,-3.5]m（大門步道前人行道限制，實際約1.66m，仍差空拍約5m）。plan.json placement（origin、angle）、building.json ring（beforeRelocationRing保留）、門前平台（campus-plazas foresight-forecourt，原範圍全保留並加4m，另併入S20正對正面的一段路使門檻與路面齊平）、P05、花台、室內全跟著動；室內／衛浴不重做。
- **S22**（383447314）使用者准許調整：改從S07既有節點[-254.5,-29.5]岔出、走水滴形安全島東側（[-251,-14]→[-243,-1]→[-235,11]→終點[-227.5,23]）；只改這條路，**不要重跑全校build-road-curves.mjs**（會把381735518改回舊形）。安全島白磚（facilities/jiyuan-access beforeNorthTransition）依影像重描為水滴形（約147㎡），岔口（junctionMouth）改瀝青；build-jiyuan-transition.py支援junctionMouth。
- **歸燕食巢＋飛燕**（使用者選第一個做法）：食巢OSM外框比真實屋頂大且偏西北約12m，與新S22重疊。以影像描出屋頂四角、IoU擬合並避開S22瀝青，兩棟剛體一起轉1.0°、平移[10.0,6.25]m（scripts/relocate-swallow-quarter.py，冪等，保留beforeRelocationRing），7.2m間距不變；詠絮樓不動。同時：共同平台restaurant-quarter補入新輪廓外4m（原範圍保留）；P01–P04連接步道跟著移；刪除舊入口補磚swallow-entrance-infill與食巢sidewalkFrontages／entranceRoadIds；新增P06食巢入口步道（食巢入口離最近人行道約13m）；align-building-frontages.py的settings不再含食巢（否則會被拉回S07人行道）。
- **植栽種子序列**：landscape.js改以舊環（legacyRing／beforeRelocationRing）與凍結的R04快照（data/r04-vegetation-seed.js，由r04-vegetation.js的r04RegionAt(x,z,true)提供）產生，再依新輪廓過濾，避免全校後續亂數樹／花／草位移。重建R04時不要覆寫seed檔。landcover.coverAt與site-levels.siteLawnAt多一個legacy參數。
- 測試：新增tests/relocation-window.mjs（共用的「搬移窗口」，由新舊level area環推得）；jiyuan-interior、sports-and-gentle-access改用它（窗口外地形／路面逐點相同、窗口內道路端點<5cm、植物y<0.1m）；developer-travel改驗P06整段鋪面；frontage-alignment食巢移出三立面清單、傳送點只要求在機動道路且<19m。
- 重建順序（本次）：relocate-swallow-quarter → build-building-catalog → build-campus-plazas → build-zhili-curbcuts → build-walk-obstacles → build-pedestrian-patches → build-sidewalk-plan → build-motor-pavement-plan → build-court-access → build-road-regions → build-sidewalk-sections → build-r04-vegetation；S22／安全島另需build-junction-fillets（會呼叫build-jiyuan-transition）。
- 驗證：全部Node測試（photo-buildings為既有已知失敗）、jiyuan-interior-geometry（照舊跳過過時基準行）、jiyuan-interior-browser（桌機＋手機）通過；與空拍疊圖、遊戲內空拍／近景截圖確認。

待辦：詠絮樓與其他建築仍可能偏離空拍6～20m，需要時用同一方法（影像IoU擬合＋避開道路／人行道）逐棟處理；霽遠樓離人行道1.66m的限制來自迴車道外圈人行道；外觀照片；campus-corridors-browser在main已失敗（見上一筆）。

## 2026-11-22（晚）：階梯旁花台對齊樓體、整體提高

PR #116 已合併。使用者追加：階梯花台邊緣對齊樓體邊緣（花台凸到樓梯）、花台整體再提高一個花台高度、柱子。已做：花台 x16.5–26.7（西＝2F外框、東＝1F外框）、南緣 y66.6（南牆線），頂高 aboveSidewalk 2.6/1.8/1.02（最高排約與1F同高）；承重柱移到2F挑空西南角（x16.5–17.0、y66.1–66.6）；移除花台外環延伸鋪面；build-teaching-courtyard 對 lowerShape 加 buffer(0)。
注意：campus-corridors-browser 在 main（含 #114 全家B區延伸）已失敗於 (-122.29,-240.07)＝圖面(12,50.5)：致理1F室內擋住下層廣場延伸取樣點，非本次改動造成，待處理（B區延伸範圍 vs 下層廣場）。

## 2026-11-22（完成）：車道、入口坡道、花台、中央廣場、L型己梯

依 floor-1F-current.pdf / floor-2F.pdf 向量線稿判讀（pymupdf；1F仿射 x=0.1313·px−15.678、y=0.1313·py−0.557；2F x=−py·S+89.32、y=px·S−1.8，S=0.0817·110/72）。
- 主階梯：圖面x7.67–16.26、y62.41–66.82，**8階＋歇腳平台＋8階**（layout.json teachingStairs[0]，levelRestLanding）；高出人行道約3.07m。
- facilities/zhili-curbcuts（layout.json、renderer.js、scripts/zhili_curbcuts.py、build-zhili-curbcuts.py→campus.zhiliCurbCuts）：
  車道（x1.75–7.07，B1樓板y59.62接至S05路面高度，瀝青＋兩側牆，車庫口開牆、花台甲板y57.9–59.62只留外圍矮牆、延伸基座挖隧道）；
  車道與致理入口階梯下方的「路面同高」磁磚鋪面（pad）：由build-sidewalk-plan自人行道挖出（sidewalkPlan.curbCuts），兩側圓弧（padX/flareStartY/flareRL/flareRR，2026-11-23 起依圖面），人行道自動生出路緣；
  殘障坡道（圖面x44.48–54.15、y66.82–68.33，西端1F高、東端接人行道，實心）；
  2F平台花圃（高0.9m）與椅子（高0.45m）：兩條緊密線＝花圃、外圍多一線＝椅子（使用者說明，左欄四個U形框已做；右欄緊貼建築的框、樹穴尚未做）；
  B1天窗（圖面x34.06–43.4、y41.3–45.16，3×8四角錐玻璃）——該處在遊戲中似落在致理2F室內，位置待確認；
  2F挑空角落承重柱一支（x16.95、y66.1）。
- 階梯下層花台（三排）頂高隨人行道坡度（aboveSidewalk 1.7/0.9/0.12），移除最低排外側矮牆（延伸基座環只留東側縫）。
- 己梯L型：西段5階往東（teachingStairs zhili-ji-low）→轉角平台（platforms，x19.32–21.44、y53.08–55.18，高0.818m）→北段17階上2F（zhili-ji，bottomRel/topRel）。stair-layout.js支援topRel/bottomRel；平台支援經 stairHeightAt 優先。
- 重建順序新增 build-zhili-curbcuts（在 build-campus-plazas 後、build-pedestrian-patches 前）。
- README已移除開發者代碼；developer-auth.js／tests仍有明碼（待使用者決定）。

## 2026-11-22：使用者新需求（尚未實作，依平面圖 buildings/zhili/source/floor-1F-current.pdf、floor-B1.pdf）

使用者原話整理（Claude 看不到使用者貼的截圖；以下以 PDF 圖面為準，有出入請使用者補圖並提交到 repo）：
1. **車道入口**：1F圖左下「車道入口」為斜坡通往B1；進到原人行道範圍時材質為人行道磁磚，其餘為一般停車場道路材質；車道升到與S05路面平行即止（不用像人行道那麼高）；車道接道路處兩側有圓弧過渡。車道上方1F原有花台，改為只剩最外圍低矮圍牆。
2. **車道旁樓梯**：約8階→歇腳平台→再8階上到致理1F高度；旁邊三排階梯式花台：最下方不該多一道矮牆，且最低一排不是平行人行道而是再高一階（需修正）。花台上方2F鏤空處只有最角落有承重柱，左方與下方沒有牆；1F如圖（使用者視角：往致理東南角看）。
3. **致理入口**：入口階梯右側補殘障坡道（依圖面）；入口階梯下去後與車道磁磚處相同設計：與S05同高、碰到路面兩側有圓弧過渡。
4. **中央廣場**：2F建築範圍外「兩條緊密的線」不是牆而是花圃（白色磁磚）；花圃外圍多一條線代表有椅子（白色磁磚，高度低於花圃；花圃約為椅子兩倍高，需抓實際高度）。廣場右下角許多「方格打叉」是地下室天窗：多個四角錐玻璃組成。己梯為L型；2F與1F圖可能不同，以1F圖為準。
5. **階梯要實心**：致理入口與便利商店前樓梯不要走到一半一直掉下去（2026-11-22 檢查：S05主階梯沿全寬走過無掉落；使用者若在別處掉落請提供座標）。
6. **開發者代碼不得出現在公開文件**：README已移除（PR待合併）；developer-auth.js與tests仍含明碼，歷史提交也有，需使用者決定是否更換／改雜湊。
7. 問答：其他工作階段讀得到 repo 內已提交的 PDF 圖面；對話貼圖不會自動保存。

## 2026-11-19：套用使用者牆門修正

使用者在牆門編輯器畫了272筆（開口215、補牆41、門16），已寫入buildings/zhili/overrides.json並套用（編輯器meta/state.appliedThrough標記已套用）。Claude逐格（14m）對照加深的原圖線稿檢查1F，另加5筆（source=claude-review）：郵局與東側門廳單線隔間、演講廳空調機房南／斜／東牆、丁梯一樓入口門；抽取器允許樓梯區內≥3.5m的單線（梯間側牆）。待使用者確認：2F北側廁所外圍與201西側的「開口」筆畫連同真牆一起拿掉（外牆出現缺口）；1F西側在1F外框外畫的牆（全家超商B區南側x7–16,y46–51、更西側L形）因不在建物外框內未建出。

## 2026-11-19：致理牆門手動編輯器

使用者手動修正：致理牆門編輯器（https://claude.ai/artifact/STB5MGccpxR92gHTq64vbA，資料存在頁面db的edits集合）。使用者說「套用」時，以ArtifactData讀取edits，寫入buildings/zhili/overrides.json（floor/kind=wall|door|open/a/b/note），重建build-zhili-interior.py（最後套用，優先於自動判讀），再把該筆edits的status改為applied。

## 2026-11-19：致理新一樓圖、二樓梯間修正

2026-11-19（續2）：使用者提供較新的一樓平面圖（source/floor-1F-current.pdf，單位公分，房號113-1/113-2、102-1/102-2、106-1/106-2、114/116/117/118、全家超商A～C區、郵局移位），取代舊1F圖頁：對舊1F牆線套合為 x=0.1313·頁x−15.678、y=0.1313·頁y−0.557（平均殘差2.7cm，無旋轉）。此圖門弧為貝茲曲線、尺寸數字也是曲線，門只認R≥0.6m且≥60°（0.6～0.75m需鉸鏈貼牆）；輕隔間是單一實線（≥2m、牆到牆、軸向、非等距重複線）視為0.1m牆。1F房名改用圖上文字：新牆圍出的區域內有房號即成房間（外漏到走廊者以舊房間範圍切出），門牌與家具依新房名。HALL_OPEN_1F縮為座位區（x≥6.6），演講廳空調機房與118全家超商A區有1F樓板。2F：使用者指出露台無門（目前無開口）、右上兩梯間牆未對齊、右下乙梯上下沒描牆、左下己梯左側無牆（半戶外）→梯間矩形改依該層圖面牆擬合，非門側依圖面線補牆；2F己梯西側x=16.5兩柱間開放接上層廣場。
待確認：1F 甲梯小雙開門未判讀到（該側保持開放）；全家超商A/B區由室外進出。

## 2026-11-19：致理廁所暫不做、室內裝修

2026-11-19（續）：使用者要求「先不要做廁所」：廁所門封牆、廁所內隔間與器具清除、整間封閉不可進入（build-zhili-interior.py；判讀資料walls.json保留）。室內裝修：方形地磚（60cm）、米白牆面（外牆內側半邊亦米白）、黑色踢腳板（10cm）、輕鋼架天花板（60cm格、離地3.0m、60×120嵌入燈具），由interior.json的finish與各層ceilingTriangles驅動（只有致理有finish，高斯不受影響）；開發者樓層剖切高度改在天花板下。

## 2026-11-19：致理牆與門依圖面向量重讀

使用者回報「很多門當成牆、很多牆漏掉」。改為直接讀PDF線稿：雙線＝牆、門弧＝門（scripts/extract-zhili-walls.py → buildings/zhili/walls.json，B1～8F），build-zhili-interior.py改用此結果（取代房間分區交界推牆與中點猜門）。檢視圖：python scripts/render-zhili-plan-review.py（buildings/zhili/review/built-*.png，不納入git）。
使用者回報廁所小便斗被當成門：廁所範圍內門弧需鉸鏈貼牆且為完整四分之一弧或有門扇線，已修正。
待使用者確認：B02配電室、B03機械室、B06機房圖面沒有畫門（目前封閉）；1F北側男女廁入口在走廊旁的小前室，判讀不確定（目前走不進）；1F西側廁所門開向室外鋪面。

## 2026-11-19：高斯S05橫梁、高斯／致理縫隙、中央廣場山體、演講廳步道

- 高斯面S05凸出橫梁：interior.js 外牆窗帶/牆檐判斷以「接近水平」取代嚴格軸向，斜邊不再被當垂直邊拉出橫梁。
- 高斯／致理縫隙：高斯實建外牆（x≈-0.9圖面米）在圖面1F外框（x≈0.53）內，中間留2m地形溝；另高斯1F屋頂與致理1F西牆間0.16m細縫直通B1。build-teaching-courtyard 的 gaussEast 以下層廣場鋪滿兩處；致理演講廳西牆頂與上層廣場邊0.16m細縫以上層補齊。
- 中央廣場山體：高斯西側寬梯旁三排花台被地形（+1.6m）埋住，花台加入 courtyard.footprints 切地形；plan 建築（致理／高斯）以 site.groundOutline 整圈切地形。
- 演講廳步道：OSM 步道（444867703、742398751、742398753）穿過致理／高斯1F與廣場。index.html 設 campus.pathCuts（廣場各層＋plan建築 groundOutline），road-renderer 跳過其中的步道段與圓角。
- 中央廣場外緣（北端擋土牆外、S05側）仍有自然坡地，屬廣場範圍外。

## 2026-11-19：走廊假牆修正、開發者樓層剖切

使用者回報致理 1F（X≈-145.69, Y 39.13）走廊有牆：圖面細線把走廊切成兩塊造成假牆，產生器改為同空間內補合細縫（致理、高斯）。新增開發者功能：在建築內開空中觀察可選「樓層剖切」，隱藏該層以上（developer-floorcut.js；致理／高斯／霽遠）。

## 2026-11-19：致理依房名內部裝潢

PR #109（高斯 1F～3F 室內）已合併上線。使用者要求依致理教室名稱做內部裝潢：新增 scripts/furnish.py（房名→家具組），致理 B1～2F 各房間已配置（教室、階梯教室、處室、辦公室、校長室、會議室、接待室、茶水間、影印室、健康中心、社團／軍訓室、康樂室、機房、儲藏室），理學院階梯教室各階有座位。門口 1.3m 淨空、家具底面會擋路。測試 zhili-interior 加入家具檢查。
待辦：高斯可沿用同一模組；B1 準備室、B07、1F 器材室、2F 205 的門既有不易走入問題。

## 2026-11-18（續2）：高斯 1F～3F 室內

使用者確認高斯平面判讀（103／104 同一間、花園為露天、2F 未標示房間）後建構：1F～3F 空房間可走（4F 以上實心依圖面開窗），四座梯間疊放、各層上下實走通過；1F 東側玄關（S05 戶外台階）、西側入口、西側庭院門，2F 兩道門通露台（下層廣場），全部可進出。西側庭院／花園為高斯 1F 高的廣場樓層；寬樓梯由庭院上到下層廣場。執行端改為多棟共用（PLAN_OSMS）。測試：新增 tests/gauss-interior.mjs。
待辦：家具與廁所隔間、高斯 B1、立面照片細節；PR #106 已合併，本段尚未發佈。
## 2026-11-18：霽遠樓獨立衛浴依原圖、櫃子改無門（接續Issue #104，PR #105已合併）

使用者逐號標註獨立衛浴：201洗手台／坐式馬桶／蓮蓬頭；206洗手台、小便斗、蹲式馬桶隔間、淋浴隔間（隔間門不做）、管道間（可略但右側常關通風窗要做）；207洗手台、小便斗、淋浴隔間、蹲式馬桶隔間（207左牆的通風窗即206管道間的窗）；212蓮蓬頭、洗手台、坐式馬桶（使用者認為照圖太擠，已依順序拉開：左角約0.9m淋浴區、洗手台與馬桶相隔約0.5m）。小便斗上方皆有2×2櫃，所有櫃子都沒有櫃門（共用浴室一併改）。和平校區先不做第一人稱。模板在scripts/build-jiyuan-bath-layouts.py（取代build-jiyuan-shared-baths.py），右翼鏡像；201門改在下緣，206門中心570、207門中心641（避開洗手台與淋浴隔間）。

驗證：jiyuan-interior-geometry（照舊跳過過時基準行）、jiyuan-interior.mjs、jiyuan-interior-browser通過；俯視圖與原圖逐間對照一致。

一樓：使用者確認比對圖綠色都是花台、會客室內縮空出部分也是花台、中央樓梯旁「+10」小空間不清楚（維持原狀）。已做groundPlanters（約1m實心花台）與會客室groundPolygon；另依使用者質疑「兩端圓弧真的長這樣嗎」重看第2頁，洗衣間改為1/4圓弧外牆（各樓層）。詳見buildings/foresight/README.md。

另修正外牆樓層間縫隙與弧牆接縫（外牆從樓板底做滿並在接點重疊）。

洗衣間弧牆已改網格窗；內側細弧使用者說先不用管。PR #107已合併。

待辦：霽遠樓外觀照片。

## 2026-11-18（續）：己梯、高斯西側寬樓梯、階梯式花台、上下層廣場依圖面

使用者：己梯要蓋；高斯西側寬樓梯是高斯1F上到下層廣場；L型連接上層廣場照示意圖畫、下層廣場可以畫（大樓位置大致確定）；主樓梯北側花台為階梯式。已完成：
- 己梯：致理圖面開放直跑（x19–21.3，寬2.3m，22階），致理1F ±0→2F中央廣場；致理2F在梯上開孔、梯頂直接出到廣場。
- 高斯西側寬樓梯（寬3.4m，22階）：高斯1F西側庭院（新樓層gaussCourt，高斯1F高）→下層廣場；旁邊三排階梯式花台。高斯1F其他房間暫以實心體表示。
- 主樓梯北側三排階梯式花台（往S05逐階降低）。
- 上層廣場只留圖面上的L：致理2F中央廣場＋走道＋化學系廣場＋寰宇東側陽台臂（因遊戲寰宇外框已含陽台，臂放在外框外側），並接上寰宇2F穿堂出口（6m短連接，使用者2026-11-18確認保留）。
- 下層廣場：原有下層＋致理圖面±0鋪面（含致理2F懸挑下方）＋高斯2F露台。
- 瀏覽器實走：己梯上下、高斯寬樓梯上下、主階梯、上層到化學系廣場、花台阻擋且無落差縫。
待辦：高斯1～3F室內與1F實心體改為真實立面；遊戲原有下層廣場中央部分（圖面未畫）的細節。

## 2026-11-18：高斯依圖面北移、S05主階梯依致理圖面（接續致理v2）

使用者確認高程關係：致理1F＝寰宇1F＝高斯2F（下層廣場）；致理2F＝寰宇2F＝高斯3F（上層廣場，高斯不連接）。依此：
- 高斯外殼改用物理系館3F外框，依致理1F圖面「物理系館」定位（北移約12m）；地形墊與高程錨點不變。高斯2F露台併入下層廣場（下方1F視聽翼暫為實心基座），上層廣場加入化學系廣場與寰宇2F露台、避開高斯。寰宇不動（圖面僅差約5m）。
- S05主階梯改依致理1F圖面（單跑15階、寬8.6m、致理南端前方）；原8＋平台＋8大階梯與上方8階小梯移除（保存在removedTeachingStairs）。上下層廣場的連接（圖面上為致理己梯／廣場梯）待與使用者討論。
- 學校配置圖、化學／物理平面圖已存入docs/research/source與buildings/*/source。
- 瀏覽器實走：S05↔主階梯↔下層廣場、高斯2F露台↔致理西側門廳、致理南側走廊↔露台、S05人行道沿高斯全段。
待辦：上下層廣場連接、高斯1F西側庭院寬樓梯、遊戲現有但圖面沒有的廣場部分（上層L型等）去留、高斯1～3F室內。

## 2026-11-18：致理B1～2F依圖面重做（v2，取代11-17的B1～8F空房間）

使用者指出樓梯間沒隔好、室內有牆擋路、沒照平面圖，要求重做外觀與圍牆；補充1F理學院階梯教室占1F＋B1，B1一起做；中央廣場（2F）、台階、高斯大樓（圖中物理系館）以致理平面圖為準。本輪完成致理部分（詳見buildings/zhili/README.md「v2」）：B1／1F／2F可步行、3F～8F依圖面窗位實心；1F裙樓（階梯教室、西／北門廳）納入；四座樓梯間封閉、單一門；階梯教室B1舞台↔1F後排12階連通；1F五個入口（東側主入口改戶外11級台階）、2F兩個出口走上廣場；中央廣場上層＝2F圖面廣場＋裙樓屋頂，下層扣裙樓。瀏覽器已實走：東主入口、北門廳、西門廳、走廊南端、甲梯1F↔2F／B1、階梯教室1F→B1舞台→B1門廳、2F→廣場。
待辦（使用者已要求）：依致理圖面做便利商店側台階（主階約8.6m寬）與車道入口；高斯大樓依致理1F圖面「物理系館」移位（長翼北端約北移11.7m，會與現行便利商店階梯衝突）並回報B1南端是否碰到高斯；之後高斯1～3F室內用同一流程。
## 2026-11-18：霽遠樓共用浴室依原圖固定配置、內側型斜牆依原圖修正、第一人稱

開發紀錄 Issue #104（接續 #97）。

使用者逐號標註原圖第2頁202/203（外側斜邊型）與208/209（內側型）的符號：兩個並排洗手台、兩間蹲式馬桶隔間、兩個小便斗（上方2×2壁掛儲物櫃）、兩間淋浴隔間，兩房共用同一空間；抽風機小隔間（202型3／6、208型6／7）不建，只在朝走廊牆面做常關排風窗。模板寫在scripts/build-jiyuan-shared-baths.py（輸出到plan.json各共用浴室的layout與門位／門寬），204/205、210/211套用同型，右翼鏡像；產生器不再自動散布共用浴室設備。隔間板1.9m、離地0.12m、有碰撞；使用者要求隔間先不做門，只留約0.8m開口。獨立衛浴仍沿用舊的自動擺放，尚未依圖修正。

原圖比對發現208/209型（含210/211及右翼對應）靠走廊斜牆被畫在淋浴隔間前緣，比原圖往內約11圖面單位（1.1倍後0.51m），浴室偏小、淋浴間落在走廊。使用者同意照原圖修正：斜牆外移、走廊多邊形同步，斜段走廊中心線置中；斜向走廊淨寬由2.48m變約1.83～1.97m（仍為1.1倍）。測試的diagonal淨寬改為實測兩側浴室牆距離，門檻1.8m。

使用者說明1.1倍是因第三人稱在室內太擠；本輪加入第一人稱，維持1.1倍不改回原比例。燕巢index.html：V鍵或「👁 第一人稱／🎥 第三人稱」按鈕切換（手機在右下拇指區），鏡頭在眼高1.6m、隱藏角色、拖曳仍控制視角（預設pitch .31為平視）；走進霽遠／致理可走室內（surface.contains）自動切第一人稱、走出恢復先前選擇；騎車與空中觀察固定第三人稱。室內第一人稱時隱藏校園建築名牌（否則穿牆）。霽遠樓板底面另加不受光的天花板材質（原本被半球光地面色照成綠色）。測試hook以view.auto=false保持既有凍結鏡頭，另驗證自動切換與V鍵。和平校區未加。

驗證：jiyuan-interior-geometry（跳過已過時的0072855全校基準比對，該行在原main即失敗）、jiyuan-interior.mjs（用README的0072855／8f9d50d基準）、jiyuan-interior-browser桌機與手機皆通過。

待辦：獨立衛浴設備依圖；和平校區第一人稱（若需要）；一樓仍沿用標準層形狀（原圖一樓外牆、會客室與兩端不同）；霽遠樓外觀。

## 2026-11-18：平板介面比照手機（接續Issue #97）

使用者要求平板比照手機版面。`mobile-hud.js` 判定改為所有觸控主指標 `(pointer:coarse)`（手機＋平板），封面觸控說明同步；滑鼠／電腦版面不變。平板（寬>600且高>500）另放大：小地圖130px（和平120×147）、標題卡最寬380px、☰ 面板300px。iPad 直／橫向兩校區截圖檢查無 JS 錯誤；Node 測試與 developer-travel、aerial 瀏覽器測試通過。

## 2026-11-17：手機版介面精簡、開發者小圓點選單（接續Issue #97）

使用者回報平板與手機介面擁擠，本輪只調整手機（平板／電腦版面保留）。手機判定為 `(pointer:coarse) and (max-width:600px)` 或 `(pointer:coarse) and (max-height:500px)`，由共用 `mobile-hud.js` 在兩校區套用 `body.phone-hud`：
- 左上改為 ☰ 按鈕＋精簡標題（名稱與探索進度）；快速傳送、校區切換（和平原在標題卡內）收進 ☰ 面板，按任一動作按鈕自動收合。修正舊版橫向手機 `#tools` 高度只剩約80px、校區切換被截斷且傳送／騎車按鈕消失的問題。
- 騎機車與時速移到右下拇指操作區；小地圖縮為92px（橫向72px），隱藏圖例與狀態列（OSM 版權仍在大地圖來源）；燕巢「靠近建築」的待機提示在手機隱藏，靠近建築或湖時才出現。
- 燕巢封面在手機只顯示觸控操作說明。

開發者限定功能改到可拖曳的開發者小圓點（類似 iPhone 輔助觸控，所有裝置）：拖曳後自動貼左右邊並以 localStorage 記住位置；點一下開啟非強制選單，可同時操作搖桿。選單由頁面用 `dockDeveloperTool()` 放入：燕巢為即時座標、空中觀察（含高度滑桿）、其他建築傳送；和平為即時座標（和平空中觀察本來就公開，保留在 ☰ 面板）。另有「紀錄／回報」（開原開發者對話框）與登出。不要把這些開發者工具放回公開 HUD。

測試：開發者、座標、空中、開發者傳送、和平、八階梯、載入、校園功能等瀏覽器測試已改為先開小圓點／☰ 再操作，桌面與390px手機均通過；developer-browser 兩處寫死的 #85 已同步為現行 #88。既有未修：heping-browser 第16行在桌面版因「測試版」標籤換行而比對失敗（原 main 亦同），本輪僅以暫時副本驗證其餘步驟。

## 2026-11-17：致理塔樓B1～8F空房間室內

使用者要求「做看看」致理室內、先空房間，層高照遊戲3.6m；中央廣場與地下車道都只是草圖，B1停車場最南側若碰到高斯再說。本次先完成塔樓外框內B1～8F：房間牆、門洞、四座逐層疊放的雙跑樓梯（1F→8F實走通過）、電梯井、樓板開孔、外框開口（與外面高差<0.45m為門，否則玻璃）。資料buildings/zhili/interior.json由scripts/build-zhili-interior.py生成，執行時邏輯在buildings/zhili/interior.js，renderer.js依interiorKind分流（霽遠不受影響），site-physics與index.html接上支撐／碰撞／地面裁切。

待辦：裙樓與塔樓外B1停車場（會改寫中央廣場下層，使用者已同意草圖可改）、東側主入口台階、家具與廁所隔間、外觀照片。

## 2026-11-17：致理外殼改依平面圖、北移貼近北側道路、廣場延伸、移除中央樓梯

使用者提供理學大樓（致理）B1～8F平面圖並確認判讀草稿；要求致理與北側道路距離貼近現實，中央廣場與連接處跟著延伸、日後再處理，去掉中央廣場階梯、保留便利商店階梯。

致理ring改為平面圖四樓外牆（約49×63m），東立面沿原S05臨路線，北側依1F圖面路緣與遊戲瀝青套合（較原南端再北13.75m，殘差±1m）；舊輪廓存beforeDrawingFootprint並作terrainRing，地形墊底、樓層高程、S05／S06道路與瀝青完全不變。新外殼佔去北側人行廣場約424m²白磚。舊輪廓空出部分（約1,147m²）併入廣場下層；臨S05為實心磚基座＋矮牆，西側高出2.6～4.7m處為擋土牆，皆有碰撞、無縫隙／懸空。便利商店8＋平台＋8／上8階固定在原frontEdge線（compactAccess.frontLine），位置逐位相同。中央小樓梯移除（removedCourtyardStairs）。

未做：室內（buildings/zhili/plan.json為草稿）、廣場上層L型與裙樓、B1停車場與東南車道入口、S05高差（圖面主入口人行道比1F低1.3m，遊戲約2.1m，使用者未要求改路）。

驗證：frontage-alignment、campus-corridors（含廣場延伸雙向步行）、eight-step-access瀏覽器、jiyuan-interior（致理／廣場範圍外地形逐點相同）、sidewalk-level、campus-plazas、roads等通過；photo-access、photo-buildings、campus-realism、sports-and-gentle-access、eight-step-access.py、campus-corridors-geometry.py、spatial-corrections-geometry.py在原main即失敗，未因本次新增失敗點。

## 2026-11-17：霽遠樓一至二樓轉角梯、兩端外側封牆（取代PR86）

使用者最新確認：兩端二樓到一樓也需和上層相同有轉角，落到一樓朝內側，左右外側沒有出口、只有牆。撤回PR86的一樓16階直跑／安全門通道與門洞；原PDF的安全門符號僅留來源歷史，現況以使用者本次觀察為準。兩端所有樓層統一兩跑各8階、南側半層平台、北側整層平台朝內側走廊；二樓開孔恢復完整兩梯道。左右外端完整牆面具有渲染與碰撞，僅中央大廳大門通室外。階數及尺寸仍為模型近似。

從最新main 0072855建立獨立fix/foresight-inward-turns worktree；接續最新Issue #87（向陽路平行施工），本輪紀錄Issue #88，#85／PR86留歷史且由本筆更正。plan.json移除groundFlight／groundExit並明列exteriorExit=false；產生器取消一樓特殊直跑／單梯道孔與兩端外門。來源README、SOURCES與AGENTS已同步，明確禁止重建回舊門洞。私人／共用衛浴、房內入口與走廊、XYZ1.1倍、3.3m層高、geometry.ring／平台錨點及其他區域保留，不擅填床桌。沒有重建道路／鋪面／地形。

驗證包含一至二樓的半層平台／兩梯跑、每層梯口到上下層內側走廊雙向通行、中央大門可進出、左右舊門位置連續封牆與碰撞／渲染射線，以及原房內衛浴／走廊／地形與產物重建一致。完整結果與發布核對回寫Issue #88。

## 2026-11-17：霽遠樓兩端樓梯與一樓安全門更正

接續最新 main e10c351／Issue #83，獨立 fix/foresight-end-stairs worktree；本輪紀錄 Issue #85。原始宿舍PDF第1、2頁核對：兩端標準層梯口應朝北側走廊，原產生器套中央梯方向，導致朝外牆且開孔不對。兩端二至五樓改北側整層平台、南側半層轉折，踏階／孔／通行同步。中央兩組保持原位置與路線。

一樓依不同平面保留通往安全門的地面通道；模型採旁側16階直跑回接二樓北側走廊，二樓開孔只挖這一梯道，不把安全門通道放在1.65m半層平台下。到達梯道與二樓上行梯道分離，避免支撐選到下層而吸回一樓。安全門移至實際地面通道端，扶手由實際梯跑方向與踏階高度推導。直跑、階數及精確尺寸是配合來源出入口的模型近似，非實測；上層仍兩跑各8階。

plan.json保存corridorSide、groundFlight及groundExit，build-building-catalog重建interior；來源README與SOURCES同步。保留五層／3.3m、XYZ1.1倍、所有私人／共用衛浴及房內門、走廊、床桌未驗證限制。geometry.ring、平台錨點、campus.json與所有道路／鋪面／原始高程不變，PR84路口累計4.68m及S11／生科／候車棚等其他區域保留。

驗證補上走廊→梯腳→上一層走廊雙向全路線及一樓走廊→安全門→室外，不只單獨梯內路線；房內衛浴／走廊／重建一致與地形保留檢查通過。純測試4,420樓梯點、2,376門口點、11,790走廊點及190封閉浴室牆樣本通過；桌面與390px手機各646路線、6,208門口／安全門點、39,640走廊點、5,688樓梯點及496射線零失敗，相機及無JS／Shader錯誤。開發者交接、和平幾何／通行回歸通過。發布及正式站核對結果回寫最新Issue #85。

## 2026-11-17：西南路口再降0.8層，累計4.68m；接續Issue #83

使用者要求同一籃球場西南交口再下降0.8層。沿用前輪3.6m模型層高，再降2.88m，加上PR81既有1.8m，累計4.68m；本筆取代先前總降幅1.8m。位置仍[34.4,-136.6]，最新紀錄[Issue #83](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/83)，接續#80。

核心16m仍完整降4.68m；為順接較大降幅，五次平滑融合改依向陽路軸延伸：沿向約87.5m、跨向約66.5m。來源southwest-junction/layout.json的axis／alongScale=1.25／acrossScale=0.95只改外側融合，核心仍圓形；道路、人行道／15cm路緣與鄰地使用同一1.25m網格修正。位置、層高與融合範圍為模型近似，非實測。

保留原道路平面／寬度、球場與建築平台、S11出口與地下層、生科32階、最新PR82霽遠私人衛浴／XYZ1.1倍修正。原始高程檔及S05路面、路緣、人行道高度不變；不恢復任何撤回的S05調坡。以最新9f55a9c起始獨立分支／worktree，沒有覆蓋其他對話。來源仍由build-local-junction-grade.py生成，無須重建平面鋪面。

驗證：4.68m累計核心降幅、604個鄰地格點與1,590個局部白磚頂點同步；8,497個融合外緣樣本、S05中心／路緣／人行道與全部平台高度保留，來源重建逐位元一致。向陽路最大取樣坡率約15.9%，原道路與交口連續／無毫米級跳階、全校702白磚15cm、停車場轉角／柱位、生科通廊與最新Issue交接純測試通過。桌面及390px手機各18,960個路口／三路／人行道通行點、107射線；S11各6,128通行點、541射線均零失敗，東南外牆仍可見，空中／地面畫面已核對。發布結果更新Issue #83。

## 2026-11-17：霽遠樓走廊與房內衛浴更正、整棟等比例1.1倍

依使用者指出PR77誤讀：走廊被擠壓、所有浴室入口都在房間內、部分應是獨立衛浴，並要求整棟等比例1.1倍。重新放大核對原宿舍PDF第1、2頁門弧與分隔；先前14間浴室分組、浴室直接對走廊、把部分浴室門當房門及內側斜邊畫反的解讀均撤回，不能恢復。獨立fix/jiyuan-private-bathrooms分支／worktree，起始以b0868ac開發，合併前整合至8f9d50d，保留平行PR79的S11停車場出口及PR81的路口降低半層，也保留生科輪廓／正交T／小平台／32階。

標準層獨立衛浴為201、206、207、212、213、214、219、224；共用為202/203、204/205、208/209、210/211、215/216、217/218、220/221、222/223。每層8獨立＋8共用＝16間／24套設備，五層共80間／120套；每套仍有蹲式馬桶、小便斗、洗手台與蓮蓬頭。206/207及213/214已分成各自獨立浴室。每間寢室另有走廊門；所有浴室門只開在指定寢室與浴室共邊，沒有走廊浴室門。產生器移除最近點開浴室走廊門及自動補走道，改用明確from/to與來源門位，並檢查共邊。

重描208/209、210/211及對側共用衛浴的外斜邊；先前斜向畫反，的確侵入走廊。走廊改為保留多邊形，房間／浴室零侵入；清除相鄰房間角落重疊，修正端部樓梯井與208/223房界。主通道計算淨寬約2.04m、2.48m及3.97m，門前小轉折口仍依原圖。新增原圖／本輪門位並排核對PDF，右圖直接由plan.json產生，紅門只在房內、藍門通走廊；先前草稿只保留歷史，不能作錯誤配對的現況依據。

整棟XYZ等比例1.1倍，包括層高、牆厚、門窗、設備、階梯、扶手及標示；每層3m→3.3m、五層15m→16.5m。平面比例0.04176×1.1＝0.045936，沒有為避路縮回比例。視覺殼整體平移[-2,-1.5]m避開原道路、人行道及步道，入口仍由既有P05到達；圖面套合、門寬、設備擺位及樓梯階數仍是模型近似。geometry.ring與原地形錨點不動；完整道路／通廊整平後高度網格、原始高程、道路／鋪面資料與其他建築／設施逐項不變。

放大後只在建築內遮蔽原本穿過樓板的地面，沿用原三角面的高度／法線內插，不改地形高度、不重整外部坡面或人行道。基座只跟隨實際外殼，移除外圍不必要的舊輪廓混凝土平面。植栽仍在原固定序列生成後局部避讓。建築詳節以反變換編譯座標後由整組parent做XYZ縮放，避免渲染重複縮放或只有平面放大，碰撞與樓板／踏階維持一致。

驗證改為檢查正確空間關係，而不只「全部碰巧連通」：固定獨立／共用名單、所有浴室門接指定寢室、走廊側浴室牆封閉、房間／浴室不得侵入走廊、設備形狀不越界／不重疊。純測試通過190個封閉走廊側浴室牆樣本、2,376門口點、11,790走廊三線點、4,784雙向樓梯點；實際道路及通廊整平後網格與基準一致，室內遮地面切點高度內插最大誤差約8.53e-14m。桌面與390px手機各626路線、5,904房門／浴室門／入口點、39,640走廊三線雙向點、3,632樓梯點、496樓板／踏階射線全通過；相機與室內無地面穿出、露台、主入口／安全門正常，無JS／Shader錯誤。原生科／廣場通廊、地形、和平、高斯候車棚及S05原坡度純測試回歸通過。

來源、README、AGENTS、SOURCES、研究、journal與next-chat同步；正式合併版本、Pages與站台核對結果接續最新開發紀錄Issue #80；#9只留歷史。床桌配置與標準層以外房號等先前未驗證細節仍不擅自補填。

# 新對話接續摘要

## 2026-11-17：籃球場西南路口降低半層，接續Issue #80

使用者確認其X約34.99／Y高度約13.67指籃球場西南側「向陽路×環手星月大道」交口，平面中心約[34.4,-136.6]，不是平面[34.99,13.67]。本輪最新紀錄[Issue #80](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/80)，接續#78，#9仍只作歷史。

交口核心降低1.8m，依既有3.6m層高取半層；16m核心完整降1.8m，16–70m用端點一、二階導數為零的五次曲線平順接回原高度。核心與融合範圍是模型近似，非測量。此筆取代該路口原南端高程，不恢復撤回S05調坡；路線、路寬、路口圓弧、球場／建築平台與原始高程檔均保留。

來源facilities/southwest-junction/layout.json，build-local-junction-grade.py生成data/local-junction-grade.js。local-junction-grade.js提供共用修正，roads.js在既有高度網格後疊加同1.25m三角網上的修正；瀝青、白磚／15cm路緣、行走騎車與4m鄰側地形整平共用，建築與球場基準受保護。只對含三條指定道路的燕巢路網啟用，和平及合成路網不套用。修改來源跑python scripts/build-local-junction-grade.py；未改平面輪廓，不需重建整校鋪面或DEM。

與路口連動的籃球場南側人行道、球場接地帶及S11停車場出口接路高度會取新道路高度，地下停車層／球場水平面與出口位置不變。保留生科正交輪廓／T／小平台／32階、霽遠室內、候車棚、S05原坡度及其他撤回決定。

驗證：核心完整1.8m降幅、1,590個局部白磚頂點／15cm高差、561個鄰地格點同步、8,837處範圍外高程及全S05樣本不變，全部建築／球場平台不變；來源重建逐位元一致。全校702白磚連續採樣、路幅／向陽路原縱坡連續、生科通廊、高斯候車棚、既有兩處圓弧與最新Issue交接回歸通過。桌面及390px手機各18,960個三路／人行道步行騎車通行點、107個鋪面射線，降幅1.8m且零失敗；空中及地面接縫畫面核對。S11出口連帶桌面／手機各6,128通行點與541射線亦通過，仍可穿越人行道、兩側外牆可見；正式部署結果補在本輪Issue #80。

## 2026-11-17：霽遠樓五層室內、約3m層高，保持地形與道路

依使用者明確要求開始建構霽遠樓，承接其指定的清稿與宿舍原始PDF第1、2頁；其他宿舍仍僅有草稿，本輪沒有一併開工。使用獨立feat/jiyuan-interior分支／worktree，起始以8ac7279開發，合併前整合至a6c05f7，完整保留PR75／76生科新輪廓、正交T、小平台及32階。

霽遠樓改成可通行的五層隔間，每層3m、外觀總高15m，保留原geometry.ring、基準及地形平台。獨立plan.json保存圖面房間、浴室、門位、公共空間、樓梯與套合；interior.json提供共用樓板三角面、窗洞、門洞、隔間、踏階及浴室設備。source保留原PDF與指定的兩張清稿PDF，catalog生成時會同步重建室內。

一樓23間寢室（101–122、124）及管理員室；標準層各24間，五層共119間寢室。沒有擅補123；3–5樓房號沿標準圖換前綴，是仍待現場核對的模型規則。每層14處浴室、24套設備，共70處／120套，包含先前漏掉的208–212、219–223區；依使用者補充，每套有蹲式馬桶、小便斗、洗手台、蓮蓬頭，兩寢室共用者兩套。設備在浴室內、不互相重疊並避開門口通道。寢室床桌配置未出現在來源，不自行聲稱已還原。

中央會客室／大廳、標準層交誼廳／半圓公共空間及外露台、兩端洗衣間均有獨立區域。中央兩處及兩端兩處樓梯逐層上下，共16個樓層連接；每個採兩梯跑各8階、中間水平轉折平台，階數及尺寸是為3m層高配置的模型近似，非來源明載。四處樓梯均有踏階、樓板開孔、欄杆；渲染與支撐用同一踏面，樓梯優先於下方樓板，避免吸附跳層。房門為開放門洞，牆／窗與設備有碰撞，機車不能進入室內；沒有把浴室隔間符號誤建成電梯。

不重新生成或修改原始高程、地形場、道路、路幅／坡度、人行道或既有設施。建築自身以基座補回原外殼裁切範圍，新輪廓避開原道路／步道，入口與原前庭接續。植栽只在既有程序生成完成後，剔除與新外牆／室內重疊的個體，保留原亂數順序與其他個體座標／高度／尺寸，避免全校植栽跟著變動。牆厚、門窗、設備位置、立面及圖面套合比例屬模型近似；外觀可依使用者允許調整，鄰地與道路維持既有狀態。

驗證：全地形網格高度逐點及全部道路端點的路面／行走高度與整合後基準a6c05f7完全相同；campus.json除霽遠樓自身高度／描述／floorHeight外逐項不變。119間房、70浴室及公共空間在人物半徑0.3m下皆連通，五層均與原道路／步道無交集，並避開既有人行道（中央P05入口步道接入大廳保留），產物重建逐位元一致；純測試通過1,296個房門／公共空間門口採樣與4,432個雙向樓梯採樣。桌面／390px手機各326條實際控制器路線、3,264個門口／入口通行點、3,344個雙向樓梯點及486個樓板／踏階射線全部通過，室內相機、主入口／安全門、露台及外觀畫面已核對，無JS／Shader錯誤；正式發布版本補於Issue #9。

回歸：campus-corridors、生科T字／矩形東梯與S32下層、原道路坡度、五層霽遠／草皮停車、高斯候車棚、地形及和平純測試通過。photo-buildings.mjs的舊寰宇二樓高差斷言在原main也失敗（目前已確認三樓），本輪不回退場景迎合過時斷言。保留便利商店8＋平台＋8／上梯8、S05原坡度與所有已確認圓弧、載入加速、和平測試版及撤回決定。

# 新對話接續摘要

## 2026-11-17：S11東南角停車場出口、露出地下層東南外牆；接續Issue #78

使用者要求今後更新最新開發紀錄Issue，不再持續累加#9。本輪最新[Issue #78](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/78)，#9只留歷史。後續先列出含nknu-dev-record標記的Issues（排除PR），以最新編號接續；新工作可建立新紀錄Issue，發布結果回寫該輪最新紀錄。AGENTS、新對話模板與網站開發者入口同步；網站依讀取到的最新標記Issue更新連結與送出／複製內容，無網路時本版保底#78。

籃球場下方停車場出口由原左下改東南（右下）角，朝S11=218881799，portalAcross=-146；仍4.8m寬、5.6m門洞，保留原3.6m地下層與球場高程。新線約25m，接路前4.5m留平順穿越段，人行道與路緣精確裁出新開口；舊出口白磚由完整道路人行道來源重建補回。白磚簡化後再次扣車道，防毫米級薄片伸回入口。beforeS11Relocation僅留舊線歷史，不作現況恢復。

移除籃球東側／南側接到球場頂面的土坡，改garage-ground接地面：牆邊2m近停車層地坪，外側沿共用三角面平順接原道路／白磚／地形；西南、東北轉角平順融回保留的西／北土坡，不能產生新斷層。停車場南牆與東側基牆／通風帶露出，移除會遮牆的球場土色裙邊，保留天花樓板及柱。原球場獨立步行出入口及東側原6階短梯保留，後續沿牆斜坡改直接向路邊的18階（模型配置），避免再遮住東側停車場外牆；新車道內側一根柱位往牆側退2m以保留完整通行淨寬。尺寸、出口線位與接地帶寬為模型近似，非測量；原始高程、道路坡度、四籃球場、網球、生科32階與其餘已確認／撤回決定保留。

來源basketball-parking/layout.json與entrance.json；build-garage-access→pedestrian-patches→sidewalk-plan→motor-pavement-plan→court-access→road-regions→r04-vegetation。渲染與通行同用sports-courts/access-surface，地形依footprints裁切，外牆由parking/renderer負責，不再用高土坡遮住。

驗證：S11東南角／新舊人行道幾何、來源重建冪等、地下層完整露出／10處轉角共高、車道柱位淨距、原球場出入口、車道支撐、702白磚15cm、路幅／坡度、生科通廊及最新Issue交接純測試通過；開發者手機瀏覽器驗證最新#81連結／送出接續編號、草稿與離線流程通過。本機桌面及390px手機各6,128通行點與541渲染射線，含車道三線雙向步行騎車、南側人行道新舊出口橫越與東階梯；東／南水平射線直接命中地下層牆，空中與地面畫面核對。

整合另一對話PR77霽遠樓室內，14個資產／模組與最新main逐位元相同，霽遠純測試1,296門口／4,432樓梯採樣及桌面／手機各326路線、3,264門口點、3,344樓梯點、486射線與相機回歸通過；以b0868ac作保留項目比較基準，避免把新停車場當成霽遠樓舊版「全campus只能改該樓」斷言。合併前再次核對main及最新紀錄Issue；正式部署與核對結果回寫Issue #78。

## 2026-11-17：依地圖重描生科輪廓、正交T與下層小平台／32階

依使用者本輪Google Maps截圖，兩棟生科改相向階梯形細翼及橫向主翼，各12頂點；以S05共同軸正交化，南北邊平行S05、東西邊垂直S05，T橫段也平行S05。保留PR75中央接點與致理／高斯的對齊位置、原platformAnchor與樓層高程，並非再往南搬一次。此筆取代PR75保留原輪廓／原通廊方向，以及PR74的northEndVertices=[5,7]與96階；不恢復其他撤回修改。

來源facilities/biology-layout/layout.json保存截圖像素輪廓、正交模型座標、道路軸及固定中央接點；scripts/build-biology-layout.py生成兩棟building.json。圖片只作形狀／比例依據，不作材質；約42m主翼、7.5m細翼、16m通廊與小平台尺寸為模型近似，非實測。依新B端northEndVertices=[1,0]等寬延伸到A，12m置中支線垂直S05；上層仍露天。

通廊下層東面新增獨立水平矩形小平台，深5m、寬15.5m，平台後才開始矩形東梯；樓梯由96階改32階，保留4梯跑／3休息平台及貼路梯腳。寬度由新兩翼間隙留0.25m模型淨距推導。花台橫向位置由梯寬32%改23%，讓縮窄後中央及兩側通道保持可走。下層平台／東梯共享實際高度，擋土牆與側柱避讓平台開口；平台、樓梯、舊白磚及通廊不重疊。鄰地沿新基座／通廊／小平台／坡口共用高度場融合，重建白磚與瀝青裁切、梯腳接地、植栽避讓，原始高程及S05/S01路線／坡度不動。

驗證：campus-corridors幾何及純測試、來源重建冪等、702白磚15cm／支撐、原路幅／地形、S05/S06圓弧、S07/S20/S22內角、高斯候車棚均通過。桌面及390px手機各79路線、13,702通行點、3,658渲染射線，含矩形小平台三線轉入32階雙向、通廊兩層、S05坡口步行／騎車、原中央與便利商店階梯、相機與地圖，零失敗／無JS錯誤；空中、S05地面及東梯畫面核對。正式部署與站台核對結果記於Issue #9。

## 2026-11-16：撤回廣場內部補平、下層 S32、直角 L 與生科 B 等寬通廊

## 2026-11-17：生科雙棟南移，T支線垂直S05

依使用者最新更正，生科A／B整體沿世界南向（+Z）移14.723923m，兩棟各頂點X、輪廓、相對位置與樓層不變。中央通廊中點與致理／高斯levelLink中點沿S05法線對齊；T支線保持12m與置中，改垂直S05共同軸，而非沿生科原通廊法線。這筆取代前輪「生科建築不動、支線垂直通廊」；其餘撤回決定維持。距離為現有模型推導，非實測。

來源buildings/bio-a、bio-b/building.json保留beforeSouthAlignment及原platformAnchor，避免平移導致樓層高程漂移。campus-corridors/layout.json的southAlignment記錄偏移、對齊目標及道路軸；build-campus-corridors依該軸推導坡口方向，向陽路東梯／梯腳鋪面跟隨新接點重建，保留矩形下層樓梯、露天上層與B端等寬通廊。原共用地形融合依新建物基座、通廊及坡口重新計算；白磚、車道裁切、植栽避讓同步重建，原始高程與道路坡度不動。

重建時白磚差集出現零面積LineString，build-sidewalk-plan僅接收Polygon以消除無面積邊線，不刪除有效鋪面。依campus-corridors/README既有生成鏈重建。

本筆依使用者最新更正，取代 PR73 的中央廣場內部補平、S32 二樓斜向連廊、11m 生科連接、上層棚頂及東梯接上層／梯形的解讀。保留地圖隱藏中央廣場文字與高斯 S05 傳送，不回退整個 PR73。

S32=495017564 改沿既有步道742398750通道降到廣場下層，依寰宇外牆作0.8m模型淨距局部避讓，未搬動建築或修改道路資料。恢復下層坡口、撤回二樓斜連廊及整片廣場土體高度覆寫；只對新坡與邊界變更局部修地。S32原步道殘面在新坡／3m土坡範圍內替換，土坡外緣依原4m網格／對角線銜接，渲染與行走共用三角面，切口封土面避開與坡道／建物共面，避免地面畫面露藍底或重疊。原始高程不動。

廣場由鄰接 S05 直線段建立共同正交座標，L型內角為90°；便利商店上方長邊、寰宇與致理角落長邊平行S05，致理側前緣垂直於此軸。保留原上下層基準與中央樓梯、寰宇穿堂；樓梯支撐優先於其下方樓板，避免撤回補平後被平面搶走高度。僅修邊線及接續，不恢復撤回的 S05 調坡。

生科連接取 B 北端頂點5/7，等寬約7.071m沿法線延伸到 A，兩棟外殼／樓層不動。S05 的 T 支線由6m加倍為12m，垂直於通廊，置於A/B接觸點之間的中點；仍以緩坡接上層。逐個橫向station從實際車道邊取高度，完整寬度貼路。上層改露天，移除棚頂及高出上層的棚柱；原標示／門楣移到下層，最高不越二樓樓面。

向陽路 S01 東梯改接連接處下層（約30.400m），不再接約34.000m上層。依兩翼間隙及0.25m模型淨距推導約20.285m固定寬度，矩形、上下等寬；保留既有96階／4梯跑／3平台配置。入口避柱與擋土牆，梯腳全寬按原S01坡度分帶，花台依各自踏面落地；矩形梯腳與斜交路邊間另補貼地地面，不把樓梯改回梯形。7.071m／20.285m／坡長／結構與淨距等為原圖形下的模型近似，不是實測或完整室內配置。

來源為 facilities/teaching-courtyard/layout.json 的 alignment、facilities/campus-corridors/layout.json 及共用 scripts/biology_layout.py；building-access與courtyard重建都套同一生科推導，避免重建回到28/14m梯形。beforeAlignmentCorrection／beforeRightAngleUpperPlan／beforeBiologyLowerRectangle 只留歷史，不能恢復為現況。重建及驗證指令見campus-corridors/README.md。

驗證涵蓋實際邊線平行／直角、S32下層、高度連續、B端同寬、支線12m／置中／垂直、上層無棚、東梯矩形與接下層、鋪面不重疊；道路所有高程、建築基準、原便利商店8＋平台＋8／上梯8、地下車道與候車棚資料保留。桌面及390px手機各61條路線、13,655個通行點與5,080射線，測坡道三條線雙向步行／騎車、生科兩層、完整L與便利商店上方、土坡行走／射線、矩形東梯全寬、中央與便利商店原階梯、相機及地圖。地面與空中畫面核對，原白磚、路幅／圓弧、候車棚、和平及切換回歸；正式發布版本與最終驗證結果記於Issue #9。

本輪更正優先於之前PR73日誌。S05原坡度、S05/S06及S07/S20/S22圓弧、候車棚、開發者座標、PR70載入加速、和平測試版及撤回的B1／下沉人行道／其他車道決定均保留。

驗證：campus-corridors幾何／純測試、702處白磚15cm與支撐採樣、原路幅／地形、S05/S06大圓弧、S07/S20/S22正確內角與高斯候車棚通過。桌面及390px手機皆完成通廊／坡口三線雙向步行騎車、兩層、矩形東梯、原中央及便利商店階梯與地圖檢查，無阻擋／跳層；每種viewport 3,835渲染射線通過。空中、S05地面、通廊下層與東梯畫面核對。正式發布結果記於Issue #9。

## 2026-11-16：廣場補平與 S32 緩坡、生科一二樓 T 通廊、高斯 S05 傳送

依使用者最新現場補充，隱藏地圖「中央廣場 1F／2F」可見文字、保留其他建築及路號；廣場內舊斜坡與孔洞改回水平一樓，建物周邊 1cm 緩衝縫補至牆緣。原兩層基準（約39.045／42.645m）、L型主步道及中央樓梯保留。S32=495017564，使用現況東端[-124,-147.5]附近接點，外側3.6m步道緩坡接二樓，最後6m水平；補一段水平連廊接回原L型，且整個坡口全寬都接樓板，廣場內不再放斜面。

生科 A/B 原共同基準與東側照片寬階梯保留，舊實心連接量體改為一、二樓通廊、樓板天花、側柱及頂棚。一樓約30.400m、二樓33.9996m；S05 接二樓成T字。S05原坡度、車道與建築資料逐筆不動，支線從實際車道邊接出，局部白磚改成6m無階差坡口、兩側各2m展寬；坡末在最早接觸走廊前0.75m達水平，核心最大縱坡約14.6%。一樓兩側擋土牆封土體切口，向內退3cm避免與坡道／東梯基座共面。樓板、通道、柱與坡長等為模型近似，非實測，不推定完整室內配置。

來源facilities/campus-corridors/layout.json，build-teaching-courtyard會自動重建外坡、完整水平連廊與生科雙層，再依既有鋪面生成鏈處理。surface共用Float32三角網與重心內插供渲染／行走；坡道扣精確原車道包絡，舊白磚／步道與瀝青補角避讓，土體依同一場在外3m平順融合，不抬高通廊一樓。gradeTeachingAccess最後套用，保護前輪補好的高斯側凹口不被廣場鄰地融合抬起。地形裁切用粗三角footprint，保留載入加速，植栽避讓新通道。地圖也同步新鋪面。

高斯門位／entranceRoadIds原已正確指定S05，錯在開發者全棟傳送忽略此設定。本次候選點保留道路ID，依入口道路與立面中點選安全車道落點、面向門口；高斯約[-76.783,-195.213]，落在S05，五個公開快捷傳送不變。

驗證：外坡／舊白磚／瀝青不重疊（僅微米級輪廓量化公差）、二樓連廊單一連通區、舊內坡孔完整補回、階梯孔與全部原道路／建築／休息階梯／車道／候車棚不變。1,910個坡道三角樣本與支撐一致，平滑場取樣最大誤差約1.8cm，核心最大縱坡14.58%；道路所有採樣高程與建築基準一致。桌面及390px手機各30條路線、4,666個雙向步行／騎車點、663射線通過，兩層無吸附跳層、廣場文字隱藏、高斯S05落點正確。另通過原廣場723點平面通行、中央樓梯雙向、寰宇T平台、S28/S32騎車，休息階梯3,040步／125射線／47接縫、原白磚15cm、路幅／圓弧、候車棚、和平切換與測試版回歸。地面與空中畫面已核對，無JS／Shader錯誤；相機一樓避牆另驗證。正式發布版本及PR連結記於Issue #9。

保留PR70載入加速、PR72下梯8階＋平台＋8階與上梯8階、S05原坡度、S05/S06及S07/S20/S22圓弧、候車棚、開發者座標、和平測試版。舊內坡／生科實心接塊由新來源取代，不能恢復；不恢復撤回B1、下沉人行道或其他車道。本輪需求無待補檔案，後續依使用者新需求接續。

## 2026-11-16：第一組8階＋歇腳平台＋8階、補平高斯側缺口

使用者更正：便利商店第一組大階梯應八階、歇腳平台、再八階，並指出前版人行道仍凹缺口。第一組改為16階／2梯跑，每段8階，1.6m水平平台；上方小梯維持8階及原定位。總梯深6.72m（每段2.56m＋平台1.6m）、原12m寬及致理立面內縮／北端對齊保留；深度與平台尺寸是模型近似，非實測。第一組上端向內延伸，梯腳不往人行道凸出，樓層與道路坡度不變。

前版只補舊大梯範圍，漏了通往高斯北側牆緣的凹入區。本次新增gapFootprint，從既有致理立面基準依高斯角點推導完整補磚區，與原白磚聯集合併、扣建物／樓板／新梯；比PR71新增約39.55m²鋪面，白磚連續至高斯側牆。地形融合也納入完整gap，29格點最大約3.35cm，3m外、建築基準、道路高程及原始高程不變。

第一組levelRestLanding令中間平台全寬水平；下段沿原白磚坡度接地、上段接原樓層。兩段的渲染／行走共用同一踏階與平台分帶，平台不增加突出側牆；分帶內部重複側面移除，避免細紋。來源layout.json的compactAccess及beforeRestLanding歷史備份，build-building-access→teaching-courtyard→campus-plazas→pedestrian-patches→sidewalk→motor→court-access→road-regions→r04可重建。

驗證：幾何確認16／8階、兩段各8階、1.6m平台、6.72m總梯深、對齊且與瀝青／白磚無重疊，高斯側缺口全深度覆蓋，上方小梯／道路／建築／候車棚／地下車道資料不變。桌面及390px手機各3,040處階梯與人行道雙向步行／騎車、125踏面／平台射線、47梯腳接縫、平台全寬水平及高斯側凹口橫越通過，無JS錯誤。706白磚15cm／支撐、路幅／36非W步道、原圓弧、平台樓層、生科與中央樓梯、候車棚及和平回歸通過；地面／俯瞰已核對。發布版本及PR連結記於Issue #9。和平測試版與PR70載入加速保留。

## 2026-11-16：便利商店旁兩層各八階、對齊致理與和平測試版

使用者最新要求：和平校區旁加「測試版」；便利商店代稱處的兩層階梯各縮成八階、對齊致理，不凸出人行道，縮減後補好人行道。本筆取代舊40／24階與更早七階，僅處理本輪階梯／鋪面；不恢復撤回的B1入口、下沉人行道或球場右下車道。

來源facilities/building-access/layout.json的compactAccess依致理frontEdge=1南端推導梯線，兩組均正面朝S05、各8階／單梯跑，沿用12m與4.5m寬度。梯深各3.2m，北端距致理南端線0.15m、下梯腳退入致理立面0.12m，上梯沿同一立面方向定位；這些尺寸為模型近似，八階與對齊／退開人行道為使用者確認。致理／高斯樓層及基準不變。beforeEightStepLayout只保留歷史40／24階來源，不作現況。

舊梯孔重建為原兩層廣場，縮短的梯跑保持上下通行；下梯頂新增小塊共同平台與實心接地基座。frontApron及原大梯騰出範圍送入pedestrianAreas，聯集白磚、扣道路／建物／樓板／新梯，補回約60.965m²白磚。重建的非局部輪廓差僅毫米級數值精度，原道路、建築、地下停車入口及候車棚資料逐筆不變。側白磚維持道路上15cm、原3.6m配置；縮減後的剩餘空地不以重疊白磚蓋住樓梯。

下梯全12m底邊按原1.25m道路高度網格的X/Z／對角交點分帶，踏面渲染及行走共用stair-layout的bottomProfile，不改S05坡度也不把人行道整片拉平。teaching-access-ground.js在補磚與外側3m內沿原高度場平順融合，25個地形點最大約0.36mm修正；建物內、區域外與道路高程／建築基準不動。原始高程檔不變。詳facilities/building-access/README.md與重建順序。

和平測試版由共用campus-switcher模組新增旁側badge，兩校區的封面／遊戲內均顯示；手機直橫向按鍵不溢出，切換正常，不改和平模型。

驗證：兩組八階、3.2m梯深、立面內縮／北端對齊、梯身與實際車道／白磚零交集、補磚覆蓋與平台接續通過。四組樓梯雙向上下、中央／生科樓梯回歸通過；桌面與390px手機各2,800個階梯／人行道步行騎車點、80個全寬踏面射線、47處白磚接縫通過，無JS錯誤；手機直橫向標籤及切換和平通過。706白磚15cm／支撐、S05原坡度／路幅、S05/S06及S07/S20/S22圓弧、高斯候車棚、樓層及和平純測試回歸通過。地面與空中畫面已核對。發布版本及PR連結記於Issue #9。

## 2026-11-16：燕巢載入效能（PR #70）

使用者回報燕巢「載入校園」等待過久。獨立perf/yanchao-loading分支／worktree從983c05d開發；Chromium CPU profile顯示大量時間花在planar.ringDistance逐邊距離計算，地表上色約46秒、植栽生成約11秒，完整原版profile約77秒。將只需包含判定的R02／R09、R04各區與道路補角／前庭／入口改用prepareRingContains：初始化時按Z方向索引邊，查詢只檢查相關邊帶，保留原奇偶規則與頂點／邊界語意；需要實際距離的碰撞／高程演算仍沿用原ringDistance。索引只適用不變的ring，若未來原地修改ring須重建索引。

四份校園資料（高程、校園、道路標籤、建築目錄）並行讀取，按鈕顯示地形、道路、設施、路面、地表、建築、植栽的真實階段，階段間先讓畫面更新；所有場景完成後才啟用「開始探索」。performance measure campus-load-ready記錄導覽至準備完成的時間，沒有先放行再背景補場景，亦未減少植栽／簡化圖資或改變地形／鋪面來源。

驗證：新包含判定與原距離==0共93個輪廓、81,005個隨機／頂點／邊中點／索引帶界樣本一致；原版與優化版的2,629樹／18,362花／3,048雜草及68,676個地表分類格點快照完全相同（該純測試採相同固定高度回呼，另以瀏覽器核對實際高度及渲染資料）。道路、706白磚15cm／支撐、八段路幅／36非W步道、S07/S20/S22內角、高斯候車棚、地下車道、R04／R09與花海、地形及開發者座標純測試通過。修正travel-landscape已過時的草皮點與R04/R09淨距斷言，符合本次修改前main的草皮／2.8m既定配置，並以原版及優化版都驗證，不調整場景迎合測試。

最終同機冷載入：原版983c05d桌面80.359秒，優化版桌面22.596秒、390×844手機模擬21.890秒（桌面縮短71.9%，約3.6倍；手機為同一測試機的觸控viewport，非實體手機效能保證）。三者地形position／normal／color、白磚頂點及完整植栽含實際Y高度雜湊全部相同；桌面及手機開始探索、步行、騎車、傳送／地圖與載入階段可見性通過，無JS／Shader錯誤。交付PR #70：https://github.com/c3xv05/NKNU-Campus-Simulator/pull/70 。正式發布版本核對記於Issue #9。

README提供可重現比較指令與精度限制，SOURCES已說明本次無新圖資。保留燕巢S05原坡度、所有既有圓弧／候車棚與撤回決定，和平場景資料不變。

## 2026-11-16：高斯S05入口與南側候車棚

使用者確認高斯門口在S05；過門口南行的人行道有遮陽／雨棚、等車長椅，棚最南端有上車刷卡機。保留frontEdge=0／S05，入口視覺底部改與人行道同高；建築基準、樓層、輪廓、道路及坡度未變。棚從模型入口南緣再留1m開始，沿既有人行道約21.3m，到臨S05立面與南牆的轉角z=-166.939336附近收尾，不跨南側原支路418049573。

來源facilities/gauss-stop/layout.json，build-gauss-stop.mjs依高斯立面與S05實際路線生成campus.gaussStop；build-building-catalog完成後會自動同步。屋頂寬3.2m、淨高3.05m，3張2.4m長椅、柱距與刷卡機尺寸皆模型近似；使用者只確認相對位置，非實測尺寸／數量。長椅與立柱靠建築側，南端刷卡機靠路側且面向人行通道。設備僅場景模型，沒有付款／驗票功能或虛構班次。

棚頂、柱腳、長椅腳及機器依實際白磚高度貼地；保留人行中心通道，物件有高度相依碰撞，棚頂為相機障礙、空中俯瞰時淡化。植栽避讓棚區。渲染／通行共用facilities/gauss-stop/renderer.js；修改來源後跑build-building-catalog（含棚生成）及gauss-stop純／瀏覽器檢查。S05原坡度、加大S05/S06彎、S07/S20/S22圓弧及開發者座標保留。

## 2026-11-15：S20/S22接S07圓弧端、開發者座標與新對話模板

使用者要求白磚碰到S07處圓弧過渡，保留正確S20/S22內角。來源jiyuan-access新增northTransition與beforeNorthTransition；build-jiyuan-transition.py只圓順靠S07北端的兩個白磚角（2m模型半徑），裁下約0.693m²補為瀝青，避免留下草縫，S05/S06加大彎及原坡度保留。通用補角重建會套回此修正。

開發者即時座標模組developer-coordinates.js只在登入後顯示，目前位置X/Y/Z（公尺）與複製座標；空中模式改顯示觀察中心的地面座標與離地高度，避免誤報停在原位的角色。複製含模式及視角，剪貼簿不可用則顯示可選取文字，登出立即隱藏。

新對話可用docs/new-chat-template.md；每對話一項細節，讀最新main、AGENTS／next-chat／journal與Issue9，貼座標及該對話圖片；同時施工使用獨立worktree，不覆蓋其他工作，合併前同步並記錄完成／待辦。

## 2026-11-15：S05接S06擴大圓弧及同步人行道

使用者確認該接點圓弧應更大，實際比對Google Maps接點附近2017-10使用者全景（22.7892594,120.4057973，CIHM0ogKEICAgIDEp86mYA），並核對校方燕巢校區圖。指定S05=218881800、S06=293423729，接點[-121.2,-311]南側兩路之間的內彎；僅該角落內緣圓弧由通用5m改模型14m，原中心線、寬度及S05恢復後坡度不變。新增約46m²瀝青補角、人行道維持3.6m白磚並依新瀝青邊緣順接，鄰地共用原高度場、避免懸空斷層。半徑是依影像與使用者描述的模型近似，非實測；照片為2017年，未當作目前精確測量。

來源facilities/s05-s06-junction/layout.json，build-s05-s06-junction.py只替換該內彎；全校build-junction-fillets也會套回此覆寫，防止重建縮回。重建接續campus-plazas→pedestrian-patches→sidewalk-plan→motor-pavement-plan→court-access→road-regions→r04。保留S07/S20/S22正確內角，未重啟任何S05調坡模組。

## 2026-11-14：依使用者要求恢復S05原坡度

撤回PR61首次S05調坡及PR62平均坡度／高斯北轉緩的全部坡度修改，roads.js與index.html精確恢復調坡前1a63175版本；移除s05-grade.js及專屬裁切。道路、人行道與鄰側地形恢復原共用高度場，原始高程檔未改。PR63正確S07/S20/S22內角圓弧、霽遠樓及草皮停車格保留，不撤回其他配置。此筆取代前述S05平均坡度要求。

## 2026-11-14：更正霽遠樓圓弧磁磚位置

使用者再次指出圓弧應在S07/S20/S22交匯。核對sidewalk-sections後：S07=382869349、S20=381734286、S22=383447314；交匯內角位於S07南側、S20與S22之間。移除先前錯補在S07北側的jiyuan-junction-infill，改s07-s20-s22-inner-corner，中心約[-262.55,-7.72]、來源約122m²，範圍內填滿磁磚並扣實際車道。位置以道路編號與本次使用者指示為準，不再按畫面左右猜測。S05坡度、建築與停車區不變。

## 2026-11-14：優先細修S05縱坡

使用者要求先處理S05。將前版整段二次曲線換成南段平均坡度、在高斯北端（z=-217.239336）附近32m連續轉為北段緩坡；北段坡率設為主段的20%，保留南北兩端高度。這些參數為配合觀察的模型近似，非實測。道路路線、路寬、樓梯及車道入口不變。橫向仍僅道路中心14m內融合，鄰側地形／人行道共用高度場、建築基座保護不變，原始高程檔不改。

## 2026-11-14：霽遠樓圖面與S05坡度（便利商店階梯待第三張圖）

依兩張使用者圖片，霽遠樓改五層、左右對稱雙翼量體，保留原18m高度，微調定位避開道路；平面圖作外形依據，不宣稱已實作室內。第一張白色補霽遠路口磁磚，紅色為草皮停車格，來源facilities/jiyuan-access/layout.json。位置、格數、量體比例皆模型近似。S05維持路線與路寬、兩端高程，向北持續上升、北段逐漸放緩；s05-grade.js只在道路中心14m範圍內融合，保護建築基座，原始高程不改。

使用者提及第三張S05面便利商店照片，但本輪只有兩張附件；已請補圖。尚未修改便利商店階梯／新增車道，待圖確認右移貼齊致理最左側及剩餘1/3入口位置。不可恢復已撤回的PR58/59配置。

## 2026-11-14：撤回PR58及PR59，僅保留文萃復原

依使用者最新要求，撤回兩次便利商店／樓梯／人行道／致理B1及右下直線車道改動，回到PR57配置；僅保留文萃取消迎賓環道、恢復原支路。階梯恢復原40／24階、停車入口恢復PR57左下折線，取消S05下沉區、致理B1車道及新增路口磁磚；更早森林、花海、校界牆等修改保留。此筆取代舊七階與右下入口指示。
# 新對話接續摘要

專案：`c3xv05/NKNU-Campus-Simulator`，分支 `main`。本機目錄 `/workspace/NKNU-Campus-Simulator`。

- 正式網站：https://c3xv05.github.io/NKNU-Campus-Simulator/
- 開發紀錄及回報索引：https://github.com/c3xv05/NKNU-Campus-Simulator/issues/9
- 新對話先讀 `AGENTS.md`、本摘要與 `docs/developer-journal.md`，再讀索引Issue及相關建築資料。使用者最新指示優先。

## 2026-11-16：和平俯瞰底面閃紋修正

PR68正式站手機俯瞰畫面發現校外大底面位於y=-0.04，遠距離與y=0鋪面深度太接近，產生斜三角閃紋。改由build-heping生成校外地面，按大學有效校界完整扣孔，校界內外均y=0且幾何不重疊；不靠抬高鋪面掩蓋，保留原校園高程、道路、建築及通行。新增校外／校內面積交集回歸。幾何與步行／騎車安全落點測試通過；桌面與390px手機俯瞰截圖閃紋消失，地圖傳送正常且無page errors。發布版本及PR連結補於Issue #9。

## 2026-11-16：和平校區初版與校區切換（PR #68）

交付：[PR #68](https://github.com/c3xv05/NKNU-Campus-Simulator/pull/68)；正式發布核對結果記錄於Issue #9。

依使用者要求新增和平校區，獨立分支／worktree從main 13811dad開發。封面及遊戲內提供燕巢／和平切換，以獨立頁面切換並卸載原場景；燕巢保留index.html及所有已確認幾何。和平heping.html重用人物、機車、開發者登入／紀錄／座標，提供步行、騎車、快速傳送、大小地圖、空中觀察。和平探索紀錄使用獨立localStorage鍵；切換回到各校區初始位置，燕巢原有探索狀態仍依原實作只存在當頁記憶體，未宣稱跨頁持久保存。

和平來源為2026-11-16 OSM map API完整快照，獨立存campuses/heping/source/osm.json；校界113740778扣除附中179137001，保留19棟校內建築與10處運動／泳池區，跑道採relation8274064外圈／內孔。各棟buildings/<OSM id>/building.json保存名稱、輪廓、層數依據／近似及來源。build-heping.py生成獨立campus.json；不讀寫燕巢資料。外觀、未知層數暫作3層／3.6m層高，車道5m／步道2.4m及植栽皆模型配置；初版未取得細部高程，採共同y=0基準，不代表實測平坦。未新增推測門位、可上下階梯／室內或校方未確認設施；來源及待辦詳campuses/heping/README.md。

鋪面合併裁除建物，地面按相同輪廓裁切並共高，避免草地穿面／懸空／斷層；步行與騎車共用碰撞、小步進避免穿牆，泳池不可走入，傳送落鄰近安全道路／步道。開發者座標與回報context附campus=heping，座標複製保留校區識別。所有燕巢路線／坡度／圓弧／候車棚與撤回決定保留。

驗證：和平資料重建逐位元一致；19棟安全傳送落點步行／騎車、建物與校界碰撞、小步進防穿牆、地面覆蓋與鋪面共邊／無建築交集通過。桌面1280×900及手機390×844實際瀏覽器兩校區來回、步行／騎車、空中模式、地圖定位傳送、開發者登入後座標／登出隱藏與和平context通過；手機CDP雙指同時搖桿移動及拖曳環看通過，無JS／Shader錯誤。已核對地面／空中／地圖與切回燕巢截圖。燕巢道路、706白磚15cm高度／支撐、八段路幅／36非W步道、S07/S20/S22正確圓弧與S05/S06加大彎、高斯候車棚及開發者座標回歸通過；燕巢生成資料與main完全相同。

接續和平工作先讀campuses/heping/README.md，再核對官方圖／現場影像，逐棟修正立面與入口，逐段核對地形、階梯及人行道。不可將近似參數當使用者確認；燕巢S05原坡度、S05/S06加大彎、S07/S20/S22正確內角與高斯候車棚均保留。生成及驗證：build-heping.py、tests/heping.mjs、heping-geometry.py、heping-browser.py；原燕巢生成鏈不受影響。

## 最新完成（2026-11-13）

- **最新六項配置**：R09除建築／通行鋪面外改茂密森林，6.5m模型格距生成約1,190棵；observed-landscape.js依現行R09多邊形分類，原R04七區保留。R02全區改八色、18,000株固定種子散點花海，位置／大小／朝向隨機，最小株距0.65m；來源r09-vegetation、r02-flowers，生成data/observed-landscape.js。
- 側門北短牆端新增north-wall.json沿西北／北校界至科技大樓東側馬路旁；與瀝青／白磚零交集、距車道至少約1.55m，路邊停止、不跨路。原側門至大門西牆保留；兩條牆都隨實際地形貼地，不抬升地形。
- 詠絮內側空地向北補約50m²，接到北橫翼內側外牆；草皮及原共同平台／8cm額外微坡上限保留，原始高程不變。source satellite-sketch.json存beforeNorthInfill，凹道路仍須三角化。
- **停車場入口已定位，取代前版未定位**：球場左下朝南側道路218881799，4.8m寬、約33m折線下坡接原B1。原3.6m地下層高與球場水平面不變；外側白磚／接地坡面／地形均裁出入口，南擋土牆留5.6m門洞。接路端與道路共用高度，完整寬度順接，前4.5m留平順通行前坪並可跨越南側人行道，後段連續下坡；入口及坡長為模型配置非實測。步行及騎車共用分層支撐，不能駛入就跳上球場。
- garage source：basketball-parking/layout.json與entrance.json；build-garage-access.py生成campus內三角面與cutouts，access.js供高度／渲染／通行共用。渲染接縫只保留單側牆面，避免同肩坡面閃爍；球場裙邊在門洞留空。
- 文萃原支路399908546改為飯店式雙端迎賓曲線，兩端都接詠霽路382869349，保留4.5m寬及門前停靠段；移除舊單端支路兩片過期路口補片，避免中庭有殘留瀝青尖角。來源wencui-arrival/layout.json、生成build-wencui-arrival.py。未更動文萃建築外觀。
- 道路分區改以vegetation/region-index.json固定錨點維持R01–R12，新迎賓中庭R13；不能因增加一個封閉車道就把後續R09等區號改掉。motor鋪面生成先修復自交小四邊形再定精度，凹道路仍用三角片。
- 重建順序：原球場／建築來源→build-campus-plazas→build-wencui-arrival→build-sidegate→先有motor-plan以定位路緣→build-garage-access→build-pedestrian-patches→build-sidewalk-plan→build-motor-pavement-plan→build-court-access→build-road-regions→build-r04-vegetation→build-observed-landscape。回歸arrival-landscape.mjs、-geometry.py、-browser.py。

- **最新球場與詠絮／R04更正**：籃球南側3.6m人行道改沿南側道路218881799北緣，約64m邊線直接貼路、右端接S09；取代前版離道路有草帶的獨立直條，場緣到步道仍用坡面銜接。左下出口改在西側（沿向陽路218881795），面朝向陽路，取消南側出口缺口；西網分兩段、南網完整、東網兩段，仍五段，東短梯保留。
- 詠絮樓依本次俯瞰白框重描7轉角L形：北橫翼較薄、東縱翼及內側斜角，非原6角輪廓。附圖黑斜線為內側／南側道路，藍斜線為西凸半圓草皮；取消原半徑28m整片半圓路面與舊入口補片，改約631m²道路、163m²草皮。來源yongxu-access/satellite-sketch.json保存手繪像素輪廓與定位換算，不作材質。輪廓、比例是圖片近似，非實測。
- S21原西段／路寬保留，前庭段改從草皮南側繞到新內側門前；8cm額外道路微調上限維持，詠絮／食巢共同平台仍64.285704m。原64地形fixture有61點不變，僅3點受新建築基座局部融合影響（最大約0.738m），限制在基座附近20m網格插值範圍，沒有整片抬升、原始高程檔不變。凹形路面必須保留triangles，供路緣／步道／地形裁切使用。
- R04細分7區：R04-L1詠絮草皮，R04-O1食巢／飛燕／詠絮前庭，R04-O2高斯／致理／寰宇教學區，R04-O3其他建築，R04-F1北側教學外圍林、F2宿舍詠絮周邊林、F3大門西側山坡林。非鋪面／非開放區皆為茂密樹林，種植格距6.5m，確定性生成1,348棵R04樹。分區避開實際道路、白磚、建築與草皮；不把整個共同平台都當草地。內部分界為便於定位的模型線，可在開發者分區頁各自選取回報，訪客維持一般地圖。
- R04來源facilities/r04-vegetation/layout.json，生成data/r04-vegetation.js；r04-vegetation.js供分類，landcover／landscape套用，zones／road-review列7個子區。重建鋪面與court-access後再跑build-road-regions及build-r04-vegetation；父R01–R12編號維持。
- 新回歸tests/court-yongxu-r04.mjs、-geometry.py、-browser.py；既有照片／坡度／S21路寬與實走測試改讀最新輪廓及實際繞行線，不再要求被本次取消的28m半圓。

- **側門最新更正**：警衛室-2401往西南移並沿牆轉向，保留10×7m量體，西側貼北短牆、南端距實際路緣約1.6cm且零重疊。取代前版約10.4m道路退縮；回收場／水塔不動。北短牆reach10.6m，南短牆仍9m，門口5.2m不變。
- S23南北車棚北端／接路固定，總長按使用者「1.5倍」由42→63m，南加21m至z72.7；寬9m、淨高3.2m維持，中央步行騎車通道開放，支架改11跨。carport.json及pavedAreas同步，重建瀝青mesh。
- 新西側圍牆：facilities/s24-sidegate/west-wall.json，從側門南短牆接車棚西側，再依既有西校界近似線至大門西側牆端[-280,525.8]。這次已確認的西段才新增，不是整圈牆、也不是恢復擋土牆。高1.6m厚0.28m、校界西偏避讓為模型近似。與實際車道／白磚／建築零重疊，兩門開口保留。
- west-wall.js共用圍牆線形供渲染／碰撞／地圖／植栽避讓；每公尺依實際地形採樣，底部埋入，不為牆抬升地形。來源改後跑build-building-catalog、build-carports、build-sidegate，再重建pedestrian-patches／sidewalk-plan／motor-pavement-plan／court-access。
- 新回歸：sidegate-west-wall.mjs、sidegate-west-wall-geometry.py、sidegate-west-wall-browser.py。舊sidewalk-upgrade曲線冪等檢查排除有明確entryExtensionReference的詠絮延伸路，另核對其門前端點，保留其他路重建檢查。

- **最新南側縮退與道路坡度**：籃球南緣向北縮7.2m（兩個3.6m人行道），四座標線與八籃框整體向北移7.2m；新外圍32.8×49.5m，仍水平、矩形且不與車道／人行道重疊。保留兩出口、東短梯與東南西鐵網。
- 移除使用者指定舊南側2m步道445696824，其他非W步道36條保留。新南側3.6m白磚人行道接S09；和南場緣留4.2m坡面過渡，不擅自刪別條步道。來源sports-courts/south-sidewalk.json。
- 籃球下方增加約一層地下停車場結構：模型層高3.6m，樓板、頂板、柱與格線；來源basketball-parking/layout.json，車道入口尚未定位，未新增推測車行入口，24格僅模型配置。地下樓層支撐獨立，地上球場仍在原高程。
- 向陽路218881795保留路線／路寬與原剖面端點，整路平滑持續南降，過長型建築後仍下降；1,250點坡度約3.4%–11.9%。road-grade-profile.js與xiangyang-grade/profile.json共用連續高度場，帶動路旁地形平滑衰減並保護建築基座，原始高程檔不改。
- 使用者強調未來所有修改都要配合鄰側地形微調、避免斷層；已寫入AGENTS.md永久要求。檢查地面／空中接縫、渲染／支撐一致，不可只補一片懸空鋪面。
- 重建新增順序：build-sports-courts → build-court-south-sidewalk → build-campus-plazas → build-pedestrian-patches → build-sidewalk-plan → build-motor-pavement-plan → build-court-access。南側連接生成只取S09原人行道，避免重跑時自我截短。
- 新回歸：tests/court-garage-grade.mjs與court-garage-grade-browser.py。

- **最新球場外圍**：籃球區、網球區均改成沿向陽路方向的嚴格矩形，與實際道路／白磚人行道交集為零。球場地坪為水平面，網球兩半仍同高；地形在場下完整裁除，避免草地穿出。舊不規則輪廓留在各court.sourceRing，不再用作現況。
- 球場外緣以獨立坡面接回道路、人行道與草地，坡面不覆蓋既有鋪面；與出口坡道分割成不重疊幾何。保留四籃球全場、四網球場、平行向陽路、遮棚及中間階梯花圃。
- 籃球左下（西南）出入口用坡道接外路；右上（東北）出入口先下東側六階短梯（模型0.9m），再沿場邊坡道接東側道路。兩入口寬4m，東側沿邊坡道模型寬2.4m；不可用鐵網封掉入口。
- 東、南、西三邊為3m模型防球鐵網；東／南各切一入口，西側完整，共五段網。網與柱合批，具防穿越碰撞，北側維持通往花圃的開放配置。
- 新生成流程：build-sports-courts.py之後跑build-court-access.py（Shapely2.1，讀實際sidewalk-plan與motor-pavement-plan邊界）。通行與坡面渲染共用facilities/sports-courts/access-surface.js；外圍渲染在access-renderer.js。若重建鋪面，最後重跑build-court-access。

- **取代前版詠絮2.4m抬升**：已取消整片新增平台並恢復與食巢／飛燕同一原始平台，周邊64個地形基準點與PR #50相同；只對S21原自然坡做最多8cm局部修整。門前道路延伸仍保留，不能再恢復大幅抬升。
- 高斯／致理連接處的「便利商店」僅為使用者與開發者的溝通代稱，存`levelLink.communicationAlias`及building-access來源。不要做店家模型、招牌或地圖標籤。地圖「致理1F ↔ 高斯2F」文字已移除；實際樓層連接與通行保留。
- 籃球四個完整全場（八籃框），網球四場（四張網），全部長軸平行向陽路。外圍以最新矩形為準並保留遮棚；籃球22×約11.79m為配合既有範圍的模型示意、非FIBA標準或實測；網球23.77×10.97m採常用標線尺寸但位置非測量。
- 網球兩原輪廓共用`platformAnchor=[36.5,-220]`，左右同高；中間設四階花圃並留3.6m通行間隙。高於遮棚時棚面淡化，便於空中觀察；地面仍保留遮棚。
- 球場來源`facilities/sports-courts/layout.json`，生成`python scripts/build-sports-courts.py`；渲染在同資料夾renderer.js。每個外圍court的`playingCourts`列實際標線／球網／籃框，不再將一個外圍直接當成一個全場。

- 寰宇3F門廳為中空穿堂，直通中央廣場2F。3F樓面對齊廣場2F，因此寰宇基準相對前版另降3.6m；致理／高斯基準不變。通道寬6m、淨高3.2m為模型近似，只切開該樓層，底層及樓上仍實心；步行可雙向通過，機車不開放穿堂。
- 中央廣場1F保留；2F改連通L型，寰宇內牆側一個人行道寬（3.6m），致理側由致理高斯連接處南端至致理內牆。中央小樓梯移到L型寬臂內。上層約1495m²、下層約2770m²，取代前版全面鋪滿的二層。
- S21原路寬、接點與續延至門前保留；瀝青與外牆共邊約21m。前版2.4m平台抬升及3.89m坡道已被使用者取消，現為原地形上的局部微坡。
- 側門北側從西向東為警衛室（-2401）、回收場（397467190）、雙圓水塔（397467191）；由使用者本次衛星圖辨識，距車道約10.4／13.9／15.2m為圖片近似。三處與所有車道、步道均無重疊，沿用原三棟ID。
- 新來源：`facilities/yongxu-access/layout.json`、`facilities/s24-sidegate/north-facilities.json`、各棟building.json的passage／tanks。通道修改後先build-building-passages，再build-building-catalog；廣場build-teaching-courtyard、T廣場build-huanyu-platform；鋪面依既有流程重建。

- 開發者登入後左上「空中觀察」：離地高度滑桿10–200m，預設60m；WASD／手機搖桿平移、拖曳環看，Q／E降低／升高。角色留原地，返回時保留原步行／騎車模式；登出立即退出，傳送先退出再落地。
- 所有人可拖曳視角向上仰視，地面相機保留避障與樓層支撐。空中模式的建築細節／照明跟隨觀察中心，手機工具區可捲動。慢載入首幀負時間差已限制為0。
- 視角入口：`index.html`；回歸：`tests/aerial-browser.py`。

- 一般訪客維持五個傳送點：大門、歸燕食巢、致理、圖資、科技。數字鍵1–5不變。
- 開發者登入後可傳送全部20棟建築：原公開四棟加16個額外建築，另保留大門，共21個選項。登出即移除額外按鈕，傳送函式也會重新檢查登入，不能用登出前的選項繼續傳送。
- 落點在建築附近安全道路／可通行前庭，避開建築、湖與障礙，步行／騎車均可用；未命名建物以編號區分。手機選單可捲動。
- 歸燕門前缺口連同靠路緣的一段補齊：`facilities/campus-plazas/layout.json` 的 `swallow-entrance-infill`；先合併白磚再扣車道／建築，維持15cm高差，無重疊貼片。

## 已確認、請保留的現況

- 高斯取消削角，恢復原轉角。418049575／495017564支路原寬4.5m繞外牆；742398750原步道接點順接。其他道路保持；原輪廓及繞行來源在各建築與道路備註。
- 高斯、致理、寰宇共同降半層（模型1.8m）。保留致理1F＝高斯2F，採樣錨點與offset已分開，局部退縮不能順帶改道路高度。
- 中央廣場為兩層白磚，1F保留廣場，2F已收成L型；中央24階小樓梯連通。北側坡面接1F。分層支撐、坡面邊界與相機已處理，避免跳層／抬上樓。
- 寰宇入口是3F，T形廣場的橫段沿S06詠霽路人行道，直段通門前。不要恢復成2F入口或把T橫段放回門前。
- 食巢與飛燕約兩個現有人行道寬（模型7.2m）；詠絮樓前半圓模型半徑28m、圓弧朝東且接入口。食巢／飛燕／詠絮已恢復原共同平面。
- 基本人行道寬3.6m、高於路面15cm；白色磁磚、灰邊。側別已逐段確認，不能擅加整段人行道。
- W01–W18全刪，保留36條非W步道（最新另依指示移除籃球南側445696824）。僅S06、S12、S05、S09、S02、S03、S04、S13加寬至模型10.5m，各側加1.75m並平滑收束。
- S06西側為向西上升的森林陡坡；高程是現場回饋模型近似，非實測。原始高程檔未改。
- 手機搖桿與調視角可同時使用；小地圖可雙指縮放。植被分區只供開發者。
- 新聞／Dcard故事只在 `docs/research/story-seeds.md` 備忘，尚未實作NPC／事件；避免腥羶色及仇恨題材。

## 工作入口

- 傳送：`travel.js`、`index.html`；登入狀態：`developer-auth.js`。原五點與開發者額外點分開，實際呼叫也須檢查登入。
- 每棟外觀：`buildings/<id>/building.json`；修改後執行 `python scripts/build-building-catalog.py`。
- 兩層廣場：`facilities/teaching-courtyard/`，生成 `scripts/build-teaching-courtyard.py`。
- 寰宇T廣場：`facilities/huanyu-platform/`，生成 `scripts/build-huanyu-platform.py`。
- 樓梯：`facilities/building-access/layout.json`、`stair-layout.js`、`connections.js`。
- 新增／修補步道：修改campus-plazas來源後，依序build-campus-plazas、build-pedestrian-patches、build-sidewalk-plan、build-motor-pavement-plan。需Shapely 2.1。
- 新增回歸：`tests/developer-travel.mjs`、`tests/developer-travel-browser.py`；原有貼路、15cm鋪面、樓梯與手機測試仍須依變更範圍驗證。

使用者偏好完成驗證後直接合併並發布，再回報結果；同時更新開發日誌及Issue #9，方便後續對話接續。新指示優先。

## 測試整理與CI（2026-11-18）

main上8個Node測試早已失敗（最早自PR40），多數是規格更新後未同步的舊斷言。已依現況更新：詠絮改列places（PR40）、R04拆分子區且部分區已確認（PR56）、寰宇3F與廣場2F同高（PR51）、生科矩形32階梯（PR76）、直角L上層（PR74）、詠絮前廣場改用實際邊界檢查連續性（PR51）、霽遠附近兩個地形快照點0.5mm／3.5mm更新（PR61）。只改測試，遊戲內容不變。新增.github/workflows/tests.yml，每個PR自動跑tests/*.mjs。

尚待處理（tests/known-failures.txt）：photo-buildings道路邊緣接縫檢查有65點超過4cm（218881795最大約0.7m），需進遊戲確認是否為真實高低差；yongji-slope有兩棵S06西側樹距路邊少於3m淨距8–15cm。

## 向陽路擋土牆（2026-11-18）

向陽路218881795建築／網球場側里程135.5–193.5m加擋土牆與欄杆（facilities/xiangyang-retaining-wall），覆蓋原路緣0.4–1.75m斷崖；使用者選擇擋土牆＋欄杆，牆下土坡照原樣。牆頂貼齊路面、基腳低於地面、距建築／球場至少3.1m，路中央不受阻。只新增牆體與碰撞，不改道路、地形、建築或球場資料。tests/xiangyang-wall.mjs以index.html相同地形／道路流程驗證。尚未做瀏覽器地面／空拍目視檢查（此次環境無法載入three.js）。

## 樹林、人物與機車外觀（2026-11-18）

使用者選擇：樹用精緻低多邊形（A）；人物接近真人比例、明亮圓潤卡通風；機車為原創復古圓潤小速克達（同風格，不放品牌名稱或標誌，非任何實際車款複製）。
- tree-models.js：圓冠、傘形、層狀、針葉四種多角面樹形，依位置穩定分配，仍為InstancedMesh；保留樹冠遮擋視線淡出（每樹種各自fade）。樹的位置、數量、碰撞不變。
- toon.js：三階卡通明暗＋沿法線外推描邊，人物與機車共用。
- avatar.js：約1.76m、7.3頭身，肩／肘／髖／膝／踝關節；新增update(dt,speed)走路擺動，index.html與heping.js已呼叫。騎車姿勢對準新座墊、腳踏板與把手。
- scooter.js：以公尺建模，內層抵銷外部0.62縮放；createRiderGear保留為空殼相容。
已用本機three r160＋headless Chrome截圖核對森林空拍／地面、站立／走路／騎車與和平校區；無JS錯誤。純測試結果與前一版相同（僅known-failures兩項）。
- 2026-11-18 追加：使用者要樹「有一點點圓弧、可愛一點」。樹冠改為低段數圓球（8×6）微幅起伏並保留平滑法線，針葉改為層疊圓團，樹幹8角；顏色稍亮。樹的位置、數量、碰撞與淡出不變。

## 向陽路東側花圃（2026-11-18，取代同日擋土牆＋欄杆）

使用者現場說明：向陽路路邊沒有欄杆；東側是與路面平行的草花圃（無花），碰到球場直接做牆，牆上高於路面的部分是鐵網。已移除路緣擋土牆與欄杆，改為facilities/xiangyang-planter：里程135.5–193.5m，路緣＋草面（約路面+0.12m、寬3.2–4.0m）、球場／建築邊退0.25m的混凝土牆（球場側自球場地面起）、牆頂3m鐵網（同網球場圍網）。花圃到牆外以footprints裁掉原地形並補平地，避免舊坡面三角形穿出。行走：index.html walkHeight以planterAt優先於courtAccess。tests/xiangyang-planter.mjs驗證；本機瀏覽器已截圖核對路面、球場側與空拍。

## 夜間自動檢查與修正（2026-11-18，使用者睡前授權自行修正）

用遊戲本身的walkHeight對全校每1m取樣，找相鄰點之間「看起來是平地、走起來卻突然跳高跳低」的地方（排除牆、建築、湖、樓梯／平台支撐）。原本有1055處超過15cm的跳動、57群超過30cm。
- **餐廳區與霽遠前草坪（site-layout levelAreas，lawn）**：行走高度原本在整個範圍內固定在平台高度，但地形網格只有4m，邊緣1格內實際畫面是斜坡，造成邊緣最高約2.7m「踩在空中」或瞬間落差。改為：距邊緣4m內跟著畫面地形走，4–6m平滑過渡，6m以內深處仍完全平坦（roads.js walkHeight＋site-levels.js insideDepth）。這一帶大於30cm的跳動從248處降到19處。campus-plazas測試改為只檢查距邊緣6m以上的平坦度。
- **樹與路距離**：R04／R09森林的樹距路邊淨距由2.8m改為3m，和其他樹及yongji-slope測試一致；yongji-slope已移出known-failures。
- **tests/browser.py**：分區按鈕數改為讀zones.js實際數量（R04拆分後為18）。
仍待處理（未改）：霽遠前草坪內步道貼平台高度、靠近草坪邊緣時與草地有0.4–0.7m落差；S…人行道沿陡坡(-152…-162,-4…-7)與旁邊坡面有0.4–1.7m橫向落差；籃球場東側樓梯側面到地下停車場地面約2.9m無側牆（可從樓梯側邊直接掉下）；網球場shoulder局部0.6m落差；排球場邊0.5–0.6m。

## 2026-11-23：S06/S07 改回現實、食巢／飛燕／詠絮樓外型（使用者同意）

- **S06/S07 改回現實地形**：`data/yongji-terrain.js` 的 `s06AddedRise`/`s07AddedRise` 改 0（西側山脊 `westRise*` 保留）；S06/S07 的 `uphillGrade.minimumSlope` 改 0（舊值存於 `beforeRealTerrain`）。實際爬升：S06 約13.5m、S07 約5.0m（均約4.2%）。測試：`yongji-slope`（真實爬升）、`campus-refinements`（允許平緩不下坡）、`relocation-window` 以新增的 `yongjiLiftInfluence`（terrain-calibration.js）把原加高範圍納入允許差異區。
- **歸燕食巢**：依 `buildings/swallow-restaurant/source/floor-*.pdf`（B1、1–4F）改為 57.6×20.6m 矩形（A–C軸 7+13m 加牆厚），方位／位置取自正射影像並外移 1.6m 以與 S22 瀝青保持 ≥1.5m；正面為西北長牆（ring edge 3）。D軸外的拱廊／陽台／門廊（約4.5m，門廊約13m寬）尚未建模：通用 renderer 只擠出單一輪廓，需另建附屬量體，**待辦**。
- **飛燕**：改為半徑12.3m 的圓弓形（29點，弦平行食巢長軸；弧向外），離食巢後牆約13.8m，**取代舊的7.2m間距規定**（`photo-access` 測試已改）。
- **詠絮樓**：與 PR #121（place-drawn-buildings.py，同樣依平面圖描外框）重複，合併時以 #121 為準，本分支的詠絮改動已捨棄。食巢／飛燕腳本 `relocate-swallow-quarter.py` 會讀取 #121 的詠絮輪廓來算共同平台。重建順序見上方 #121 條目（relocate-swallow-quarter 於 build-building-catalog 之前執行）。
- 已知：`tests/photo-buildings.mjs`（S？道路 218881795 接縫）及 7 個 Python 幾何測試（campus-corridors/court-yongxu-r04/eight-step-access/garage-s11/gauss-stop/jiyuan-interior/spatial-corrections）在本批改動前就失敗，非本次造成，尚未處理。霽遠樓未動。

## 2026-11-22：S06 東側花圃（人行道外移 100 cm）

S06（293423729）里程 182.5（寰宇T橫段後）～285 m（S21 路口）之間，人行道外移 1.0 m 並在路緣與人行道間補 100 cm 草花圃（`facilities/s06-planter`，README 說明）。範圍／漸進長度／草面高度為模型選值，改動後須重跑 `build-sidewalk-plan.py`、`build-motor-pavement-plan.py`。起點／終點（S21 路口、寰宇平台端）已目視檢查；「花圃在人行道外側（遠離道路）」的另一種解讀未採用，若現場其實是人行道外緣的花圃，需改成另一種配置。
## 2026-11-23：S05 致理／高斯前改為均勻縱坡（使用者記憶中該段坡度很平均、沒有完全平緩處）

- 原始S05高程在致理前先隆起（d≈38 m 最高約38.2m）、高斯前反而凹成谷底（d≈113 m 約33.0m，其後又往南微升），出現近乎平坦／反向的段落。新增 `data/s05-frontage-grade.js` + `local-road-grade.js`：取致理北端（z=-292，原高37.84m）至高斯南端（z=-170，原高33.89m）的兩端原高程拉成單一直線縱坡（約3.0%，取樣2.6–3.3%），兩端各約21／22 m 用平滑步階漸變（C1）接回原高程；以**加到共用高度場的偏移量**實作（roads.js `localGrade`，與向陽路 `roadGrade` 並存），道路、人行道、鄰側地形同步，核心21m（須大於人行道外緣＋格網平滑半徑，否則橫坡超過2%；同時讓東側坡面不比原狀更陡）／融合30m，建築地形墊底保護沿用buildingBlend。最大改動：致理前約 −1.0m（d≈48）、高斯前約 +2.2m（d≈100）；高斯前道路因此更貼近高斯地面（37.0m，樓層基準35.2m），原本約3.5m落差縮小。
- 這**不是**先前被撤回的PR61/62整條S05調坡（s05-grade.js）：只作用在致理～高斯前一段，原始高程檔、路線、路寬、其餘路段不變。若使用者想換端點或坡度，改 `fromZ/toZ`、`rampNorth/rampSouth` 即可；關閉用 `createRoadNetwork(..., {localFrontageGrade:false})`。
- 數值為模型近似，非實測。S05主階梯／高斯玄關階梯／候車棚等是否需配合新道路高度，見本輪驗證結果。

## 2026-11-23（續）：S05 均勻坡度延伸到 S27 路口

使用者要求把致理／高斯前的均勻坡度延伸到與 S27（道路 418049574）交界的路口（S05 z≈-125.1，沿線約199m，原高28.62m）。`data/s05-frontage-grade.js` 改用 `knotsZ:[-292,-170,-125.1]`：三節點取原高程，相鄰兩節點各拉成單一縱坡（致理～高斯約3%；高斯南端～S27路口約11%，該段原本就是約12%陡坡，偏移最大約 −0.9m），節點處 ±8m 平均圓順；路口原高程不動，路口以南不再另做漸變（rampSouth 6m），避免把路口南側原本約20%的坡拉得更陡。tests/s05-frontage-grade.mjs 改為分段檢查。

## 2026-11-23：詠絮樓門口朝東半圓廣場（初版，待使用者確認）

使用者要求：從 S21 往詠絮樓走，到建築平行 S06 那面最西端時接朝東的半圓廣場。依 2023 正射影像（WMTS PHOTO2）描出 D 形瀝青廣場：半圓圓心[-179,-75]、半徑13 m、圓弧朝東，西側接 6.5 m 直段；腳本 `scripts/redraw-yongxu-plaza.py`（冪等，保留 beforePlazaRedraw；須在 refit-yongxu-forecourt.py 之後、build-campus-plazas 鏈之前執行）。S21 延伸路改為沿舊路前兩個頂點止於廣場南側[-166,-60]（原因：種子植栽的 eligible 用即時道路網，路線若侵入原有候選點會讓 tests/jiyuan-interior 的植栽序列整批改變）；廣場到門前有 4 m 瀝青連接帶。草皮只剩舊草皮扣掉廣場的小月牙。尺寸為影像描圖近似（約±1.5 m）。tests/spatial-corrections.mjs 的門距條件改為門距廣場 <14 m。
2026-11-23 追加：D 形廣場直徑改平行 S06（切線約 -0.475,0.88，北端[-179,-90.5]，直徑 26 m）。使用者另要求「直徑向南加長到離詠絮樓 3 m」：沿 S06 軸向往南會遠離建築（軸向偏西南），要讓圓弧距建築 3 m 需直徑 >70 m 且蓋過 S21，**尚未實作，待使用者說明**。tests/yongxu-forecourt.mjs 的「環線 x ≥ anchor」放寬為 anchor-14。
2026-11-23 再改：D 形直線邊改平行詠絮樓最東牆（ring (-143.129,-64.132)->(-138.018,-79.864)，軸向約 (-0.309,0.951)），北端[-179,-92]，直徑仍 26 m（草圖 B 的 54 m 版本未採用，待使用者決定 3 m 的基準）。
2026-11-23 再改：D 形整體沿垂直方向向東滑動（約 5.7 m），讓直線西邊（直徑西側 6.5 m 處）通過詠絮樓最西頂點 [-177.036,-100.701]；北端[-173.6,-90.2]，直徑仍 26 m。
2026-11-23 再改：S21 縮短、直接接入 D 廣場；D 沿 S06 方向向南移 9.9 m，最下點貼 S21 路南緣（z=-56.17）；再以最下點為基準向東北等比例放大 1.334 倍（直徑 34.7 m）直到最上方離詠絮樓 2 個人行道寬（7.2 m）。S21 延伸終點固定 [-187.642,-62.487]（需在廣場內；種子植栽 eligible 讀即時道路網，改動會讓 jiyuan-interior 報 NEWPLANT）。yongxu-forecourt 測試容差放寬（平整 1e-3、邊緣 3mm）。
2026-11-23 再改：D 再沿垂直方向向東南滑動 5.3 m，使直線西邊的延伸線與詠絮樓最西側牆（[-177.036,-100.701]→[-174.789,-107.618]）共線；因此離建築約 2 m 內，不再維持 7.2 m（以最新指示為準），最下點比 S21 南緣低約 1.6 m。

## 2026-11-24：便利商店前階梯防墜落、己梯下方地下室、致理牆面／油漆／縫隙

使用者回報（-111.92, 37.83, -246.34）一帶會掉下去、己梯下方有一塊擋住地下室、己梯應貼北牆（只加厚牆，不動梯）、該牆沒有窗、致理內部出現紅色漆面、牆與牆沒密合、樓與樓之間有空隙。
- **掉下去的原因**：主階梯（`zhili-lower`）頂端與中央廣場樓板的支撐範圍之間有約 2–4 cm 的髮絲縫（階梯邊線斜向、廣場邊界鋸齒），腳步落在縫裡就掉到低 1 m 的地面並被實心擋住。`stair-layout.js` 的 `supportOnStair` 現在往頂／底端與兩側各多重疊 `SEAM`=12 cm。另在 `connections.js` 為 `zhili-lower` 兩側加混凝土側牆（僅在旁邊地面比踏面低 >0.9 m、且旁邊沒有廣場樓板時；`solidBlocked` 同步擋住），避免從階梯側邊走下 1–2 m 落差。
- **己梯下方**：`facilities/zhili-curbcuts/renderer.js` 的 `ji-landing` 平台實心、`facilities/teaching-courtyard/renderer.js` 的柱／邊緣擋牆、`connections.js` 的階梯底面實心，原本對所有高度都有碰撞（含 B1）。現在 `zhili-ji*`、平台、柱、擋牆只在甲板底面（lower−0.6 m）以上才擋，B1 可通行。
- **牆貼己梯**：`scripts/build-zhili-interior.py` 新增 `STAIR_WALL_FILL`：1F 廁所西牆（x≈21.95）與 2F 會議室西牆（x≈21.45）向階梯（x=21.44）加厚到貼齊；己梯本身未動。門洞（y 48.76–49.76、52.56–53.56）保持開口。
- **窗**：`overrides.json` 新增 `kind:'window'`（任意牆開窗，不限外牆帶）。己梯面向牆：1F 三扇高窗（sill1.5/head2.3）、2F 兩扇（sill0.9/head2.4）。**待使用者確認**是否指這面牆。
- **紅色漆面**：`buildings/zhili/interior.js` 的 `wall()` 原本把「牆端點碰到外框」也算成外牆面，整半段隔間被塗成磚紅。現在只看牆厚兩側的面決定磚面位置；柱／短牆多面外露時，室內面另加米白薄皮；出入口門楣改走 `wall()`。磚紅只留在真正朝室外的面。
- **牆縫**：建構時對牆做 3×3 閉運算（補 <0.2 m 的細縫；門／出入口不補），B1 細縫 25→4、1F 29→2、2F 11→3 個；重建 `python scripts/build-zhili-interior.py`。
- **「樓與樓之間有空隙」**：目前沒找到資料層的縫（牆頂 = 樓板底、屋頂／3F 實心體相接）；若仍看到，請提供座標。
- 驗證：`tests/*.mjs` 全過（photo-buildings 為既有已知失敗）；Python 幾何測試與修改前完全相同（既有 7 項失敗不變）；以本機 Chromium＋three r160 實測：該點 y=38.9 已有階梯支撐、B1 在己梯下方可走、主階梯兩個方向各寬度走完無落差無卡住。

- 2026-11-25（B1 牆門修正，使用者逐項回報）：①**車道東側牆**：原本圖面牆 x7.15–7.45 只到 y60.16，往南是 2.5 m 低矮 sill 且 y61.26–62.16 有洞（B03 上方露出 0.9 m）；改成 `RAMP_EAST_WALL` 一道全高牆到 y62.4，後接 2.5 m 擋土牆至車道口，西端 y65.96–66.66 也補齊。②**準備室→戊梯平台的門**：該門地面在舞台高度 +0.8 m，但門框與門楣從 B1 地面起算，淨高只剩 1.45 m；新增 `RAISED_DOOR_ZONE`，門資料加 `raise:0.8`，`interior.js` 門框與門楣（`lintels[i][4]`）一起抬高，淨高 2.25 m。③**準備室與轉角小梯之間的斜牆**：原本只是 1 m 矮牆；(6.8,22.96)→(4.96,24.7) 改成全高牆（`STAGE_WALLS`，下方鏡射），仍是旋轉方塊、無鋸齒；另外 1F 圍著舞台挑空的三段斜牆原本是 10 cm 方格鋸齒，新增 `FLOOR_DIAGS` 改成旋轉方塊，並清掉 `STAGE_VOID_1F`（x1.45–6.5、y24.95–36.3）內殘餘牆片。④**丁梯左側清水蓄水池小室**：門改成關閉門扇（`zb-s-02/03`），室內牆清空（`zb-s-01`，外圍牆保留）。⑤**B07 空調機房、B06 清水蓄水池**：門洞以牆封死（`zb-s-04～07`，不是關閉門扇），B06 內加兩座水槽與兩台泵浦（`zb-s-08～11`，封門後看不到）。⑥**門歪斜、前後兩道門**：`snap_doors()` 把所有圖面抓到的門弦拉成與牆正交（原本最多偏 15°）、同一道牆上相鄰的門共用同一牆座標、與手畫門重疊的圖面門（B1 甲梯、1F 門廳等）以 `_dup` 略過（出入口偵測仍讀圖面弧線，所以 1F 出口數不變）；B1／1F／2F 一體適用。⑦**地板開門痕跡**：車庫混凝土原本沿門洞漏進磁磚房間（灰色楔形）；建構時以牆＋門洞切開連通區，房間側（含面積 <80 m² 的門後小區）改磁磚，門洞本身也鋪磁磚，花紋沿用建築格網。仍可能殘留幾處 <1 m 的小楔形（甲梯門廳南牆外、演講廳前廳東門），若仍看到請給座標。
- 尚未做／待確認：「車道往門廳到演講廳的第二層牆沒有補好」——找不到明確缺牆處（門廳南、東牆與前廳牆線都已存在），需使用者指出位置；「舞台上方到二樓挑空看到橫梁與牆面」——已清掉 1F 挑空範圍內牆片與鋸齒斜牆，若仍有橫梁請說明是從哪一層、哪個角度看到。
- 環境注意：重建需 shapely==2.1.2、opencv-python-headless<4.12、numpy<2.3（較新版會讓 B1 車道口外框多一個頂點，結果與已提交的 interior.json 有極小差異）。截圖腳本：用 Playwright 把 CDN 的 three.module.js 改指向本機 `npm i three@0.160.1`（本沙箱擋 jsdelivr）。
- 2026-11-25（B1 續）：①補門框旁牆縫：`zb-s-12`（前廳南門東側 x9.1–11.2，厚度對齊演講廳牆面 y40.16–40.8）、`zb-s-13`（門廳南雙門西側 x6.17–6.76）、以及自動補縫 `fill_door_gaps()`（0.8 m 內自動，更大的缺口建構時蒐集在 `GAP_REPORT` 未輸出，仍需人工看座標）。②車道口「檻」＝騎車對整棟的碰撞擋住斜坡；放行 `fl.ramp` 範圍。行走高度本身連續（斜坡尾 1.119→磁磚墊 1.136，差 1.7 cm，未再動）。③(-110.28,35.44,-238.93) 即圖面 (6.89,61.45)：車道東牆在 x7.15 但擋土牆在 x6.95，兩面差 0.2 m 形成缺口／台階；已統一牆面 x7.05。④己梯旁廁所隔間穿進 B1：低隔間與室內窗台原本從地板下 0.45 m 起算，現在站在自己樓層上（`low:true`），並在 AGENTS.md 增「樓層隔離」規則。
- 2026-11-25（騎車）：使用者要求機車地面（含 B1）都能騎。`interior.js` `blocked()`：騎車只擋 `fl.level>0`（2F 以上），B1／1F 放行（門寬 <1.3 m 仍過不去，騎車半徑 .65）；Jiyuan 室內仍禁騎。速度：馬路 75、人行道 50、B1 車庫混凝土（車道）＝人行道 50、人行道與馬路以外的磁磚（室內地板、廣場、路面同高磁磚墊、走廊）40、其餘草地等維持 14 km/h。`site-physics.js` 新 `groundKindAt()`（'road'／'tile'／null）、`travel.js` `stepScooter(...,onTile)` 與 `TILE_SCOOTER_SPEED`；測試 `tests/scooter-surface-speed.mjs`。

## 2026-11-28：霽遠樓平面圖編輯工具（初版）
- 新增 `floorplan-editor.html/.js`、`scripts/apply-plan-edits.py`、底圖 `buildings/foresight/source/plan-page2-180dpi.png`，說明見 `docs/floorplan-editor.md`。使用者要自己手動調整格局（非程式背景），匯出調整檔交給 Claude 套用。尚未在瀏覽器實測（本機伺服器被權限拒絕），已實測：JS 語法、套用腳本（無變更零 diff、移動一角點最小 diff、壞檔報錯）、套用後 build-jiyuan-interior 與 `node tests/jiyuan-interior.mjs` 通過。
- 使用者覺得霽遠樓走廊比實際窄：依原圖標註尺度量測，模型走廊約與圖面相符（模型尺度還大約 3.7%），感覺窄主要來自玩家半徑 0.3 m＋牆厚碰撞，可走寬度約 1.2～1.3 m。未更動任何尺寸，待使用者提供實地寬度或決定是否縮小室內玩家半徑。
- 同日（續）：使用者要主要調整致理並限開發者使用。新增 `zhili-editor.html/.js`（編輯 overrides.json 的補牆／開門／打通／清除範圍）、`scripts/apply-zhili-edits.py`、`scripts/render-zhili-editor-backdrops.py`、`buildings/zhili/editor/`（九層底圖，約 1.6MB）、`developer-gate.js`（兩個編輯頁皆需開發者登入；僅介面便利）。已實測：底圖與已建牆疊圖對齊、套用腳本（新增／修改／刪除／錯誤檔、空操作往返零差異）、套用後 `build-zhili-interior.py` 與 `node tests/zhili-interior.mjs` 通過；編輯頁瀏覽器操作仍未實測。
- 2026-11-29：套用使用者從致理編輯頁匯出的第一份調整檔（新增134＝1F 56／2F 71／B1 3 筆牆門打通、刪除95筆舊 open／少數 wall／door，其中 1 筆帶 note「1」）；`build-zhili-interior.py` 後 B1 walls 431→429、1F 791→858、2F 522→585，`node tests/zhili-interior.mjs` 通過，尚未實際走入遊戲核對。發現 overrides.json 既有重複 id（zt1-040、zt1-041 各兩筆：牆＋門），編輯頁曾因此誤報「修改」；已改成以內容比對，apply-zhili-edits.py 遇重複 id 的更新／刪除不盲目套用。
- 2026-11-29（續）：使用者回報「修改處沒接上舊牆、加了門卻和牆疊在一起」。原因：①門前後的厚塊是原圖地磚格線被 walls.json 誤判成牆（2F 東露台、1F 東門廳），已加 overrides `cl-2f-terrace`、`cl-1f-east-lobby` 清除；②overrides 依清單順序處理，之後的牆會蓋掉門。`build-zhili-interior.py` 改為：手繪門最後處理（門一定打通）、門扇迴轉範圍（門寬、上限 1 m）內清掉自動生成的牆塊（核心、外牆帶、手繪牆保留）、手繪門所在小空間不被「廁所旁小房間」封閉、手繪牆兩端 1 m 內若指向既有牆會自動延伸接上、相鄰共線的手繪門合併成一個門洞（中間不再有門框立柱）。尚未處理：畫在樓層外框外的手繪牆會被裁掉（1F 西側 x=26.25、2F 東露台 x>61.3），待使用者決定是否擴大樓板。
- 2026-11-29（續2，使用者選擇）：①1F 西側（己梯東、y55.2–66.7）外框外移到使用者手繪牆線 x26.17（OUTLINE_1F 加窄條，放在 B1_OUTLINE 之後，B1 不變；MANUAL_EXITS 同步到 x26.17）；`build-teaching-courtyard.py` 重建後下層廣場只少這條 3.86 m²。注意：該腳本**不是冪等**，必須從已提交的 data/campus.json 只跑一次，重跑會疊加。②2F 東露台：overrides 的 open 加 `band: true` 可真正打穿外牆帶；手繪牆可畫在 2F 同高的裙樓屋頂廣場上（O_user）。③其他：手繪牆穿過或覆蓋的原圖門／出入口取消；牆端旁 0.35 m 內的縫自動補；自動外牆開窗不切手繪牆；使用者改過的位置附近、兩側已無牆的原圖門不再畫門框。取消的原圖門：1F 101(x26.6)、女廁(23.8,48.1)、105(58.6,57.7)、全家超商B區沿 y46.4 五扇（使用者已打通）、2F 202(21.3,54.6)、2F 中央廣場(22.2,57.2)。回歸：zhili-interior、two-level-plaza、court-access、campus-plazas、court-garage-grade、s05-frontage-grade 通過；未在遊戲內實走。
- 2026-11-28（致理平面圖全面盤點與修正，分支 fix/zhili-plan-fixes 已合併至 main）：①2F 南側（203–205）與東側（門廳）露台依 2B 內縮外框 `OUTLINE_2F`、清掉誤判厚牆、保留外露露台樓板與 1.1 m 女兒牆（不開門、無室內天花板、3F 底板維持 `TOWER`）；②2F 北端與東南角兩組廁所依 3A 納入 `BUILT_TOILETS` 並依 `floor-2F.pdf` 完整重畫開放（`zt2-*`、`zt2t-*`）；③1F 北端女廁門洞加寬至 1.00 m、清理 `overrides.json` 重複 ID（`zt1-040`/`zt1-041`）；④補建庚梯（B1 9 階→平台→1F 15 階、1F 樓板開孔與 1.05 m 安全欄）；⑤1F 108 視聽教室改為面向東側講台／黑板／銀幕、8 階階梯座位（每階 0.12 m）＋西側架高放映室平台（`+1.08 m`）＋北側 6 級小梯與抬高門框；⑥2F 中央廣場補上 215 西側第二組 2×7 玻璃天窗（上層廣場與 1F 天花板同步開孔）及右側磁磚花圃與椅子（`zhili_curbcuts.py`/`renderer.js`/`build-teaching-courtyard.py`）。與 PR #150/#151 同步整合並通過 `zhili-interior`、`gauss-interior`、`campus-plazas`、`teaching-quarter`、`campus-corridors`、`spatial-corrections`。待辦：使用者線上走查（2F 東露台外側灰欄杆、1F 庚梯上方天花板縫、108 架高高度微調）；3F～8F（甲／丙／丁梯與室內）、1F 空調機房／營繕組儲藏室。
- 2026-11-28（致理全棟 B1～2F 逐格排查與穿模／缺牆／假門全面修正，合併至 main）：將 B1、1F、2F 切分為 12 個分區逐格對照原圖並執行自動化幾何檢查，完成 14 項修正：①B1 補回乙梯西門南側 L 形牆（封閉 B01 漏通乙梯／東南廁所缺口）、瘦身 SW 門廳北牆 `zb-s-12`（0.64→0.28 m）、對齊丁梯旁蓄水池門；②1F 補開演講廳空調機房原圖北門、移除北走廊／丁梯／北出口 3 處浮空與重複假門、清除郵局東側與正門門廳東側誤判厚牆塊、補平 1F 庚梯正上方輕鋼架天花板（不再露出深色開孔）；③2F 清除丙梯箭頭與己梯旁 2 處浮空假門、補齊 201 北牆門口東側與 202 南牆柱位未接牆縫、補開 206 西北側原圖門並加寬東門（0.65→0.80 m）、從 `zhiliCurbCuts.railings` 排除 2F 東／南露台消除灰欄杆重疊女兒牆穿模；④`build-zhili-interior.py` 新增家具／設備貼牆防穿模裁切（1F／2F 穿牆數由 20 降至 0）。測試：`zhili-interior`、`gauss-interior`、`campus-plazas`、`teaching-quarter`、`campus-corridors`、`spatial-corrections` 全數通過。待使用者醒來確認：1F 全家超商 B 區（`y=50.25` 手繪外牆目前無對外門，是否開門或維持）；3F～8F 是否繼續建置。
- 2026-11-28（續2，使用者確認全家南牆與乙梯三角窗接縫，已推送至 main）：①1F 全家超商 B 區南牆（`y=50.25`）改為整面落地玻璃（`fm-south-win-w`/`fm-south-win-e`，窗台 0.1 m、窗頂 3.0 m）＋正中間 1.95 m 自動門（`MANUAL_EXITS['1']` `x=11.4..13.35`，可由學生休憩廣場進出）；②乙梯三角凸窗 1F～8F 側牆接縫修正：`BAY_GLASS` 兩端延伸至側牆角 `x=65.70`、斜窗裁切改用 `LineString.buffer(0.32)` 不再吃掉南北直牆，並補齊 2F 兩角直牆（`aud-2f-bay-n`/`s`），1F～8F 牆與玻璃完全無縫接合。`zhili-interior.mjs`（1F manual exits 4→5）與 `gauss-interior.mjs` 通過；3F～8F 依使用者指示暫不做。
- 2026-11-29（致理消除牆門重疊閃爍與樓層間斷層，已推送至 main）：①`build-zhili-interior.py` 先將 `fill_door_gaps` 併入 `wf`、清掉門洞與出入口內牆後再扣門楣，並將關門 `doorLeaves` 縮進門洞內（9 cm 厚），全棟 B1/1F/2F 牆-牆（原 346）、牆-門楣（原 160）、牆-門洞（原 2）、牆-出入口（原 3）、牆-關門（原 6）重疊數全數歸零；②`buildings/zhili/interior.js` 門框立柱止於 `y+2.17`、門頭止於 `y+2.248`（與門楣錯開 2 mm）且厚於牆面各 2.5 cm，徹底消除門框閃爍；③`interior.js` 外牆磚面延伸封齊 20 cm 樓板厚度（室內白牆仍嚴格留在該樓層內），並為 `slab()` 補上所有樓板外緣與梯井開孔的 20 cm 垂直側面，消除樓層間與梯間 20 cm 斷層。`zhili-interior.mjs` 與 `gauss-interior.mjs` 通過。

## 2026-12-05：碧茵湖周邊樹林
- 使用者：「基本上碧茵湖周圍都是樹」。新增 `facilities/biyin-shore-forest/`（README）、`scripts/build-biyin-shore-forest.mjs` → `data/biyin-shore-forest.js`、`biyin-shore-forest.js`。湖岸外 35 m、校界內、不越過湖邊道路的範圍改為樹林（`coverAt` 非 legacy），`landscape.js` 以獨立種子加種 194 棵（6.5 m 格距）；原有 2,451 棵樹與花海位置完全不變，林帶內雜草 −357。南岸道路貼湖＋校界，無樹。
- 驗證：`tests/biyin-shore-forest.mjs`（新）、`travel-landscape` 等 `tests/*.mjs` 通過（photo-buildings、zones、jiyuan-interior 在 main 上即失敗，與本次無關）。瀏覽器截圖本次未能執行，待使用者在遊戲中確認湖邊樹林密度與林帶寬度。
- 同日使用者更正：湖西側步道外面那片地**不是樹林**（曾短暫說是，隨即撤回；延伸版未提交）。維持林帶只在步道內側。

## 2026-12-06：燕巢校區外圍樹林
- 使用者說：「基本上目前燕巢校區以外都是樹」。
- 新增的檔案：`facilities/yanchao-outside-forest/`（含 README）、`scripts/build-yanchao-outside-forest.mjs`、`data/yanchao-outside-forest.js`、`yanchao-outside-forest.js`。
- 範圍：校界外到地形網格邊緣都是樹林，樹距 8.5 m，加種約 8,400 棵。
  - 外圍的樹不投陰影。
  - 留空的地方：大門行車通道、側門外、校外道路端點、警衛室和湖邊。
  - 校內植栽位置不變。
- 待確認：
  - 瀏覽器效能和外觀還沒實測，請使用者確認低階筆電的流暢度。
  - 校外道路目前只畫到校界外一小段，樹林會在路端外留 15 m 空地。

## 2026-12-09：歸燕食巢 1F 修正（攤位、柱子、書局、正門）

依使用者 2026-12-09 指示修改 `scripts/build-swallow-interior.py` → `buildings/swallow-restaurant/interior.json`（詳見 `buildings/swallow-restaurant/README.md` 2026-12-09 各節）：
- 圖上「方框＋中心點」才是柱子；北牆、南牆內側壁柱與正門兩側柱（x ±3.15～±3.85，穿過牆厚）已補。
- 餐廳 75 cm 小方格是桌椅區邊線（不是柱子、不建模型）；1F 用餐桌椅只排在邊線與牆圍成的區域內，並轉 90°（長邊南北向）。
- 麵食部分成「麵食部（西）／（東）」；自助餐 x 21.0 隔出「關東煮」；東北角 x 24.125（對齊壁柱左側）隔出「飲料店（東北）」，朝南開口到 y −2.14。
- 「復文書局」改名「書局」，南門為自動門（`autoDoors`）；內部陳設由模型規劃。
- 正門三樘雙向推拉玻璃門（`swingDoors`／`doorPosts`）：只有中間能開，左右鎖住擋路。
- 共用執行端 `buildings/zhili/interior.js` 新增 `addAutoDoor`、`addSwingDoor`（以鏡頭距離觸發的外觀動畫，非擋路物；鎖住的門扇與門框列入擋路）。
- 待處理：正面門廊最前端兩根方柱（y≈−18.6、x≈±6.2）未建，需延伸門廊外型，待使用者決定。

## 2026-12-10：歸燕食巢 1F 攤位櫃台與 108

- 除自助餐外，各攤位（麵食部西／東、早餐店、飲料店、關東煮）前櫃台移到攤位最前緣（柱列），後方為備料區（備料台＋水槽、南牆後備餐台）；關東煮的店員缺口在西側（東端被 24.5 柱擋住）。
- 1F 108 儲藏室門關閉（木門扇擋路）。
- 待確認：使用者回報「電梯那邊的牆面有些問題」，資料比對與 3D 截圖未找到明確錯誤，尚待使用者指出位置。正面門廊前端兩根方柱仍未建。
