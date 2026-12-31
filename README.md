# NKNU 校園模擬器

用瀏覽器就能走進高師大燕巢校區的 3D 校園。從校門出發，沿著山坡走到教室、餐廳和宿舍；也可以騎機車、開車或搭校車到和平校區。不用安裝，電腦、手機、平板都能玩。

**線上試玩：<https://c3xv05.github.io/NKNU-Campus-Simulator/>**

![燕巢校區全景](docs/readme/panorama.jpg)

## 做這個的原因

燕巢校區蓋在山坡上，平面地圖看不出高低差和樓層，新生常常找不到教室。這個模擬器希望讓學弟妹在開學前就能先走一遍校園。地形坡度、道路和建築位置依實地觀察、內政部國土測繪中心正射影像與 OpenStreetMap 調整；大樓室內依學校平面圖重建，部分外觀依實景照片校正。

## 怎麼玩

![從校門出發](docs/readme/gate.jpg)

| | 電腦 | 手機／平板 |
|---|---|---|
| 移動 | WASD，Shift 奔跑，空白鍵跳 | 左手搖桿，右下按鈕跳、跑 |
| 轉視角 | 滑鼠拖曳 | 右手滑動畫面 |
| 地圖 | M | 點右上小地圖 |
| 找教室 | F | 左上 ☰ → 找教室 |
| 騎機車／下車 | R | 右下「騎車」按鈕 |
| 互動、看介紹、刷卡搭校車 | E | 右下「互動」按鈕 |
| 第一／第三人稱 | V | 小地圖下方切換 |

第一次按「開始探索」會有新手引導，一步一步教走路、轉視角、開地圖和找教室。

### 三分鐘試玩路線

1. 按「開始探索」，從校門沿坡道往上走。
2. 按 **M** 開大地圖，點「歸燕食巢」看位置和距離，再用左上的快速傳送過去。
3. 按 **F** 輸入「致理 112」，選「傳送」直接走進教室。
4. 左上「🌗 時間與音效」把時間改成晚上，看看夜裡的校園。

## 給新生：找路與找教室

- **找教室**：輸入「大樓＋房號」（例如「致理 112」「高斯 110」「廁所」），可以直接傳送；選「導引」會用光柱、方向和距離帶你走過去。
- **大地圖＋快速傳送**：點建築或右側清單，標出位置、直線距離和高低差；左上可以一鍵傳送到大門、歸燕食巢、致理、圖資、科技大樓。
- **分享位置**：複製一個連結傳給同學，對方打開就站在同一個地方。

<table><tr>
<td><img src="docs/readme/room-search.jpg" alt="找教室"></td>
<td><img src="docs/readme/map.jpg" alt="校園大地圖"></td>
</tr></table>

## 走進大樓

致理（B1–8F，電梯可搭）、高斯、寰宇（1F 到屋頂）、霽遠樓、燕窩、科技大樓、圖資大樓、生科 A／B 館都能走進去。隔間、門窗和樓梯依學校平面圖重建，教室、實驗室、研究室、演講廳和宿舍寢室擺了桌椅、實驗桌、書櫃、床鋪等家具（家具款式和擺法是近似）。機房、儲藏室等不對學生開放的房間，門是關著的。

<table><tr>
<td><img src="docs/readme/classroom.jpg" alt="致理大樓 112 教室"><br>致理 112 教室</td>
<td><img src="docs/readme/lecture-hall.jpg" alt="致理 B05 演講廳"><br>致理 B05 演講廳</td>
</tr><tr>
<td><img src="docs/readme/dorm.jpg" alt="霽遠樓寢室"><br>霽遠樓寢室</td>
<td><img src="docs/readme/huanyu-101.jpg" alt="寰宇 101 階梯教室"><br>寰宇 101 階梯教室</td>
</tr></table>

## 依實景照片校正的外觀

致理大樓、寰宇大樓與科技大樓的外觀依實景照片重做：牆面顏色、窗戶、入口、字樣與前庭。其他建築的外觀仍是近似模型。

<table><tr>
<td><img src="docs/readme/zhili.jpg" alt="致理大樓"><br>致理大樓</td>
<td><img src="docs/readme/huanyu.jpg" alt="寰宇大樓"><br>寰宇大樓</td>
</tr><tr>
<td><img src="docs/readme/tech.jpg" alt="科技大樓"><br>科技大樓與前庭</td>
<td></td>
</tr></table>

