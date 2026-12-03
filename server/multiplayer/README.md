# 多人連線伺服器（Cloudflare Workers + Durable Objects）

遊戲網站仍是 GitHub Pages 靜態網站；這個資料夾是另外部署到 Cloudflare 的小型即時伺服器，只負責轉送玩家位置。

- 每個校區一個房間：`/room/yanchao`、`/room/heping`（各一個 Durable Object）。
- 傳送內容：暱稱（最多 12 字）、8 種衣服顏色之一、位置／朝向、移動方式（步行／騎車／開車／空中觀察）。沒有帳號、聊天或個資。
- 每房最多 24 人；每個連線每秒最多 12 則訊息；所有欄位在伺服器端再次檢查（`multiplayer-protocol.js` 與前端共用）。
- 只接受 `wrangler.toml` 裡 `ALLOWED_ORIGINS` 列出的網頁來源（預設 `https://c3xv05.github.io` 與本機 8000 埠）。
- 使用 WebSocket Hibernation：沒人說話時房間休眠不計時；前端每 25 秒送的 `ping` 由 Cloudflare 直接回 `pong`，不會喚醒房間。

## 免費額度估算

Workers 免費方案可使用 SQLite 型 Durable Objects（`wrangler.toml` 已設定 `new_sqlite_classes`）。Durable Objects 免費每日 100,000 次請求，每日 00:00 UTC（台灣早上 8 點）重置；收到的 WebSocket 訊息以 20 則算 1 次請求，送出的訊息不計費。

前端移動時每秒送 5 次，靜止時 10 秒送 1 次。估算：10 人**同時、整段時間都在移動**的情況下，每小時約 9,000 次請求，一天可撐約 11 小時；有人站著不動時會更省。免費方案超過額度只會讓當天連線失敗，**不會產生費用**（除非你自己升級成付費方案）。

## 部署步驟（MacBook）

1. 安裝 Node.js LTS：<https://nodejs.org/>（Intel Mac 選 macOS Installer 即可）。
2. 註冊免費 Cloudflare 帳號：<https://dash.cloudflare.com/sign-up>。
3. 在終端機：

   ```sh
   cd NKNU-Campus-Simulator/server/multiplayer
   npm install
   npx wrangler login      # 會開瀏覽器授權 Cloudflare
   npx wrangler deploy
   ```

   第一次部署可能要求你設定 `workers.dev` 子網域，照提示取一個名稱即可。完成後會顯示網址，例如
   `https://nknu-campus-multiplayer.<你的子網域>.workers.dev`。
4. 打開這個網址應顯示 `NKNU campus multiplayer: ok`。
5. 編輯專案根目錄的 `multiplayer-config.js`，把 `https://` 換成 `wss://` 填進去：

   ```js
   export const MULTIPLAYER_SERVER='wss://nknu-campus-multiplayer.<你的子網域>.workers.dev';
   ```

   這是公開網址，不是密碼，可以放在前端。提交並推上 GitHub Pages 後，遊戲左側工具列的「👥 多人連線」就能使用。

不需要任何 API 金鑰或密碼放進專案；`wrangler login` 的授權只存在你的電腦上。

## 本機測試

```sh
# 終端機 1：多人伺服器
cd server/multiplayer && npx wrangler dev --port 8787
# 終端機 2：網站
python3 -m http.server 8000
```

開兩個瀏覽器視窗到 <http://localhost:8000/?mp=ws://127.0.0.1:8787>，各自在「👥 多人連線」輸入暱稱後按「連線」。

自動測試：`node tests/multiplayer.mjs`（房間邏輯，不需網路）；兩個伺服器都開著時，`node tests/multiplayer-browser.cjs`（兩個無頭瀏覽器互相看見、騎車狀態同步、「前往」傳送、離線移除；加 `PAGE=heping.html` 測和平）。

## 調整

- 允許的網站來源：`wrangler.toml` 的 `ALLOWED_ORIGINS`（改網域或加自訂網域時要更新，然後重新 `npx wrangler deploy`）。
- 人數上限、訊息頻率：`multiplayer-protocol.js` 的 `MAX_PLAYERS`、`SEND_INTERVAL_MS`、`RATE_LIMIT_PER_SEC`（前後端共用，改完前端推上 GitHub、伺服器重新部署）。
- 用量查詢：Cloudflare 後台 → Workers & Pages → `nknu-campus-multiplayer` → Metrics。
