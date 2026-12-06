# 燕巢校區外圍樹林

使用者 2026-12-06：「基本上目前燕巢校區以外都是樹」。

- 範圍：校界（`campus.boundary`）以外，到地形網格邊緣往內 4 m 為止（x −456～476、z −576～576）。
- `layout.json`：
  - 樹距 8.5 m，比校內密林的 6.5 m 寬，以減輕負擔。
  - 距離：離校界 ≥2.5 m、離路緣 ≥3 m、離警衛室與碧茵湖 ≥3 m。
  - 空地（clearings）：
    - 大門往校外的行車通道（campus-link 出入口，x −300～−236、z ≥512）
    - 側門外
    - 環手星月大道（218881799）和北側道路（293423736）延伸到校外的端點
  - 樹距和空地範圍都是模型配置，不是實測。
- 建置：`node scripts/build-yanchao-outside-forest.mjs` 產生 `data/yanchao-outside-forest.js`，由 `yanchao-outside-forest.js` 判斷範圍。
- 地表分類：`landcover.coverAt` 只在非 legacy 時把外圍回傳成 forest。
- 種樹：`landscape.js` 在所有過濾之後，用獨立的亂數種子加種約 8,400 棵，標記 `outside:true`。
  - 校內植栽位置完全不變。
  - 外圍的樹不投陰影，用各自的 InstancedMesh，樹冠幾何另外複製一份，因為每個 mesh 的 instanceFade 是各自的。
- 效能：外圍約多 340 萬個三角形（不算陰影）。如果低階筆電太卡，先把 `spacing` 放寬。
- 測試：`tests/yanchao-outside-forest.mjs`。
