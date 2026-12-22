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
| `rmp4` | RMP4 | 酒紅漆、深色玻璃車頂、貫穿日行燈、刀鋒尾燈、中置雙出 |

```bash
python3.13 -m venv venv && ./venv/bin/pip install -r vehicles/blender/requirements.txt
./venv/bin/python -I vehicles/limited/blender/limited.py -- <輸出資料夾> <id> glb,front,rear 12
./venv/bin/python -I vehicles/limited/blender/super_truck.py -- <輸出資料夾> super-truck glb,front,rear 12
```

輸出的 `<id>.glb` 複製到本資料夾。造型寫在 `limited.py` 的 `MODELS`（車身／車艙斷面、`face` 燈組與開口輪廓）與各車的小函式；共用建車程式是 `vehicles/blender/carbuild.py`，載入由 `vehicles/glb-car.js` 處理。`RETRY` 屬正常；改完要看圖。
