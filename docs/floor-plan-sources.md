# 平面圖來源與公開範圍

2026-12-26 逐位元組比對總務處公開頁面〈各大樓平面圖〉
（https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain ）的燕巢校區檔案。

## 公開頁面有、儲存庫保留原檔

致理大樓舊版 B1、1F 與 2F～8F、高斯、寰宇、科技、生物 A／B 館、圖資，歸燕食巢 3F、4F 與舊版 B1～2F，以及燕巢配置圖。

## 公開頁面沒有、原檔已移出儲存庫

| 建築 | 圖面 | 重繪示意圖 |
|---|---|---|
| 致理大樓 | 新版 B1、1F | `buildings/zhili/plans/` |
| 歸燕食巢 | 新版 B1、1F、2F | `buildings/swallow-restaurant/plans/` |
| 霽遠樓 | 宿舍圖第 1、2 頁與兩份核對稿 | `buildings/foresight/plans/` |
| 詠絮樓 | 宿舍圖第 3、4 頁 | `buildings/yongxu/plans/`（遊戲只有外框，沒有室內） |
| 燕窩 | 宿舍圖第 5～8 頁 | `buildings/swallow-dorm/plans/` |

- 示意圖由 `python3 scripts/draw-simulator-plans.py` 讀取遊戲資料產生，不讀原圖；不標單位名稱與機房、電信、配電等用途。改動室內後重跑即可。
- 原檔路徑列在 `.gitignore`。要重新量圖時，把自己保存的原檔放回原路徑，抽牆腳本照常可用；不可提交，也不要再把原圖轉成圖片放進儲存庫。
- 遊戲執行、目錄建置與測試都不需要原檔（各棟 `walls.json`、`plan.json`、`interior.json` 已保存判讀結果）。
- 刪除只影響目前版本，Git 歷史仍保留舊檔。