## 校園生活：動物、NPC、人潮與日夜

- **人潮**：早上有人走向教學區，中午宿舍和歸燕食巢之間人來人往、食巢前有人發傳單，下午五點前後高斯站排隊等校車。
- **動物與 NPC**：燕巢晚上有校犬在詠霽路巡邏、映月湖邊有青蛙，深夜大門外有外送員，圖資大樓前有奶蛙立牌；和平校區白天有松鼠和鴿子，傍晚有社團攤位。動物會在你靠太近時走開，角色只在自己的時段出現。
- **日夜與音效**：預設跟著裝置時間，也可以自己選時刻。晚上窗戶和路燈會亮、天上有星星；風聲、鳥叫、蟲鳴、腳步和引擎聲都由瀏覽器即時合成。

人潮的時段與人數、角色都是模型近似，不是實際統計。

<table><tr>
<td><img src="docs/readme/lunch.jpg" alt="中午的歸燕食巢"><br>中午的歸燕食巢</td>
<td><img src="docs/readme/bus-stop.jpg" alt="高斯站的校車"><br>下午在高斯站等校車</td>
</tr><tr>
<td><img src="docs/readme/night.jpg" alt="夜晚的歸燕食巢"><br>夜晚的歸燕食巢</td>
<td></td>
</tr></table>

## 騎車、開車、搭校車到和平校區

- 騎機車或開車出燕巢校門，可以選國道或平面道路一路開到和平校區，到了直接進入校園。和實際規定一樣，機車不能上國道；限速依 OpenStreetMap 資料，可以開自動駕駛。
- 走到高斯站的校車刷卡機按 E，選一個班次就能搭校車往和平校區。
- 和平校區是第二個校區，封面和遊戲中都能切換；可以步行、騎車、看地圖和傳送。校門圓環旁的行政大樓、圖書館、教育大樓，還有特教大樓、愛閱館和活動中心（含禮堂座位、空中花園，教室和閱覽室都有桌椅）能走進去；其他大樓只有外觀。

<table><tr>
<td><img src="docs/readme/cockpit.jpg" alt="駕駛座視角"><br>開車：駕駛座視角</td>
<td><img src="docs/readme/bus.jpg" alt="國道上的校車"><br>校車上國道</td>
</tr><tr>
<td><img src="docs/readme/heping-map.jpg" alt="和平校區地圖"><br>和平校區地圖</td>
<td><img src="docs/readme/tablet.jpg" alt="平板橫向畫面"><br>平板橫向畫面</td>
</tr></table>

## 手機、平板與畫質

手機和平板用觸控操作（建議橫向）；左上 ☰ 收納傳送、找教室與校區切換。左上「⚙ 設定 → 畫質」可以選自動、高、中、低；選自動時會依裝置速度調整，舊款筆電也能順順地玩。

## 目前限制

- 多數建築外觀仍是模型近似，還沒有依照片校正。
- 和平校區的宿舍只有外觀，教職員宿舍的樓層與門窗是估計；開車路線兩旁的建築是概略生成。
- 歡迎熟悉其他大樓的同學一起協作，補上還沒開發的建築與外觀。

截圖拍攝於 2026-12-25 至 12-31。資料來源與授權見 [版權與資料來源](credits.html)。

---

# 開發者說明

以下是開發過程的功能紀錄、執行與驗證方式。

新增[和平校區](heping.html)圖資量體初版；封面與遊戲內可切換「燕巢校區／和平校區」。圓環旁的行政大樓、圖書館、教育大樓，以及特教大樓、愛閱館、活動中心已依校方平面圖做成可走入的室內（含穿堂、空橋、電梯）。和平提供21棟建築、道路、步道、運動區與跑道，支援步行、騎車、傳送、地圖、空中觀察與開發者座標。外觀及地形仍待校正，詳見[和平來源與待辦](campuses/heping/README.md)。

靜態 Three.js 校園探索，手機搖桿移動、右側拖曳視角；點小地圖或按 M 展開校園圖。左上提供大門、歸燕食巢、致理大樓、圖資大樓、科技大樓傳送，並可切換騎機車。
大地圖可點建築或清單，顯示位置、探索狀態、直線距離及近似高差。

## 找教室、分享連結、日夜與音效（2026-12-02）

