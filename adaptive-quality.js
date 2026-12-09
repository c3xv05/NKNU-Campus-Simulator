// 自動畫質：依實際幀時間調整繪圖解析度（pixel ratio），必要時最後關掉太陽陰影。
// 不偵測 GPU 型號，只看「這台機器現在跑多快」：Intel 內顯 Retina 筆電與手機最需要。
// 不改任何幾何、地形或建築資料；只改 renderer 的解析度與一個光源的陰影開關。
//
// 網址參數（會記在 localStorage，之後不用再帶）：
//   ?quality=auto  自動（預設）
//   ?quality=high  固定最高解析度
//   ?quality=low   固定 1.0 倍、不降陰影
// 自動化瀏覽器（Playwright 等，navigator.webdriver）預設固定最高，避免測試截圖隨速度改變；
// 測試要試自動模式時明確帶 ?quality=auto。

const MODE_KEY = 'nknu-quality-mode';
const LEVEL_KEY = 'nknu-quality-level';
const STEPS = [2, 1.75, 1.5, 1.25, 1, 0.85, 0.75];
const WINDOW = 90;          // 每 90 幀評估一次
const WINDOW_MS = 3000;     // 很慢的機器湊不到 90 幀：滿 3 秒且至少 5 幀也評估
const GAP_MS = 1000;        // 單獨一次超過 1 秒的間隔視為暫停（開地圖、對話框）；連續兩次才算真的慢
const WARMUP_MS = 4000;     // 載入、編譯 shader 後的前幾秒不算
const SETTLE_MS = 2500;     // 調整後先等畫面穩定
const SLOW_MS = 1000 / 42;  // 第 75 百分位幀時間超過約 24 ms（低於 42 fps）就降
const FAST_MS = 1000 / 57;  // 連續 3 個視窗都快於約 17.5 ms 才試著升回

function readMode() {
  const asked = new URLSearchParams(location.search).get('quality');
  if (['auto', 'high', 'low'].includes(asked)) {
    try { localStorage.setItem(MODE_KEY, asked); } catch {}
    return asked;
  }
  if (navigator.webdriver) return 'high';
  try { return localStorage.getItem(MODE_KEY) || 'auto'; } catch { return 'auto'; }
}

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {{maxRatio:number, minRatio?:number, shadowLight?:THREE.Light|null}} options
 * @returns {{tick:(now:number)=>void, state:()=>object}} 每幀 render 之後呼叫 tick(now)
 */
export function mountAdaptiveQuality(renderer, { maxRatio, minRatio = 0.75, shadowLight = null } = {}) {
  const mode = readMode();
  const top = Math.max(minRatio, maxRatio);
  const levels = [top, ...STEPS.filter(r => r < top - 0.01 && r >= minRatio)];
  let index = 0, ceiling = 0, shadows = !!shadowLight?.castShadow;
  const set = i => {
    index = Math.max(0, Math.min(levels.length - 1, i));
    renderer.setPixelRatio(levels[index]);
  };

  if (mode === 'low') set(Math.max(0, levels.findIndex(r => r <= 1)));
  else if (mode === 'auto') {
    // 從上次這台機器穩定的等級開始，避免每次重新整理都先卡幾秒。
    let saved = -1;
    try { saved = levels.indexOf(Number(localStorage.getItem(LEVEL_KEY))); } catch {}
    set(saved > 0 ? saved : 0);
  } else set(0);

  const samples = [];
  let last = 0, start = 0, windowStart = 0, gapBefore = false, settleUntil = 0, fastWindows = 0, raisedAt = -Infinity;

  function remember() {
    try { localStorage.setItem(LEVEL_KEY, String(levels[index])); } catch {}
  }

  function lower(now) {
    if (now - raisedAt < 10000) ceiling = Math.max(ceiling, index + 1); // 剛升上去就變慢：之後不再升到這一級
    if (index < levels.length - 1) set(index + 1);
    else if (shadows && shadowLight) { shadowLight.castShadow = false; shadows = false; }
    else return;
    remember();
  }

  function raise(now) {
    if (index <= ceiling) return;
    set(index - 1); raisedAt = now; remember();
  }

  function tick(now) {
    if (mode !== 'auto') return;
    if (!start) start = now;
    const dt = now - last; last = now;
    // 切走分頁、開對話框造成的一次長間隔不算；連續長間隔是機器真的慢，要算，否則越慢越不會降。
    if (document.hidden || dt <= 0) { samples.length = 0; gapBefore = false; return; }
    const gap = dt > GAP_MS;
    if (gap && !gapBefore) { gapBefore = true; return; }
    gapBefore = gap;
    if (now - start < WARMUP_MS || now < settleUntil) { samples.length = 0; return; }
    if (!samples.length) windowStart = now;
    samples.push(Math.min(dt, 3000));
    if (samples.length < WINDOW && !(now - windowStart >= WINDOW_MS && samples.length >= 5)) return;
    const p75 = samples.sort((a, b) => a - b)[Math.floor(samples.length * 0.75)];
    samples.length = 0;
    if (p75 > SLOW_MS) { fastWindows = 0; lower(now); settleUntil = now + SETTLE_MS; }
    else if (p75 < FAST_MS && ++fastWindows >= 3) { fastWindows = 0; raise(now); settleUntil = now + SETTLE_MS; }
  }

  return {
    tick,
    state: () => ({ mode, ratio: levels[index], shadows: shadowLight ? shadows : null })
  };
}
