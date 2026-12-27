# 平面圖編輯工具（霽遠樓 floorplan-editor／致理 zhili-editor）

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
- 底圖 `buildings/foresight/editor/standard-floor.png` 由 `scripts/draw-simulator-plans.py` 依遊戲資料重繪；圖面單位仍等於此圖像素（原圖第 2 頁 180dpi）。
- `tests/jiyuan-interior-geometry.py` 需設定 README 所述的基準環境變數；在未設定時連原始資料也會在「Non-Jiyuan campus data must remain identical」失敗，與編輯無關。

## 尺度核對（2026-11-28）
原圖上緣標註 1353／810／1353／400 公分，量得約 4.43 公分／單位（0.0443 m）；模型 `placement.scale`＝0.045936（含 1.1 倍），比標註尺度大約 3.7%。主通道中線量測約 2.0 m（標註尺度約 1.9 m）。可走寬度另扣玩家半徑 0.3 m 與牆厚 0.0825 m 各兩側，約 1.2～1.3 m。

## 致理大樓牆門編輯（zhili-editor.html，2026-11-28）
- 致理的牆不是由 `plan.json` 的房間多邊形決定，而是由 PDF 線稿自動辨識，再被 `buildings/zhili/overrides.json` 的人工編輯覆蓋（補牆 wall、開門 door、打通 open、清除範圍 clear、無門 nodoor、無出口 noexit、設備 fixture、窗 window）。所以致理的編輯頁編輯的是這些 overrides，不是房間多邊形。
- 底圖是各層 PDF 轉到「圖面公尺」座標的點陣圖（`buildings/zhili/editor/<樓層>.png`，24 px/m，與 `meta.json` 的 bounds 對齊），2F～8F 由 `python scripts/render-zhili-editor-backdrops.py` 產生，B1、1F 由 `scripts/draw-simulator-plans.py` 依遊戲資料重繪；頁面另疊遊戲目前已建的牆（`interior.json`，紅色）供核對。目前只開放 B1／1F／2F（3F 以上是實心塔樓）。
- 匯出格式 `{format:'nknu-zhili-edits', ops:[{op:'add'|'update',edit}, {op:'delete',id}]}`；套用：
```sh
python scripts/apply-zhili-edits.py 調整檔.json --dry-run
python scripts/apply-zhili-edits.py 調整檔.json         # 寫回 overrides.json（indent=1，無編輯時往返零差異）
python scripts/build-zhili-interior.py                  # 約 15 秒，需要 shapely／opencv／pymupdf
node tests/zhili-interior.mjs
```
- 編輯頁只處理 wall／door／open／clear／nodoor／noexit；fixture、window 只顯示。更新時會保留 note／source／w／top／closed 等未改動欄位。

## 開發者限定
兩個編輯頁都經 `developer-gate.js`：沿用遊戲的開發者登入（`developer-auth.js`，同一個 sessionStorage），沒登入就顯示密碼畫面。站長與協作者都能進入。這是介面便利，不是安全機制——公開的靜態網站上，程式碼與所有資料本來就看得到（密碼只存雜湊）。真正的把關在於調整檔必須由維護者（Claude／使用者）套用並合併進專案，頁面本身沒有任何寫入遠端的能力，也沒有放任何憑證。兩頁沒有從遊戲介面連結，只靠網址進入。

## 致理建置規則（2026-11-29）
- 手繪門最後處理，一定打通；門扇迴轉範圍（門寬，上限 1 m）內的自動牆塊會清掉（核心、外牆帶、手繪牆保留）；相鄰共線的手繪門合併成一個門洞。
- 一般手繪牆（無 w／source）兩端：正前方 1 m 內有牆就延伸接上（不穿過門洞）；否則側邊 0.35 m 內的縫補起來。手繪牆穿過或覆蓋的原圖門與出入口取消；自動外牆開窗不切手繪牆。
- 手繪牆只會建在樓層外框內；2F 另外允許畫在同高的裙樓屋頂廣場上。畫在外框外的牆會被裁掉——要外移外牆得改外框（例：1F 西側 x26.17）。
- 長度 ≥ 2.5 m 的「打通」預設保留外牆帶；在該筆 open 加 `"band": true` 才會打穿外牆。
