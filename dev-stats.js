// 開發用效能面板：網址加 ?stats=1 才會載入，平常不下載、不佔每幀成本。
// Stats 取自 three@0.160.1 套件內附的 examples/jsm/libs/stats.module.js（MIT），
// 與 three 同一個套件與版本，沒有新增依賴。第二行顯示 renderer.info 的繪製量，
// 用來比較改動前後的 draw call 與三角形數。「分析繪製」按鈕（dev-draw-breakdown.js）列出 draw call 來自哪些物件。
const STATS_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/libs/stats.module.js';

export function mountStats(renderer) {
  if (!new URLSearchParams(location.search).has('stats')) return () => {};
  let stats = null, label = null, tick = 0, breakdown = null;
  import('./dev-draw-breakdown.js').then(({ createDrawBreakdown, mountBreakdownPanel }) => {
    breakdown = createDrawBreakdown(renderer);
    window.nknuDrawBreakdown = frames => breakdown.analyze(frames);
    mountBreakdownPanel(breakdown);
  }).catch(() => {});
  import(STATS_URL).then(({ default: Stats }) => {
    stats = new Stats();
    Object.assign(stats.dom.style, { position: 'fixed', top: 'auto', left: '8px', bottom: '8px', zIndex: 5, opacity: .85 });
    label = document.createElement('div');
    Object.assign(label.style, {
      position: 'fixed', left: '8px', bottom: '58px', zIndex: 5, font: '11px/1.4 monospace',
      color: '#ece6da', background: '#5f6b66cc', padding: '3px 7px', borderRadius: '6px', pointerEvents: 'none'
    });
    document.body.append(stats.dom, label);
  }).catch(() => {});
  // 在 renderer.render() 之後呼叫；info 每次 render 會重置，所以必須在其後讀取。
  return function update() {
    breakdown?.frameEnd();
    if (!stats) return;
    stats.update();
    if (tick++ % 30) return; // 第一幀立刻更新，之後每 30 幀一次
    const { render, memory } = renderer.info;
    label.textContent = `dpr ${renderer.getPixelRatio()} · calls ${render.calls} · tris ${render.triangles} · geometries ${memory.geometries} · textures ${memory.textures}`;
  };
}