- **找教室**：按 F 或左側「🔍 找教室」，輸入「致理 112」「高斯 110」「廁所」等，可傳送、導引（光柱＋方向與距離）或複製該教室連結。涵蓋致理、高斯、寰宇、歸燕食巢、圖資、霽遠樓的室內。
- **分享目前位置**：複製含座標與樓層高度的連結（`#c=yanchao&at=x,y,z,yaw`），對方開啟並按「開始探索」後站在同一處。
- **日夜**：預設跟隨裝置時間，可在「🌗 時間與音效」改自訂時刻；夜間窗戶與路燈發光、出現星空。網址加 `?time=21` 可固定該次時刻。路燈位置為示意。
- **環境音效**：瀏覽器即時合成風、鳥、蟲、水、腳步與引擎聲，不下載音檔；可關閉或調整音量。

新增驗證：`node tests/room-search.mjs`、`node tests/day-night.mjs`。

## 自動導覽（2026-12-17）

- 封面按「🎬 觀看自動導覽」、遊戲中按左側「🎬 自動導覽」或 **G** 開始。相機從校門出發，依序飛過映月湖、霽遠樓、歸燕食巢、詠絮樓、致理／高斯／寰宇廣場、生科 A／B 館、科技大樓、燕窩、操場、碧茵湖、圖資大樓，最後拉到全校全景，共 13 站、約 3 分鐘；每站有字卡介紹。
- 導覽中：空白鍵暫停、←／→ 上一站／下一站、Esc 或 G 結束；手機用右下角按鈕。角色不會移動，結束後鏡頭回到原位。
- 展示用網址：`?tour=1` 開頁直接播一次，`?tour=loop` 重複播放（展場待機畫面）；可加 `&time=15` 固定白天，例如 `index.html?tour=loop&time=15`。自動播放時音效要等觀眾點一下畫面才會開。
- 站點與字卡在 `campus-tour.js` 的 `TOUR_STOPS`，依名稱從 `data/campus.json` 找位置，建築搬動後會跟著走。字卡描述的是模擬器的建模方式，不是校方資料。

新增驗證：`node tests/campus-tour.mjs`、`node tests/campus-tour-browser.mjs`（需 `THREE_DIR`，見檔案開頭）。

## 拍照模式（2026-12-19）

- 左側「📷 拍照模式」或按 **P** 進入（手機在 ☰ 裡）。介面隱藏，相機可在角色周圍 150 m 內自由飛：WASD／搖桿移動、Q／E（手機「升高／降低」）調高度、拖曳轉向、滾輪或滑桿縮放、Shift 加速。
- 面板可調時間（只在拍照時生效，離開後還原原本設定）、濾鏡（原色、莫蘭迪、底片、黑白、清新）、顯示角色、構圖格線、浮水印（「NKNU 燕巢校園模擬器 · 附近地點 · 日期」）。H 隱藏面板。
- 空白鍵或「📸 拍照」存下畫面（JPEG，與螢幕同解析度，含濾鏡與浮水印，不含面板和格線），可下載；手機支援時可直接分享。Esc 或「返回遊戲」離開，鏡頭回到角色。
- 濾鏡在畫面上用 CSS filter（GPU），存檔時用同一組 CSS 濾鏡矩陣逐像素套用，所以照片與螢幕一致（`photo-mode.js` `PHOTO_FILTERS`）。

新增驗證：`node tests/photo-mode.mjs`、`node tests/photo-mode-browser.mjs`。

## 離線備援（2026-12-19）

- Three.js 0.160.1 改放在網站裡（`vendor/three/`，npm 原版未修改，含 LICENSE），燕巢、和平、開車三個頁面都不再向 CDN 下載。
- `sw.js`（Service Worker）把開過的檔案留在這台裝置：每次先連網拿最新版，網路斷線或 4 秒沒回應才用保留的版本，所以更新不會卡在舊版。
- 展示前請在**要用的那台裝置**（電腦、iPad 的 Safari）連網把燕巢打開並按「開始探索」走一下；要用和平校區或開車也各開一次。之後沒網路也能開。☀️ 時間與音效選單下方會顯示保留了幾個檔案；離線時開始探索會提示「目前離線」。
- 只在 https 或 localhost 有效；`?sw=0` 不使用離線保留。

新增驗證：`node tests/offline-browser.mjs`（真的切斷網路後重新整理並開始遊戲）。

## 新手引導（2026-12-18）

