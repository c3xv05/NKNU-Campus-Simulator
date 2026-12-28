// 自動畫質：依實際幀時間調整繪圖解析度（pixel ratio），必要時最後關掉太陽陰影。
// 不偵測 GPU 型號，只看「這台機器現在跑多快」：Intel 內顯 Retina 筆電與手機最需要。
// 不改任何幾何、地形或建築資料；只改 renderer 的解析度與一個光源的陰影開關。
//
// 網址參數（會記在 localStorage，之後不用再帶）：
//   ?quality=auto  自動（預設）
//   ?quality=high    固定螢幕原生解析度（最多 2 倍）、高精度陰影
//   ?quality=medium  固定 1.5 倍、一般陰影
//   ?quality=low     固定 1.0 倍、關閉陰影
// 遊戲內「⚙ 設定 → 畫質」是同一個設定，三個頁面共用。
// 自動化瀏覽器（Playwright 等，navigator.webdriver）預設固定最高，避免測試截圖隨速度改變；
// 測試要試自動模式時明確帶 ?quality=auto。

const MODE_KEY = 'nknu-quality-mode';
export const QUALITY_MODES = ['auto', 'high', 'medium', 'low'];
const FIXED = { high: { ratio: 2, shadowMap: 2048 }, medium: { ratio: 1.5, shadowMap: 1024 }, low: { ratio: 1, shadowMap: 0 } };
const LEVEL_KEY = 'nknu-quality-level-2';   // -2（2026-12-22）：舊版會記住「降了也沒變快」的低解析度，換鍵名讓它失效
const STEPS = [2, 1.75, 1.5, 1.25, 1, 0.85, 0.75];
const WINDOW = 90;          // 每 90 幀評估一次
const WINDOW_MS = 3000;     // 很慢的機器湊不到 90 幀：滿 3 秒且至少 5 幀也評估
const GAP_MS = 1000;        // 單獨一次超過 1 秒的間隔視為暫停（開地圖、對話框）；連續兩次才算真的慢
const WARMUP_MS = 4000;     // 載入、編譯 shader 後的前幾秒不算
const SETTLE_MS = 2500;     // 調整後先等畫面穩定
const SLOW_MS = 1000 / 42;  // 第 75 百分位幀時間超過約 24 ms（低於 42 fps）就降
const GAIN = 0.9;           // 降級後幀時間要低於原本的 90% 才算有幫助
const TRIAL_PIXELS = 0.45;  // 像素降到 45% 以下仍沒幫助：瓶頸不是解析度（垂直同步會把小幅進步藏起來，所以不能只看一級）
const HOLD_MS = 60000;      // 確認降級沒用後，60 秒內不再試；每次沒用就再等 4 倍久，畫面才不會一直忽糊忽清
const FAST_MS = 1000 / 57;  // 連續 3 個視窗都快於約 17.5 ms 才試著升回

// 平板（iPad 等）的 GPU 接近筆電，解析度與陰影比照桌機；手機螢幕小又怕熱，維持 1.5 倍。
export function isTablet() {
  return navigator.maxTouchPoints > 1 && matchMedia('(any-pointer:coarse)').matches && Math.min(screen.width, screen.height) >= 700;
}
/** 解析度上限與起始值：平板從 1.5 倍開始，跑得動再自動升到螢幕原生（最多 2 倍）。 */
export function pixelRatioRange(desktopMax = 2) {
  const dpr = devicePixelRatio || 1;
  if (isTablet()) return { maxRatio: Math.min(dpr, 2), startRatio: Math.min(dpr, 1.5) };
  return { maxRatio: Math.min(dpr, matchMedia('(pointer:coarse)').matches ? 1.5 : desktopMax) };
}

function readMode() {
  const asked = new URLSearchParams(location.search).get('quality');
  if (QUALITY_MODES.includes(asked)) {
    try { localStorage.setItem(MODE_KEY, asked); } catch {}
    return asked;
  }
  let saved = null;
  try { saved = localStorage.getItem(MODE_KEY); } catch {}
  if (QUALITY_MODES.includes(saved)) return saved;
  return navigator.webdriver ? 'test' : 'auto';   // test：固定在這類裝置的自動上限
}

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {{maxRatio:number, startRatio?:number, minRatio?:number, shadowLight?:THREE.Light|null}} options
 * @returns {{tick:(now:number)=>void, state:()=>object, setMode:(mode:string)=>void}} 每幀 render「之前」呼叫 tick(now)：改解析度會清空畫布，之後才呼叫會閃一幀黑畫面
 */
