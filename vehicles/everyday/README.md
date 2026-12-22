# 一般車與跑車（Blender 模型）

使用者 2026-12-22：「我也不希望一般車輛這麼的簡潔」。致理 B1 停的七款車（`vehicles/garage-cars.js` 的 `POPULAR_MODELS`、`SPORTS_MODELS`）由同一支參數化腳本產生，尺寸沿用遊戲規格。外型為自行設計的通用車款，無廠徽、車牌空白。

```bash
python3.13 -m venv venv && ./venv/bin/pip install -r vehicles/blender/requirements.txt
./venv/bin/python -I vehicles/everyday/blender/everyday.py -- <輸出資料夾> <suv|ev|cross|sedan|gt|coupe|super> glb,front,side,rear 12
```

輸出的 `<id>.glb` 複製到本資料夾即可；載入、換漆色、車輪與遠處精簡版由 `vehicles/glb-car.js` 處理。

- 真的開窗洞：玻璃後面有座椅、儀表台、方向盤。門縫、把手、後照鏡、頭尾燈、水箱罩、輪圈各款不同。
- 建車程式在 `vehicles/blender/carbuild.py`，與 `vehicles/limited/` 共用；改它之後兩邊都要檢查。
- 布林運算偶爾會吃掉整片車頂或車身；`carkit.py` 的 `boolean()` 會檢查並自動微調重試（輸出 `RETRY` 屬正常）。改參數後仍要看圖。
- 第一人稱：儀表在 `drive-cockpit.js`，內裝在 `vehicles/cabin/everyday-cabin.js`。車室配色（`everyday.py` 的 `M['inside']`）與 `CABIN_THEMES` 相同，要一起改。
