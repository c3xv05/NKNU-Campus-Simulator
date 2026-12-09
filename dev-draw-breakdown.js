// 開發用：把一幀的 draw call 與三角形數，依場景物件分類列出（主畫面與陰影分開）。
// 只在 ?stats=1 時由 dev-stats.js 動態載入；平常不下載，也不改 renderer。
//
// 原理：three 0.160.1 的主畫面與陰影都經過 renderer.renderBufferDirect()（陰影那一趟 scene 參數是 null）。
// 分析時暫時包住這個函式，用每次呼叫前後 renderer.info 的差值記帳，所以數字與 info 完全一致；
// 分析完立刻還原。分類：場景第一層物件名稱（大類），再加上它底下第一層有名字的子物件（細項）。
//
// 注意：three 0.160.1 在畫完陰影「之後」才歸零 renderer.info，所以面板上的 calls／tris 不含陰影；這裡有含。
//
// 使用：效能面板的「分析繪製」按鈕，或在主控台 / 測試中 await window.nknuDrawBreakdown(frames)。

const UNNAMED = '（無名）';

function categoryOf(object) {
  // 往上找到場景的直接子物件（大類）以及大類底下那一層（細項）。
  let node = object, child = null;
  while (node.parent && !node.parent.isScene) { child = node; node = node.parent; }
  const top = node.name || `${UNNAMED}${node.type}`;
  let detail = child && child !== node ? child.name : '';
  if (!detail) detail = object !== node ? object.name : '';
  return { top, detail: detail || UNNAMED };
}

export function createDrawBreakdown(renderer) {
  const original = renderer.renderBufferDirect;
  let job = null;

  function patched(camera, scene, geometry, material, object, group) {
    const info = renderer.info.render, calls = info.calls, tris = info.triangles;
    const result = original.call(this, camera, scene, geometry, material, object, group);
    const dc = info.calls - calls;
    if (dc > 0 && job) {
      const pass = scene === null ? 'shadow' : 'main';
      const { top, detail } = categoryOf(object);
      const key = top + '\u0000' + detail;
      let row = job.rows.get(key);
      if (!row) job.rows.set(key, row = { top, detail, main: 0, shadow: 0, mainTris: 0, shadowTris: 0, objects: new Set() });
      row[pass] += dc;
      row[pass + 'Tris'] += info.triangles - tris;
      row.objects.add(object.id);
    }
    return result;
  }

  // 由效能面板在每次 render 之後呼叫：一幀結束、下一幀開始。
  function frameEnd() {
    if (!job) return;
    if (!job.started) { job.started = true; renderer.renderBufferDirect = patched; return; }
    if (++job.done < job.frames) return;
    renderer.renderBufferDirect = original;
    const n = job.frames, rows = [...job.rows.values()].map(r => ({
      top: r.top, detail: r.detail, objects: r.objects.size,
      main: r.main / n, shadow: r.shadow / n, mainTris: Math.round(r.mainTris / n), shadowTris: Math.round(r.shadowTris / n)
    }));
    const finish = job.resolve;
    job = null;
    finish(summarize(rows, n));
  }

  /** 錄下接下來 frames 幀（預設 1），回傳 Promise<{frames,total,byTop,rows}>。 */
  function analyze(frames = 1) {
    if (job) return job.promise;
    let resolve;
    const promise = new Promise(r => { resolve = r; });
    job = { frames: Math.max(1, frames | 0), done: 0, started: false, rows: new Map(), resolve, promise };
    return promise;
  }

  return { analyze, frameEnd };
}

function summarize(rows, frames) {
  const add = (a, r) => {
    a.main += r.main; a.shadow += r.shadow; a.mainTris += r.mainTris; a.shadowTris += r.shadowTris; a.objects += r.objects;
    return a;
  };
  const zero = name => ({ top: name, main: 0, shadow: 0, mainTris: 0, shadowTris: 0, objects: 0 });
  const tops = new Map();
  for (const r of rows) add(tops.get(r.top) || tops.set(r.top, zero(r.top)).get(r.top), r);
  const cost = r => r.main + r.shadow;
  const total = rows.reduce(add, zero('合計'));
  return {
    frames, total,
    byTop: [...tops.values()].sort((a, b) => cost(b) - cost(a)),
    rows: rows.sort((a, b) => cost(b) - cost(a))
  };
}

// ---- 面板（莫蘭迪色，簡約） ----
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n * 10) / 10);

export function mountBreakdownPanel(breakdown) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '分析繪製';
  Object.assign(button.style, {
    position: 'fixed', left: '8px', bottom: '84px', zIndex: 5, font: '12px system-ui, sans-serif',
    color: '#4b4540', background: '#e4ddd2', border: '1px solid #b9ad9e', borderRadius: '6px', padding: '3px 9px', cursor: 'pointer'
  });
  const panel = document.createElement('div');
  Object.assign(panel.style, {
    position: 'fixed', left: '8px', bottom: '114px', zIndex: 6, maxHeight: '62vh', width: 'min(560px, calc(100vw - 16px))',
    overflow: 'auto', display: 'none', font: '12px/1.45 system-ui, sans-serif', color: '#3f3b37',
    background: '#efeae2f2', border: '1px solid #c9beb0', borderRadius: '10px', padding: '10px 12px', boxShadow: '0 6px 18px #0002'
  });
  document.body.append(button, panel);

  const table = (title, list, withDetail) => {
    const head = `<tr style="color:#7d7268;text-align:right"><th style="text-align:left">${title}</th><th>主畫面</th><th>陰影</th><th>三角形</th><th>陰影三角形</th><th>物件</th></tr>`;
    const body = list.map(r => `<tr style="text-align:right;border-top:1px solid #ddd4c8">
      <td style="text-align:left;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(withDetail ? r.top + ' / ' + r.detail : r.top)}">${esc(withDetail ? r.top + ' / ' + r.detail : r.top)}</td>
      <td>${fmt(r.main)}</td><td>${fmt(r.shadow)}</td><td>${fmt(r.mainTris)}</td><td>${fmt(r.shadowTris)}</td><td>${r.objects}</td></tr>`).join('');
    return `<table style="width:100%;border-collapse:collapse;margin:6px 0 10px">${head}${body}</table>`;
  };

  function show(result) {
    const t = result.total;
    panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <strong style="font-size:13px">一幀的繪製來源</strong>
        <span style="color:#7d7268">平均 ${result.frames} 幀 · 合計 ${fmt(t.main + t.shadow)} calls（陰影 ${fmt(t.shadow)}）· ${fmt(t.mainTris + t.shadowTris)} 三角形</span>
        <button type="button" data-close style="border:0;background:none;font-size:15px;cursor:pointer;color:#7d7268">✕</button></div>
      ${table('大類', result.byTop, false)}
      ${table('細項（前 25）', result.rows.slice(0, 25), true)}
      <div style="color:#7d7268">包含陰影（左下角 renderer.info 的 calls 不含陰影，因為 three 在畫完陰影後才歸零）。完整資料已輸出到主控台（console.table）。數字是目前視角，換位置要再分析一次。</div>`;
    panel.style.display = 'block';
    panel.querySelector('[data-close]').onclick = () => { panel.style.display = 'none'; };
    console.table(result.byTop);
    console.table(result.rows);
  }

  button.onclick = async () => {
    button.disabled = true; button.textContent = '分析中…';
    try { show(await breakdown.analyze(5)); } finally { button.disabled = false; button.textContent = '分析繪製'; }
  };
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