export function mountAdaptiveQuality(renderer, { maxRatio, startRatio = maxRatio, minRatio = 0.75, shadowLight = null } = {}) {
  let mode = readMode();
  const top = Math.max(minRatio, maxRatio);
  const levels = [top, ...STEPS.filter(r => r < top - 0.01 && r >= minRatio)];
  let index = 0, ceiling = 0, shadows = !!shadowLight?.castShadow;
  const setShadows = on => { shadowLight.castShadow = on; shadows = on; };
  const set = i => {
    index = Math.max(0, Math.min(levels.length - 1, i));
    renderer.setPixelRatio(levels[index]);
  };

  const deviceShadowMap = shadowLight?.shadow?.mapSize.x;
  function setShadowMap(size) {
    const shadow = shadowLight?.shadow;
    if (!shadow || !size || shadow.mapSize.x === size) return;
    shadow.mapSize.setScalar(size); shadow.map?.dispose(); shadow.map = null;   // three 下一幀以新尺寸重建
  }
  function applyFixed() {
    const f = FIXED[mode];
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, f.ratio));
    setShadowMap(f.shadowMap);
    if (shadowLight) setShadows(f.shadowMap > 0);
  }
  function applyAuto() {
    // 從上次這台機器穩定的等級開始，避免每次重新整理都先卡幾秒。
    let saved = -1;
    try { saved = levels.indexOf(Number(localStorage.getItem(LEVEL_KEY))); } catch {}
    set(saved >= 0 ? saved : Math.max(0, levels.findIndex(r => r <= startRatio + 0.01)));
  }

  const samples = [];
  let last = 0, start = 0, windowStart = 0, gapBefore = false, settleUntil = 0, fastWindows = 0, raisedAt = -Infinity;
  let trial = null, holdUntil = -Infinity, hold = HOLD_MS; // trial：這一輪降級從哪一級、多慢開始，用來判斷降級到底有沒有用

  if (mode === 'auto') applyAuto(); else if (FIXED[mode]) applyFixed(); else set(0);

  /** 玩家在設定選單改畫質：立刻套用並記住。 */
  function setMode(next) {
    if (!QUALITY_MODES.includes(next)) return;
    mode = next;
    try { localStorage.setItem(MODE_KEY, mode); } catch {}
    if (mode !== 'auto') { applyFixed(); return; }
    setShadowMap(deviceShadowMap);
    if (shadowLight) setShadows(true);
    samples.length = 0; fastWindows = 0; ceiling = 0; start = 0; trial = null; holdUntil = -Infinity; hold = HOLD_MS;
    applyAuto();
  }

  function remember() {
    try { localStorage.setItem(LEVEL_KEY, String(levels[index])); } catch {}
  }

  // 降級沒有讓畫面變快（瓶頸是繪製數量，或系統把畫面鎖在 30 fps，例如低耗電模式）：
  // 還原解析度，改試關陰影；連關陰影也沒用就全部還原，過一陣子再試。
  function lower(now, p75) {
    if (now < holdUntil) return;
    if (trial && p75 < trial.time * GAIN) trial = null;
    if (!trial) trial = { index, time: p75, shadowsOnly: false };
    const pixels = (levels[index] / levels[trial.index]) ** 2, bottom = index === levels.length - 1;
    if (trial.shadowsOnly) {
      setShadows(true); trial = null; holdUntil = now + hold; hold *= 4; remember(); return;
    }
    if (index > trial.index && (pixels <= TRIAL_PIXELS || bottom)) {
      set(trial.index); remember();
      if (shadows && shadowLight) { trial.shadowsOnly = true; setShadows(false); }
      else { trial = null; holdUntil = now + hold; hold *= 4; }
      return;
    }
    if (now - raisedAt < 10000) ceiling = Math.max(ceiling, index + 1); // 剛升上去就變慢：之後不再升到這一級
    if (index < levels.length - 1) set(index + 1);
    else if (shadows && shadowLight) { setShadows(false); trial.shadowsOnly = true; }
    else { trial = null; return; }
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
    if (p75 > SLOW_MS) { fastWindows = 0; lower(now, p75); settleUntil = now + SETTLE_MS; }
    else { trial = null; if (p75 < FAST_MS && ++fastWindows >= 3) { fastWindows = 0; raise(now); settleUntil = now + SETTLE_MS; } }
  }

  return {
    tick, setMode,
    state: () => ({ mode, ratio: renderer.getPixelRatio(), shadows: shadowLight ? shadows : null })
  };
}
