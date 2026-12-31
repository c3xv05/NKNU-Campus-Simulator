# 清心路南段：大門圓環以東（2026-12-31）

使用者同意把清心路離開圓環的陡坡和周圍地形改成真實高度。

- 依據：`contours.json`，國土測繪中心 `B5000` 5 m 等高線判讀（平面約 ±2 m）；遊戲固定比真實高 4.7 m，比較前先扣除。
- 做法與 `facilities/qingxin-road` 相同：`scripts/build-qingxin-south-grade.py` → `data/qingxin-south-grade.js`，一個相加的高度場，`terrain.js` 與 `roads.js` 同時使用（選項 `qingxinSouthGrade:false` 可關閉）。不可只加在其中一邊。
- 圓環、師大路、入口車道高度不變；清心路在 (-62,356) 以北不變。最陡由約 28% 降到約 7%。
- 兩棟建築的 `platformOffset` 跟著抬高：397467188 +12.4、397467189 +7.5（後者照抬高後的地面取值，實際約再高 3 m）。
- 高度場變更後先重跑產生程式，再跑 `build-building-catalog.py`、`drive_gate_link.py`。

## 未處理

(-62,356) 以北到 (-9,207) 一段目前約 79–82 m，等高線約 85–88 m，低約 5–7 m；那一段在 2026-12-27 定過高度，這次沒動。

測試：`tests/qingxin-south.mjs`。