- 第一次按「開始探索」時，畫面上方出現引導卡，依序教走路、轉視角、開地圖、找教室，做到就自動進入下一步，也可按「下一步」或「略過引導」。電腦和手機顯示不同的操作說明。
- 完成或略過後記在瀏覽器（localStorage `nknu-onboarding-v1`），下次不再出現；左側（手機在 ☰ 裡）「❓ 操作說明」可以再看一次。
- 展場：`?tutorial=always` 每次開始都顯示；`?tour=loop` 循環導覽被觀眾結束後也會顯示引導。

新增驗證：`node tests/onboarding-browser.mjs`。瀏覽器測試在沒有 Playwright 或本機伺服器時會顯示 SKIP（`tests/browser-skip.mjs`），要在本機開伺服器跑才算真的驗證。

## 本機執行

```sh
python -m http.server 8000
```

開啟 http://localhost:8000/ 。Three.js 0.160.1 隨網站提供（`vendor/three/`），不需連網；地形格網隨網站提供，遊戲中不需呼叫高程 API。
部署時需一併提供根目錄的 HTML、JavaScript 模組與 `data/` 內的 JSON 檔案。

## 開發工具

- 效能面板：任一遊戲頁網址加 `?stats=1`，左下角顯示 FPS、目前解析度倍率（dpr）與 draw call／三角形數（`dev-stats.js`，three 內附 Stats，MIT；這組數字不含陰影）。「分析繪製」按鈕（`dev-draw-breakdown.js`）錄 5 幀，依場景物件分類列出主畫面與陰影的 draw call、三角形與物件數，並輸出到主控台；腳本可用 `await window.nknuDrawBreakdown(幀數)`。
- 畫質可在「⚙ 設定」選自動／高／中／低，網址 `?quality=auto|high|medium|low` 效果相同。
- 自動畫質（`adaptive-quality.js`，燕巢、和平、往返行車三頁）：依實際幀時間自動降低繪圖解析度（2 → 0.75 倍），最慢時再關掉燕巢的太陽陰影；變快會試著升回，並記住這台機器上次穩定的等級。網址 `?quality=auto|high|low` 可切換並記住；自動化瀏覽器預設固定最高，避免測試截圖受速度影響。
- 透空偵測：`python tests/see-through-browser.py`（另開 `python -m http.server 8000`）把天空換成洋紅色、從上方往下拍 13 個地標，數天空像素；`SEE_THROUGH_FULL=1` 多拍四個方向，`@x,z:高度` 指定座標。既有透空記在 `tests/see-through-allow.json`，修好後刪掉該項；新透空或數量增加就失敗，標記圖在 `/tmp/nknu-see-through/`。
- 截圖比對：`tests/visual_compare.py`（用法見檔案開頭），改地形、道路後可比對固定視角抓縫隙與浮空。
- 授權：[第三方來源與授權盤點](docs/third-party-licenses.md)、[版權與資料來源頁](credits.html)。

## 驗證

```sh
node tests/terrain.mjs
node tests/zones.mjs
node tests/roads.mjs
node tests/travel-landscape.mjs
node tests/campus-realism.mjs
python tests/browser.py
python tests/zones-browser.py
python tests/road-browser.py
python tests/campus-features-browser.py
python tests/campus-realism-browser.py
```

瀏覽器測試需啟動上述伺服器，並安裝 Python Playwright 與 Chromium。
可用 `CHROMIUM_PATH` 指定瀏覽器；`THREE_MODULE_PATH` 可指定本地 Three.js 0.160.1
模組檔案，在測試時代替 CDN。測試的狀態讀取介面僅注入測試回應，不包含於正式頁面。

## 地形來源

見 [SOURCES.md](SOURCES.md)。資料為公開衛星高程近似重建並依現場回饋局部校正，建築與運動場平台經簡化平整，
未宣稱為校園實測成果。以 `python scripts/sample-terrain.py` 可重取樣原始公開圖磚（需 Pillow）。

## 植被分區回饋

`zones.html` 提供不必啟動 3D 的分區圖，A 靠校門、D 靠科技大樓，共 12 區。
遊戲大地圖也能切換「植被分區」。分區顯示已收到的實地植被回饋，未提供的 B3、C1、D1、D2 保留待確認。
使用者可填寫分類與備註，草稿僅存於瀏覽器 localStorage；需複製文字貼回對話，
不會自動傳送或套用到模擬器。植被分區功能本身不會改動地形。

## 道路整平與標線

道路沿共享路網平滑縱坡，橫向維持平整，路口共用高程；路肩以近似挖填方接回地形。
地面三角形依道路範圍裁切，避免草地穿出路面；角色使用鋪面高程行走。
保留山坡走勢，並非把全校道路改成水平。原始衛星高程格網未改寫，實際道路坡度仍待實地校正。

