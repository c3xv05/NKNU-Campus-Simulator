# 大牛（Blender 重製）

使用者 2026-12-22：限定車「太過幾何」，先重做「大牛」當樣板；看過第一版後同意，已接進遊戲（`BigBull.glb`，由 `vehicles/glb-car.js` 載入；`vehicles/limited-cars.js` 的舊造型只當載入前的替身）。

改外觀後重新輸出，把 `BigBull.glb` 複製回本資料夾：

```bash
python3.13 -m venv venv && ./venv/bin/pip install -r vehicles/blender/requirements.txt
./venv/bin/python -I vehicles/big-bull/blender/big_bull.py -- <輸出資料夾> glb,front,side,rear,top,low 41
```

- 約 2.7 萬三角形、GLB 約 0.8 MB。目標是每台限定車 3–4 萬以內（使用者用 Intel MacBook Air）。
- 軸距、輪徑沿用遊戲規格；車頭朝 +x，匯出後轉 +90° 即遊戲的 −Z。無廠徽、無文字。
- 物件：`BB_shell`、`BB_wheel_FL/FR/RL/RR`（原點在輪心）與各自的 `_caliper`（不跟著轉）。
- 玻璃為不透明深色，沒有車廂；第一人稱沿用 `drive-cockpit.js`。
- `far`：遠處用的精簡單件版本。環境反射與材質合併在 `glb-car.js`。

`previews/01-v1.jpg` 是 Blender 算圖；`02-old-new-realtime.jpg` 是獨立測試頁的 three.js 即時畫面新舊對照，不是遊戲內截圖。
