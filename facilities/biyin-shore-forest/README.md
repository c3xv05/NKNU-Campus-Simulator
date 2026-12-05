# 碧茵湖周邊樹林

使用者 2026-12-05：「基本上碧茵湖周圍都是樹」。原本湖周屬舊分區 C3（雜草，備註「待確認」）與 B3（未定），湖邊 25 m 內 0 棵樹。

- `layout.json`：林帶寬度（湖岸外 35 m）、2 m 網格、道路淨距、樹距 6.5 m（同 R04／R09 茂密林）與獨立亂數種子。均為模型配置，非實測植被邊界。
- `node scripts/build-biyin-shore-forest.mjs` → `data/biyin-shore-forest.js`：校界內、湖岸 35 m 內、非建築／道路的格子，從湖岸往外填滿，**不越過湖邊道路**（492887729／492887731），所以林帶停在步道內側。
- `biyin-shore-forest.js`：`inBiyinShoreForest(x,z)`；`landcover.coverAt` 只在非 legacy 時回傳 `forest`，凍結的種子植栽序列不受影響（全校原有 2,451 棵樹位置完全不變）。
- `landscape.js` 在種子植栽之後用自己的亂數加種約 194 棵，再經一般的現況過濾（距路緣、建築、湖 ≥3 m）。林帶內原有雜草改為林地（雜草 −357）。
- 湖南岸（約 +z 方向）道路緊貼湖邊、外側即校界，沒有種樹空間。
- 測試：`tests/biyin-shore-forest.mjs`。