鋪面及標線為自行繪製的台灣道路示意樣式。依 OSM 單行及步道資訊，分別使用
白色單行箭頭、雙黃線、白色邊線與不同步道鋪面；現場標線位置並未逐條測繪。

## 傳送與騎乘

- 點左上「快速傳送」選大門、歸燕食巢、致理大樓；電腦快捷鍵為 1／2／3。
- 點「騎機車」或按 R 上下車。W／S 加減速與倒車，A／D 轉向；手機搖桿前後加減速、左右轉向，右側拖曳獨立調整視角。
- 傳送會清除速度及輸入並同步鏡頭，保留探索進度與騎乘狀態。開地圖、切換分頁或視窗失焦會停止移動。
- 騎乘速度在道路與非道路區域不同，仍會碰撞建築、樹幹、入口花圃與警衛室。

## 已套用的植被回饋

A1、A3、B1、B2 為樹林；A2 主要為花田；C2 最北側道路以北為樹林、其餘空地為雜草；
D3 空地為雜草。C3 在使用者同一則訊息有樹林與雜草兩種描述，暫依最後一句配置為雜草，仍待確認。
建築、道路、水域、球場與操場會排除植栽。已移除 A1 擋土牆，校門內三角區加入尖端朝南的水滴花圃。
樹種、植株數量、牆高、花圃尺度與 C2 細部分界為可調整的示意實作，未宣稱實測。

道路使用連續三次內插銜接坡度及平滑法線；相鄰路口與平台以連續加權混合，減少階梯感。
地形顯示格網改為 4 公尺，不代表來源高程精度提高。樹冠遮擋鏡頭時會暫時隱藏，鏡頭也會避開建築。

## 實景校正與功能性場地

- 道路不再建立平頂路口平台，改以共用的連續坡面銜接交會路段與路肩；移除道路的逐段垂直裙牆。
- 白色邊線／行穿線與黃色分向線使用不受光照染色的材質；標線位置仍為示意配置。
- 校門兩側道路與北側接路依水滴花圃外緣重新對齊；小地圖使用同一份道路幾何。
- 人行道依 S01–S35 逐段確認配置；最新側別見開發者紀錄。早期「校門至圖資整段有人行道」描述已由後續逐段確認取代。
- 高斯 2F 與致理 1F 以同一標高的連通廊銜接，可從上層通行；走在地面不會突然跳上橋面。
- 人物約 1.76 公尺，教學樓以至少五層及樓層窗帶呈現；高斯七層、致理八層參考學校樓層使用資料，尺寸仍屬近似模型。
- 機車在道路最高可達 75 km/h；沿岸碰撞與既有碰撞仍生效。
- 四處湖泊具有凹入地形的湖盆、動態水面與通行阻擋，不是可走的藍色地板。湖深為示意值。
- 球場由北到南為風雨排球場、長條建築、風雨網球場、風雨籃球場；球場有棚頂、支柱與場線（籃球三面、網球四面、排球四面）。
- 歸燕食巢北側建築標為詠絮樓；完整地圖新增場地與設施選取，並同步小地圖的人行道、湖泊、花圃與建築資訊。


## 照片外觀與獨立建築資料

每棟有立體模型的建築各有 `buildings/<id>/building.json` 與說明檔（共 19 棟）。
`geometry` 存輪廓、樓高與介紹，`appearance` 存牆色、窗框、正面方向、招牌與外觀類型。
有照片參考的生科 A/B、致理、高斯、歸燕食巢、霽遠樓採不同外觀；其餘保留簡化樣式。
新增外觀類型可擴充 `buildings/renderer.js`，不必改動遊戲控制。

修改各棟資料後執行：

```sh
python scripts/build-building-catalog.py
```

此工具同步 `data/campus.json` 空間索引及 `buildings/catalog.json` 外觀索引。
執行時只載入一份小型外觀索引，避免啟動時逐棟發出請求；牆面與窗框共用材質，
每棟細節依材質批次實例化，距離 145 公尺外只顯示簡化建築殼，並採節流距離檢查。
拆資料夾便於維護，真正減少繪圖負荷的是這些批次繪製及距離細節切換。

