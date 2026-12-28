# 清心路、操場南側環路與球場區的高程（2026-12-27）

使用者同意「整條依實際高度修，同意取消西南路口降低的 4.68 m」。

## 依據
- `contours.json`：國土測繪中心 WMTS `B5000`（1/5000 基本地形圖）5 m 等高線與標高點，目視判讀，內插約 ±2 m。圖磚未存入儲存庫。
- 遊戲整體比真實高程高約 4.7 m（大門與各路口一致），比較前先扣除，不要「更正」它。

## 做法
- `scripts/build-qingxin-grade.py` → `data/qingxin-grade.js`：**一個**相加的高度場，`terrain.js` 與 `roads.js` 同時使用（`qingxin-grade.js`）。只加在其中一邊會讓路面浮起或被土蓋住。建築地台、`data/elevation.json`、路線與寬度不變。
- 產生程式以「沒有這個場」的高度（選項 `qingxinGrade:false`）為基準，重跑結果相同。
- 道路目標高度寫在 `LINES`；`HOLD` 是必須留在原高度的鄰路（向陽路、S13、莘學路、燕窩路口兩條路）。S05、S04、圖資前路口不受影響。
- 清心路由南向北一路上坡，最陡約 8.4%（原本中段低 6–7 m）。環手星月大道操場南側與 S10 一併抬高，兩端順接回原高度。
- 籃球場西南路口降低的 4.68 m 已取消（`facilities/southwest-junction`，`drop` 為 0）：未降低時正好與等高線約 100 m 相符，低的其實是旁邊的清心路。

## 跟著改的地方
| 項目 | 內容 |
| --- | --- |
| 球場 | `facilities/sports-courts/layout.json` 的 `platformOffset`：籃球 +4.0、網球 +4.5、排球 +6.5；長條建築 +5.0。換算真實高程約 100.9／101.4／104.9 m（推估） |
| 籃球場東側出口 | 6 階下來已與清心路人行道同高，原本再往下的 18 階（模型自訂）改為平緩步道 |
| 圖資西北車道 | 由上坡變成下坡 3.35 m，改為均勻坡（約 22%，原緩坡曲線中段會到 45%）；挖方處車道與停車場兩片草坡取較低者，草坡不蓋到鋪面。B1 仍是 10.21 |

## 重建順序
`build-local-junction-grade.py` → `build-qingxin-grade.py` → `build-sports-courts.py` → `build-court-access.py` → `build-library-interior.py` → `build-library-rooms.py` → `build-stadium.py` → `build-swallow-dorm-interior.py`（只取 `site`）→ `build-building-catalog.py`。

## 待確認
- 球場各區的實際高度、圖資車道的實際坡度。
- 生科 B 館仍高於等高線 3–9 m（既有設定，未動）。

測試：`tests/qingxin-road.mjs`、`tests/junction-half-floor.mjs`、`tests/library-interior.mjs`、`tests/garage-s11.mjs`。
