# 大牛（Blender 重製）

使用者 2026-12-22：限定車「太過幾何」，先重做「大牛」當樣板。流程同 `vehicles/zx/`：腳本建模 → 出圖給使用者確認 → 才接進遊戲。

**目前狀態：外觀第一版，等使用者確認；遊戲內仍是 `vehicles/limited-cars.js` 的舊模型。** `.glb` 尚未放進倉庫。

```bash
python3.13 -m venv venv && ./venv/bin/pip install -r vehicles/big-bull/blender/requirements.txt
./venv/bin/python -I vehicles/big-bull/blender/big_bull.py -- <輸出資料夾> glb,front,side,rear,top,low 41
```

- 約 2.7 萬三角形、GLB 約 0.8 MB。目標是每台限定車 3–4 萬以內（使用者用 Intel MacBook Air）。
- 軸距、輪徑沿用遊戲規格；車頭朝 +x，匯出後轉 +90° 即遊戲的 −Z。無廠徽、無文字。
- 物件：`BB_shell`、`BB_wheel_FL/FR/RL/RR`（原點在輪心）與各自的 `_caliper`（不跟著轉）。
- 玻璃為不透明深色，沒有車廂；第一人稱沿用 `drive-cockpit.js`。
- 接進遊戲時要給材質環境反射（場景沒有 `scene.environment`），並檢查車漆上的陰影細紋（shadow bias）。

`previews/01-v1.jpg` 是 Blender 算圖；`02-old-new-realtime.jpg` 是獨立測試頁的 three.js 即時畫面新舊對照，不是遊戲內截圖。