教學區中央平台連到高斯 3F、致理 2F、寰宇 2F，附坡道並納入人物通行。
生科 A/B 之間加入上層通道；照片不足以確定精確樓層、長寬與立面朝向，這些仍是近似重建。
大門取消原跨車道門樑，改為水滴花圃南端接中央警衛室、兩側各有閘門；閘桿為外觀，車道可通行。
道路與路肩使用連續高程，裁切地面保留原三角形內插，以寬緩路肩銜接路面，避免重採樣造成的接縫。
人行道裁掉車道重疊區，交會道路上的標線亦裁切，入口銳角線段已整理；機車上限現為 75 km/h。

新增驗證：`node tests/photo-buildings.mjs`、`python tests/photo-buildings-browser.py`。

## 開發者入口、紀錄與問題回報

封面點「開發者入口」並輸入開發者代碼（向維護者索取），左側會出現圓形「開發」按鈕。
可開啟開發者紀錄、問題回報或登出。填寫時自動保存本機草稿，附遊戲座標、視角與裝置資訊，並可下載 JSON 備份。
「送至 GitHub 儲存」會開啟填好的公開 Issue，需在 GitHub 完成送出；下次可於同一介面讀取。
程式不把開啟 GitHub 誤標為已同步，也不在公開前端放入 GitHub token。入口碼只控制介面，GitHub 寫入由 GitHub 本身的登入授權。

