# 霽遠樓平面圖編輯工具（floorplan-editor）

非程式人員用的 2D 編輯頁：在使用者提供的原始平面圖上，拖曳寢室／浴室／走廊／公共空間的角點與門位置，匯出「調整檔」，再由 `scripts/apply-plan-edits.py` 套用到 `buildings/foresight/plan.json`。**只編輯平面資料；3D 與碰撞仍由既有腳本重建**，沒有另一套資料來源。

## 使用者怎麼用與匯出
1. 開啟網站上的 `floorplan-editor.html`（需從網站或本機 http 伺服器開啟，直接雙擊檔案會讀不到資料）。
2. 點房間或浴室選取，拖曳白色圓點調整牆角，紅色方塊是門；雙擊邊線新增角點，Delete 刪除選取的角點。「量測距離」會同時顯示遊戲模型公尺與依原圖標註尺度的公尺。
3. 完成後按「下載調整檔」得到 `jiyuan-plan-edits-日期.json`，上傳到與 Claude 的對話並說「請套用這個調整檔」。檔案太大時改按「複製 JSON」貼上。
4. 修改會自動暫存在該瀏覽器（localStorage），可用「匯入先前的調整檔」接續。

## 開發者套用流程
```sh
python scripts/apply-plan-edits.py 調整檔.json --dry-run   # 先驗證
python scripts/apply-plan-edits.py 調整檔.json             # 寫回 plan.json（數值相同者保留原寫法，diff 最小）
python scripts/build-building-catalog.py                    # 重建室內（需要 shapely）
node tests/jiyuan-interior.mjs
```
- 調整檔格式：`{format:'nknu-plan-edits', building:'foresight', edits:[{kind,id,polygon,door|doors}]}`，kind＝rooms／bathrooms／corridors／publicSpaces；座標是圖面單位（原圖 180dpi 的 1 像素）。腳本會檢查多邊形數量、面積與圖面範圍，找不到的 ID 直接報錯。
- 改了浴室多邊形時，`layout` 內設備座標不會跟著動，需重跑 `scripts/build-jiyuan-bath-layouts.py` 並核對。
- 規則仍適用：浴室只能由寢室進入、房間浴室不可侵入走廊保留區、XYZ 1.1 倍、樓層隔離。編輯頁只做「新增的侵入走廊」提示，不能取代測試。
- 底圖 `buildings/foresight/source/plan-page2-180dpi.png` 由 `dormitory-plans.pdf` 第 2 頁以 180dpi 輸出（`pymupdf`），圖面單位與此圖像素一致。
- `tests/jiyuan-interior-geometry.py` 需設定 README 所述的基準環境變數；在未設定時連原始資料也會在「Non-Jiyuan campus data must remain identical」失敗，與編輯無關。

## 尺度核對（2026-11-28）
原圖上緣標註 1353／810／1353／400 公分，量得約 4.43 公分／單位（0.0443 m）；模型 `placement.scale`＝0.045936（含 1.1 倍），比標註尺度大約 3.7%。主通道中線量測約 2.0 m（標註尺度約 1.9 m）。可走寬度另扣玩家半徑 0.3 m 與牆厚 0.0825 m 各兩側，約 1.2～1.3 m。
