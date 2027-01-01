# 清心路南段與花海：大門圓環到莘學路口（2026-12-31）

使用者同意把清心路離開圓環的陡坡和周圍地形改成真實高度。

- 依據：`contours.json`，國土測繪中心 `B5000` 5 m 等高線判讀（平面約 ±2 m）；遊戲固定比真實高 4.7 m，比較前先扣除。
- 做法與 `facilities/qingxin-road` 相同：`scripts/build-qingxin-south-grade.py` → `data/qingxin-south-grade.js`，一個相加的高度場，`terrain.js` 與 `roads.js` 同時使用（選項 `qingxinSouthGrade:false` 可關閉）。不可只加在其中一邊。
- 圓環、師大路、映月湖、入口車道高度不變；清心路在 (50,157) 以北不變。最陡由約 28% 降到約 8%。
- 同日第二次（使用者同意）：清心路 (-62,356) 到 (50,157)、兩旁坡地與整片花海也抬到等高線（路面 85–88 m、花海約 90–95 m，原本低 4–8 m）。莘學路下端約 80 m 跟著接到同一路口，最陡約 13.5%。
- 路南側只調整路旁約 55–105 m 的坡地，更外側維持原樣。
- 兩棟建築的 `platformOffset` 跟著抬高：397467188 +12.4、397467189 +10.1。
- 397467188（圓環東南側的長形建築，2026-12-31 使用者同意）：改用國土測繪中心電子地圖輪廓，2023 正射影像屋頂相符；面積約 774→482 m²、重心西移約 12.6 m。`platformAnchor` 固定在原位置，地坪高度不變；舊輪廓存在 `beforeRelocationRing`。西北側的柏油空地見 `facilities/main-gate/README.md`。
- 高度場變更後先重跑產生程式，再跑 `build-building-catalog.py`、`drive_gate_link.py`。

測試：`tests/qingxin-south.mjs`。