最新開發紀錄：[Issue #88](https://github.com/c3xv05/NKNU-Campus-Simulator/issues/88)。後續依含 `nknu-dev-record` 標記的最新Issue編號接續，#9保留為歷史。
後續討論先讀 [開發者紀錄](docs/developer-journal.md) 及含 `<!-- nknu-dev-record -->` 的 Issues。
未送出的本機草稿不會出現在其他裝置或遠端工具中。

## 建築連接與入口最新校正

- 生科 A/B、致理、高斯、歸燕食巢與霽遠樓只在面向主要幹道的一面設入口與招牌，其他牆面不複製入口。
- 致理／高斯連接下方補實體基座，下層為連通區，上層接中央平台；生科兩館平台下方也改實體。
- 生科平台留樓梯井，踏階通往東側向陽路旁出口，可實際上下樓；基座不可穿越。階梯屬建築樓梯，主要道路仍為連續斜坡。
- 校門兩側採共同高程，整片入口瀝青以花圃輪廓作孔洞；不規則入口圓弧不畫標線。
- 圖資大樓依官方工程資料修正為地上2層、地下1層；其餘建築研究及待確認項目見 [外觀研究](docs/research/buildings.md)。

[故事備忘](docs/research/story-seeds.md) 保存六項新聞／Dcard 素材，僅供未來討論，沒有新增 NPC 或事件。
新增驗證：`node tests/campus-connections.mjs`、`node tests/developer-store.mjs`、
`python tests/developer-browser.py`、`python tests/connected-campus-browser.py`。

## 道路分區與地圖操作（2026-11-11）

小地圖及展開地圖均可雙指縮放，放大後單指拖曳，並可重設。一般地圖顯示校方路名；植被 R01–R12 與人行道 S01–S35 核對僅登入開發者後顯示。點分區／路段可定位並填寫，答案先存本機草稿，透過開發者問題回報完成 GitHub 送出後才可跨裝置討論。原 A1–D3 為歷史植被配置，新分區尚待重新確認，填寫不會立即改動場景。

入口路面是使用花圃精確輪廓作孔洞的整片瀝青。重建幾何依序執行 `scripts/build-entrance-apron.py`、`scripts/build-road-regions.py`、`scripts/build-sidewalk-sections.py`，產生檔案隨網站部署；產生環境需 Shapely，網站執行不需要 Python。

新增驗證：`node tests/map-review.mjs`、`python tests/map-mobile-browser.py`、`python tests/developer-browser.py`。

入口 S17 外側新增長條迎賓看板，預設 Welcome、完整校名與校徽。活動文字、配色、圖片及期間由 [facilities/welcome-board/board.json](facilities/welcome-board/board.json) 設定，更新後隨網站發布；換版示例見 [設施說明](facilities/welcome-board/README.md)。

詠絮樓前半圓臨停路面存於 `data/campus.json` 的 `pavedAreas`，場景、道路物理、人行道／標線裁切及地圖共用。修改鋪面邊界後重建道路街廓；驗證可執行 `node tests/yongxu-forecourt.mjs`。

## 白磚人行道與圓弧路口

人行道共用寬度為3.6m（原本兩倍），白色方磚與灰色邊帶由程序材質繪製；側別依已確認資料，灰邊材質名稱與磚紋尺度仍屬近似。S24 側門定義在 `facilities/s24-sidegate/gate.json`，只新增局部圍牆。

道路／建築輪廓改動後，依序重建：

```sh
node scripts/build-road-curves.mjs
python scripts/build-junction-fillets.py
python scripts/build-walk-obstacles.py
python scripts/build-sidewalk-sections.py
python scripts/build-road-regions.py
```

Python 幾何產生工具需 Shapely 2.1，網站執行無此依賴。道路原折線保存在 sourceLine；若需修改已處理的道路，應修改該欄位後重建。路口保留共用節點，圓弧鋪面另作三角化，供道路物理、裁切及地圖共用。驗證：`node tests/sidewalk-upgrade.mjs`。

## 平整且高於路面15cm的人行道

人行道先合併輪廓、去除交會重疊，再以共用的連續高程三角網格生成；維持沿道路上坡，頂面比共用路面高15cm，附灰色路緣立面。人物以實際繪製三角面取得腳下高度，避免另算曲面造成穿入／跳動。

完成前述輪廓重建後，另執行 `python scripts/build-sidewalk-plan.py`（需 Shapely）。必須隨網站發布 `data/sidewalk-plan.js`，其餘生成步驟及已確認側別不變。驗證：`node tests/sidewalk-level.mjs`。

建築貼齊修正：`python scripts/align-building-frontages.py` 後執行 building catalog、walk obstacles、junction fillets、road regions、sidewalk plan 的既有生成步驟，最後執行 `python scripts/build-motor-pavement-plan.py`（Shapely）。新生成的 `data/motor-pavement-plan.js` 同樣須發布；其瀝青輪廓與人行道共用邊界及高程網格。驗證：`node tests/frontage-alignment.mjs`。

步道刪除前須先核對：[步道核對圖](footpaths.html)。候選及確認狀態保存在 `docs/footpath-review.json`，使用 `python scripts/build-footpath-review.py` 重建定位圖；已確認項目依核對結果處理，未確認步道保留；候選不代表可自動刪除。依最新指示，W01–W18 已全數移除；僅 S06、S12、S05、S09、S02、S03、S04、S13 加寬為10.5m模型寬度（7m＋左右各1.75m），連接窄路時在指定路段內平順收束，其餘道路恢復加寬前寬度。

道路寬度查詢共用 `road-width.js`，路面、路緣、人行道、通行與地圖採相同漸變輪廓。重建三棟建築前庭且保留建築位置時用 `python scripts/align-building-frontages.py --keep-buildings`，再執行既有鋪面生成步驟。`preservedLine` 固定非指定道路的原有形狀；新增路面沿用同一瀝青批次。驗證：`node tests/selected-road-widths.mjs`。


S06西側已依現場回饋改為陡坡樹林，S06／S07爬升加強；`data/yongji-terrain.js`保存獨立校正參數，原始高程格網保留，數值不代表實測。地形、道路、建築平台與植栽採相同校正，保留15cm路緣及先前八段路寬設定。驗證：`node tests/yongji-slope.mjs`、`python tests/yongji-slope-browser.py`。

共同平台與新連接步道的資料來源為 `facilities/campus-plazas/layout.json`。調整後依序生成：

```sh
python scripts/build-campus-plazas.py
python scripts/build-building-catalog.py
python scripts/build-walk-obstacles.py
python scripts/build-pedestrian-patches.py
python scripts/build-sidewalk-plan.py
python scripts/build-motor-pavement-plan.py
```

白磚先聯集再三角化，僅繪製單一鋪面並共用世界座標磁磚紋理。既有步道位於共同平台內的部分避免重複繪製。平台及入口驗證：`node tests/campus-plazas.mjs`、`python tests/campus-plazas-browser.py`。S06西側坡向依最新確認為向西上升，較早向下判斷已更正。

照片階梯定義在 `facilities/building-access/layout.json`。修改後執行 `python scripts/build-building-access.py`，再重建 sidewalk plan、motor pavement plan；樓梯腳下高度與渲染共用 `stair-layout.js`。修改建築位置仍需重建 catalog、walk obstacles、pedestrian patches；若前庭道路輪廓改動，另執行 `python scripts/build-road-regions.py`。驗證：`node tests/photo-access.mjs`、`python tests/photo-access-browser.py`。

人行道自由邊圓角與小凹角修補參數在 `facilities/sidewalks/finishing.json`；道路、入口及樓梯接點有保護帶。P系列步道的 `cornerRadius`／`endCap` 定義在 campus-plazas 來源檔，`build-campus-plazas.py` 自動生成曲線與輪廓（需Shapely），原控制點保留為 `sourceLine` 供核對。修改後依序重建 campus plazas、pedestrian patches、sidewalk plan、motor pavement plan。白磚材質仍共用世界座標，避免鋪面交會時紋理重疊。

寰宇二樓入口平台由 `facilities/huanyu-platform/layout.json` 設定，執行 `python scripts/build-huanyu-platform.py` 後再生成 walk obstacles、pedestrian patches、sidewalk plan、motor pavement plan。`surface.js` 共用坡面渲染／通行網格。三棟各自的 `geometry.platformOffset` 保存半層下降；`platformAnchor` 及 `levelLink.terrainAnchors` 固定既有高程採樣，局部退縮不會順帶改動全校道路。驗證：`node tests/teaching-quarter.mjs`、`python tests/teaching-quarter-browser.py`。

中央廣場的兩層白磚、樓板及邊界由 `facilities/teaching-courtyard` 維護，內側牆面從建築頂點引用，避免退縮後留空隙。依序執行 `build-building-access.py`（含中央樓梯）、`build-teaching-courtyard.py`、`build-huanyu-platform.py`，再重建一般鋪面。兩層共用原白磚材質但分開實際支撐面；相機按所在樓層避障。寰宇平台來源現為三樓T形，橫段沿詠霽路人行道、直段接門口。高斯兩段支路的新曲線保存在原道路資料及buildingBypass備註；保留路寬與其餘道路。驗證：`node tests/two-level-plaza.mjs`、`python tests/two-level-plaza-browser.py`。

開發者登入後，快速傳送新增其餘建築，涵蓋全部20棟（含原公開四棟，另保留大門）；登出即回五個公開點，實際傳送亦檢查登入。新對話可先讀 [接續摘要](docs/next-chat.md) 及Issue #9，不必重貼整段聊天。歸燕入口補面在campus-plazas的swallow-entrance-infill，修改後走既有人行道生成流程。驗證：`node tests/developer-travel.mjs`、`python tests/developer-travel-browser.py`。


## 燕巢載入效能

燕巢使用預先建立的區域邊界索引判斷地表、植栽及道路補角，避免每個點都重算到所有邊的距離。四份校園JSON並行讀取；載入按鈕顯示目前真正執行的地形／設施／路面／建築／植栽階段，階段間讓畫面更新。所有場景仍在「開始探索」前準備完成，沒有減少樹木、花海、鋪面或地形精度。

同機Chromium冷載入：原版約80秒、優化版約23秒，桌面縮短約72%；手機viewport約22秒。這是同一測試機的比較，實際時間依裝置／網路而異，非實體手機效能保證。可用以下指令重現（基準983c05d）：

```sh
node tests/planar-containment.mjs
CAMPUS_TEST_URL=http://127.0.0.1:8000/ python tests/loading-browser.py --baseline-ref 983c05d
```

沿用瀏覽器測試的本地Three.js檔案（預設 `/tmp/three.module.js`，可設 `THREE_MODULE_PATH`）。測試核對地形位置／法線／顏色、白磚頂點及全部植栽資料的雜湊，並驗證桌面／手機操作、真正載入階段與同機效能差異。`performance.getEntriesByName('campus-load-ready')`可查詢目前頁面開始導覽至資料與場景準備完成的時間。


便利商店代稱處的第一組階梯現為「八階→水平歇腳平台→八階」，上方小梯維持八階；對齊致理且退開人行道，高斯側凹缺口已補成連續白磚，鄰地同步處理；詳[階梯來源與重建](facilities/building-access/README.md)。和平校區切換按鍵旁標「測試版」。此次是使用者指定的局部幾何修改，舊PR70效能基準的場景雜湊不再預期一致；一般載入回歸可使用不加--baseline-ref的tests/loading-browser.py。

### 霽遠樓室內

霽遠樓現為五層可通行室內，整棟XYZ等比例1.1倍，每層約3.3m；一樓與標準層分別配置房間、僅房內進入的獨立／共用浴室、公共空間與四處樓梯，保留走廊淨寬及既有道路／地形高度。來源、模型近似與重建／驗證見 [霽遠樓README](buildings/foresight/README.md)。
