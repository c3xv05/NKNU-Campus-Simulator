# 開發者限定車（Blender 模型）

使用者 2026-12-22：「接下來限定車都把它做完」。尺寸、軸距、漆色沿用 `vehicles/limited-cars.js`／`garage-cars.js` 的規格，特徵沿用先前審核過的造型。無廠徽與文字，車牌空白，文件只用遊戲內暱稱。大牛在 `vehicles/big-bull/`。

| id | 名稱 | 主要特徵 |
|---|---|---|
| `super-truck` | 超級卡車 | 平面不鏽鋼板、單峰車頂、橫條車斗蓋、前後全寬燈條、梯形輪拱 |
| `benben-gt` | 賓賓哥跑車 | 長車頭、直瀑水箱罩、葉子板鰓孔、鴨尾、四出 |
| `baobao-ma` | 寶寶馬 | 直立雙腎橫柵、碳纖車頂、L 形尾燈、四出 |
| `weimeng-long` | 威孟龍 | 馬蹄水箱罩、藍黑雙色、C 形飾條、車頂雙進氣、四圓尾燈、中置方形排氣 |
| `old-mac` | 老麥 | 眼窩頭燈、鏤空門側氣道、高位雙圓排氣、主動尾翼 |
| `bao-jie` | 寶傑 | 圓頭燈、前蓋雙鼻孔、鵝頸尾翼、貫穿尾燈 |
| `ma-jin` | 馬金 | 鼻翼、前蓋導流孔、碳纖車頂、大側進氣、單圓尾燈、四出 |
| `rmp4` | RMP4 | 酒紅漆、玻璃車頂、橫貫黑帶與日行燈、直柵、懸浮尾板與三層光刃尾燈、中置雙出；專屬 2+2 座艙（見下節） |

```bash
python3.13 -m venv venv && ./venv/bin/pip install -r vehicles/blender/requirements.txt
./venv/bin/python -I vehicles/limited/blender/limited.py -- <輸出資料夾> <id> glb,front,rear 12
./venv/bin/python -I vehicles/limited/blender/super_truck.py -- <輸出資料夾> super-truck glb,front,rear 12
./venv/bin/python -I vehicles/limited/blender/rmp4.py -- <輸出資料夾> glb   # rmp4.glb 與 rmp4-cabin.glb；只要其一用 car 或 cabin
```

輸出的 `<id>.glb` 複製到本資料夾。造型寫在 `limited.py` 的 `MODELS`（車身／車艙斷面、`face` 燈組與開口輪廓）與各車的小函式；共用建車程式是 `vehicles/blender/carbuild.py`，載入由 `vehicles/glb-car.js` 處理。`RETRY` 屬正常；改完要看圖。

## 車室（RMP4、ZX 以外）

使用者 2026-12-25：「接下來把限定車的內裝也做修改」。第一人稱車室在 `vehicles/cabin/limited-cabin.js`，儀表畫面在 `limited-displays.js`，造型工具與一般車共用。無廠徽與文字。

| 車 | 重點 |
|---|---|
| 大牛 | 六角出風口、斜立直式螢幕、掀蓋啟動鈕、橘色六角紋座椅 |
| 賓賓哥跑車 | 四個渦輪出風口、弧面亮黑中控、沙色直條座椅 |
| 寶寶馬 | 儀表與中控相連的弧面長螢幕、菱格座椅、藍紅縫線 |
| 威孟龍 | 座椅間由車頂落到中控的金屬弧、細長中控與四個疊層旋鈕 |
| 老麥 | 無按鍵方向盤、偏向駕駛的直式螢幕 |
| 寶傑 | 五環儀表、台面計時錶、排檔桿、黑白格紋座椅、後方防滾架 |
| 馬金 | 米白轉速表、金屬排檔座、紅色直條座椅 |
| 超級卡車 | 單一橫螢幕、無儀表板、方形方向盤、寬扁中控、後排長椅 |

車外看到的車室顏色在 `limited.py` 的 `M['inside']` 與 `super_truck.py`，要與 `LIMITED_CABINS` 的 `theme` 一致。

## RMP4（旗艦，獨立腳本）

使用者 2026-12-22：「把RMP4盡你所能的優化，不論內裝或是外觀，多參考現在的旗艦車輛」「我說的是參考現實旗艦車輛」。保留先前核准的識別：深酒紅、玻璃車頂、選項 A 座艙配色、中央轉速表、圓轂方向盤。無廠徽與文字。

| 檔案 | 內容 |
|---|---|
| `blender/rmp4.py` | 車身斷面表、燈組、直柵、尾板、擴散器、中央鎖定輪圈 |
| `blender/rmp4_interior.py` | 儀表台、四個螢幕、旋鈕與滾輪、方向盤、前後座、門板、頂篷 |
| `blender/rmp4_kit.py` | 造型工具（滾邊、縫線、車削件）、嚴格布林運算、環境遮蔽烘焙、座艙匯出 |
| `../rmp4-cabin.js` | 第一人稱載入座艙；皮革紋、菱格、麂皮、碳纖由著色器畫，沒有貼圖檔；中控與副駕畫面 |

- 駕駛眼睛位置有兩份，必須一致：`rmp4_interior.py` 的 `EYE` 與 `limited-cars.js` 的 `eye`（測試會比對）。
- 座艙載入前、載入失敗時，使用 `drive-cockpit.js` 原本的程式座艙。
- 兩個校區頁不渲染即時後視鏡（場景太重），鏡面顯示固定的天空與地面；通行模式是即時鏡面。
- 面數：近看約 6.7 萬、16 m 外約 5 千；座艙約 12 萬，只在第一人稱載入。
- 布林運算輸出 `RETRY` 屬正常（換求解器重試）；`boolean failed` 會中止，不會輸出缺件的車。
- 預覽：`previews/02-rmp4.jpg`。
