// Shared driving control settings (campus & off-campus) and rotatable steering wheel UI.
// Settings persist in localStorage so Yanchao, Heping and drive.html stay in sync.

const STORAGE_KEY = 'nknu-drive-controls-v1';
const MAX_DEG = 450; // ±1.25 turns (900° lock-to-lock, matching real passenger/sports cars)
const MAX_RAD = (MAX_DEG * Math.PI) / 180;

export function angleToSteer(rad) {
  const n = Math.max(-1, Math.min(1, rad / MAX_RAD));
  const a = Math.abs(n);
  // Gentle precision near centre (0°–120°), smooth ramp to full lock at ±450°.
  return Math.sign(n) * (0.45 * a + 0.55 * Math.pow(a, 1.7));
}

export function loadDriveSettings() {
  const defaults = { campus: 'keys', highway: 'keys' };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (raw.campus === 'keys' || raw.campus === 'wheel') defaults.campus = raw.campus;
      if (raw.highway === 'keys' || raw.highway === 'wheel') defaults.highway = raw.highway;
    }
  } catch {}
  return defaults;
}

export function saveDriveSettings(patch) {
  const next = { ...loadDriveSettings(), ...patch };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('nknu-drive-settings', { detail: next }));
  }
  return next;
}

const SETTINGS_STYLE = `
#driveSettingsMenu{position:relative}
#driveSettingsMenu.ds-inline{margin-top:10px;padding-top:10px;border-top:1px solid #d9d2c555}
#driveSettingsMenu.ds-inline .ds-body{padding-top:0;min-width:0}
.hud-tools #driveSettingsMenu{min-width:0}
.hud-tools #driveSettingsMenu[open]{grid-column:1/-1}
.hud-tools #driveSettingsMenu summary{font-size:13px;cursor:pointer}
#hud:has(.hud-tools #driveSettingsMenu[open]){z-index:8;max-height:calc(100dvh - 20px);overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;pointer-events:auto}
#driveSettingsMenu .ds-body{display:grid;gap:8px;padding-top:6px;min-width:190px}
#driveSettingsMenu label{display:grid;gap:3px;font-size:12px;color:#f4f1ea}
#driveSettingsMenu select{font:inherit;font-size:12px;padding:5px 7px;border-radius:7px;border:1px solid #d9d2c566;background:#444e4a;color:#f4f1ea}
#driveSettingsMenu .ds-note{margin:0;font-size:11px;line-height:1.4;opacity:.85;color:#e8e2d8}
`;

const WHEEL_STYLE = `
#driveControls{position:fixed;inset:0;pointer-events:none;z-index:6}
#driveControls[hidden]{display:none!important}
#driveWheelBox{position:fixed;left:max(18px,env(safe-area-inset-left));bottom:max(20px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;user-select:none;-webkit-user-select:none}
#driveWheel{position:relative;width:146px;height:146px;border-radius:50%;pointer-events:auto;touch-action:none;cursor:grab;display:grid;place-items:center;background:radial-gradient(circle,rgba(78,89,84,.72),rgba(48,56,52,.86));box-shadow:0 6px 20px rgba(0,0,0,.35),inset 0 0 0 1.5px rgba(217,210,197,.35);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#driveWheel.grabbing{cursor:grabbing;box-shadow:0 6px 24px rgba(232,207,194,.32),inset 0 0 0 2px #e8cfc2}
#driveWheelSvg{width:134px;height:134px;will-change:transform;pointer-events:none;filter:drop-shadow(0 2px 5px rgba(0,0,0,.4))}
#driveWheelHint{font-size:11px;color:#f4f1ea;text-shadow:0 1px 3px rgba(0,0,0,.7);letter-spacing:.03em;pointer-events:none}
#drivePedals{position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));display:flex;gap:10px;align-items:end;pointer-events:none}
#drivePedals[hidden]{display:none!important}
#drivePedals button{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;border-radius:14px;border:1.5px solid rgba(217,210,197,.42);color:#f4f1ea;font:inherit;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;box-shadow:0 4px 14px rgba(0,0,0,.32);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);transition:transform .08s,background .12s,border-color .12s}
#drivePedals button small{font-size:10px;font-weight:500;opacity:.85}
#driveBrake{width:66px;height:78px;background:rgba(154,88,78,.88);font-size:14px}
#driveGas{width:72px;height:102px;background:rgba(86,122,104,.9);font-size:15px}
#drivePedals button.held{transform:scale(.93);border-color:#e8cfc2}
#driveBrake.held{background:rgba(182,102,90,.96)}
#driveGas.held{background:rgba(104,148,124,.96)}
@media(pointer:fine){#drivePedals{display:none}}
body.phone-hud #driveWheelBox{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 54px)}
body.phone-hud #drivePedals{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 54px)}
@media(max-height:500px){
  #driveWheel{width:118px;height:118px}
  #driveWheelSvg{width:108px;height:108px}
  #driveWheelHint{display:none}
  #driveBrake{width:56px;height:66px;font-size:13px}
  #driveGas{width:62px;height:86px;font-size:14px}
  body.phone-hud #driveWheelBox,body.phone-hud #drivePedals{bottom:max(12px,env(safe-area-inset-bottom))}
}
body.driving-wheel-on #joystick,body.driving-wheel-on #stickArea{visibility:hidden;pointer-events:none}
body.driving-wheel-on .pad-left{visibility:hidden;pointer-events:none}
`;

const WHEEL_SVG = `
<svg id="driveWheelSvg" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <linearGradient id="dwRim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#48524d"/>
      <stop offset="50%" stop-color="#2e3532"/>
      <stop offset="100%" stop-color="#3e4742"/>
    </linearGradient>
    <linearGradient id="dwSpoke" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#d8d2c6"/>
      <stop offset="100%" stop-color="#8c9690"/>
    </linearGradient>
  </defs>
  <circle cx="60" cy="60" r="49" fill="none" stroke="url(#dwRim)" stroke-width="11"/>
  <circle cx="60" cy="60" r="54.2" fill="none" stroke="rgba(232,207,194,0.28)" stroke-width="1"/>
  <rect x="56.5" y="5.5" width="7" height="11" rx="2" fill="#e8cfc2"/>
  <path d="M16 58 L46 56 L46 65 L16 63 Z" fill="url(#dwSpoke)"/>
  <path d="M104 58 L74 56 L74 65 L104 63 Z" fill="url(#dwSpoke)"/>
  <path d="M54 74 L66 74 L64 106 L56 106 Z" fill="url(#dwSpoke)"/>
  <circle cx="60" cy="60" r="16" fill="#2f3633" stroke="#c9b2a6" stroke-width="2.2"/>
  <circle cx="60" cy="60" r="7.5" fill="none" stroke="rgba(232,207,194,0.8)" stroke-width="1.6"/>
</svg>`;

function wrapAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// quality: the page's mountAdaptiveQuality() handle; adds the 畫質 choice (saved for all three pages).
// inline: when true, mounts as a section inside an existing settings <details> (e.g. #envMenu).
export function mountDriveSettings(container, { onChange, quality, inline = false } = {}) {
  if (!document.getElementById('driveSettingsStyle')) {
    const style = document.createElement('style');
    style.id = 'driveSettingsStyle';
    style.textContent = SETTINGS_STYLE;
    document.head.append(style);
  }
  const wrapper = document.createElement(inline ? 'div' : 'details');
  wrapper.id = 'driveSettingsMenu';
  if (inline) wrapper.className = 'ds-inline';
  wrapper.innerHTML =
    (inline ? '' : `<summary>⚙ 設定</summary>`) +
    `<div class="ds-body">` +
      (quality ? `<label>畫質` +
        `<select id="settingQuality">` +
          `<option value="auto">自動（建議）</option>` +
          `<option value="high">高：最清晰</option>` +
          `<option value="medium">中</option>` +
          `<option value="low">低：省電、最順</option>` +
        `</select>` +
      `</label>` +
      `<p class="ds-note" id="qualityNow"></p>` : '') +
      `<label>校內開車操作` +
        `<select id="settingCampusDrive">` +
          `<option value="keys">按鍵／搖桿（預設）</option>` +
          `<option value="wheel">旋轉方向盤（±1.25 圈）</option>` +
        `</select>` +
      `</label>` +
      `<label>校外路程操作` +
        `<select id="settingHighwayDrive">` +
          `<option value="keys">按鍵／左右鈕（預設）</option>` +
          `<option value="wheel">旋轉方向盤（±1.25 圈）</option>` +
        `</select>` +
      `</label>` +
      `<p class="ds-note">設定於燕巢、和平與校際路程間自動同步。</p>` +
    `</div>`;
  container.append(wrapper);
  const detailsEl = inline ? container.closest?.('details') : wrapper;
  // 手機橫向很矮：展開後捲到設定內容。
  if (detailsEl && !inline) {
    detailsEl.addEventListener('toggle', () => { if (detailsEl.open) detailsEl.scrollIntoView({ block: 'nearest' }); });
  }

  if (quality) {
    const sel = wrapper.querySelector('#settingQuality'), now = wrapper.querySelector('#qualityNow');
    const refresh = () => {
      const { mode, ratio, shadows } = quality.state();
      sel.value = mode === 'test' ? 'auto' : mode;
      const text = `目前解析度 ${+ratio.toFixed(2)} 倍` + (shadows === null ? '' : `，陰影${shadows ? '開' : '關'}`);
      if (now.textContent !== text) now.textContent = text;
    };
    sel.addEventListener('change', () => { quality.setMode(sel.value); refresh(); });
    refresh();
    // 自動模式會隨時調整，選單打開時每秒更新一次。
    let timer = 0;
    if (detailsEl) {
      detailsEl.addEventListener('toggle', () => { clearInterval(timer); if (detailsEl.open) { refresh(); timer = setInterval(refresh, 1000); } });
    }
  }

  const selCampus = wrapper.querySelector('#settingCampusDrive');
  const selHighway = wrapper.querySelector('#settingHighwayDrive');

  function syncUI(st) {
    if (selCampus) selCampus.value = st.campus;
    if (selHighway) selHighway.value = st.highway;
  }
  syncUI(loadDriveSettings());

  const handle = () => {
    const next = saveDriveSettings({
      campus: selCampus ? selCampus.value : 'keys',
      highway: selHighway ? selHighway.value : 'keys',
    });
    onChange?.(next);
  };
  selCampus?.addEventListener('change', handle);
  selHighway?.addEventListener('change', handle);

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('nknu-drive-settings', e => {
      if (e.detail) syncUI(e.detail);
    });
  }

  return { element: wrapper, getSettings: loadDriveSettings };
}

export function mountSteeringWheel({ showPedals = true } = {}) {
  if (!document.getElementById('driveWheelStyle')) {
    const style = document.createElement('style');
    style.id = 'driveWheelStyle';
    style.textContent = WHEEL_STYLE;
    document.head.append(style);
  }

  const root = document.createElement('div');
  root.id = 'driveControls';
  root.hidden = true;
  root.innerHTML =
    `<div id="driveWheelBox">` +
      `<div id="driveWheel" role="slider" aria-label="旋轉方向盤" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">${WHEEL_SVG}</div>` +
      `<span id="driveWheelHint">旋轉方向盤（±1.25 圈）</span>` +
    `</div>` +
    `<div id="drivePedals"${showPedals ? '' : ' hidden'}>` +
      `<button type="button" id="driveBrake" aria-label="煞車或倒車">煞車<small>倒車</small></button>` +
      `<button type="button" id="driveGas" aria-label="油門加速">油門<small>加速</small></button>` +
    `</div>`;
  document.body.append(root);

  const wheel = root.querySelector('#driveWheel');
  const svg = root.querySelector('#driveWheelSvg');
  const hint = root.querySelector('#driveWheelHint');
  const gasBtn = root.querySelector('#driveGas');
  const brakeBtn = root.querySelector('#driveBrake');

  let visible = false;
  let angle = 0; // radians in [-MAX_RAD, +MAX_RAD], + = right, - = left
  let pointerId = null;
  let lastPointerAngle = 0;
  let lastClientX = 0;
  let gasHeld = false;
  let brakeHeld = false;
  const gasPointers = new Set();
  const brakePointers = new Set();

  function renderWheel() {
    const deg = (angle * 180) / Math.PI;
    svg.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    wheel.setAttribute('aria-valuenow', String(Math.round(angleToSteer(angle) * 100)));
    if (hint) {
      const absDeg = Math.abs(deg);
      hint.textContent = absDeg < 3
        ? '旋轉方向盤（±1.25 圈）'
        : absDeg >= MAX_DEG - 4
          ? `已打滿 ${deg > 0 ? '右' : '左'} ${MAX_DEG}°`
          : `${deg > 0 ? '右轉' : '左轉'} ${Math.round(absDeg)}°`;
    }
  }

  function pointerGeom(event) {
    const r = wheel.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;
    const dx = event.clientX - cx;
    const dy = event.clientY - cy;
    return { dist: Math.hypot(dx, dy), theta: Math.atan2(dy, dx), radius: r.width * 0.5 };
  }

  wheel.addEventListener('pointerdown', event => {
    if (!visible || pointerId !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    pointerId = event.pointerId;
    try { wheel.setPointerCapture(event.pointerId); } catch {}
    const g = pointerGeom(event);
    lastPointerAngle = g.theta;
    lastClientX = event.clientX;
    wheel.classList.add('grabbing');
  });

  wheel.addEventListener('pointermove', event => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const g = pointerGeom(event);
    if (g.dist >= 16) {
      const dTheta = wrapAngleDelta(g.theta - lastPointerAngle);
      angle = Math.max(-MAX_RAD, Math.min(MAX_RAD, angle + dTheta));
      lastPointerAngle = g.theta;
    } else {
      const dx = event.clientX - lastClientX;
      angle = Math.max(-MAX_RAD, Math.min(MAX_RAD, angle + (dx / Math.max(40, g.radius)) * 1.4));
    }
    lastClientX = event.clientX;
    renderWheel();
  });

  const releaseWheel = event => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    wheel.classList.remove('grabbing');
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    wheel.addEventListener(type, releaseWheel);
  }

  function bindPedal(btn, set, onChange) {
    if (!btn) return;
    btn.addEventListener('pointerdown', event => {
      if (!visible || !showPedals) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      set.add(event.pointerId);
      try { btn.setPointerCapture(event.pointerId); } catch {}
      btn.classList.add('held');
      onChange(true);
    });
    const up = event => {
      if (!set.delete(event.pointerId)) return;
      if (set.size === 0) {
        btn.classList.remove('held');
        onChange(false);
      }
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      btn.addEventListener(type, up);
    }
  }

  bindPedal(gasBtn, gasPointers, v => { gasHeld = v; });
  bindPedal(brakeBtn, brakePointers, v => { brakeHeld = v; });

  function reset() {
    pointerId = null;
    angle = 0;
    gasHeld = false;
    brakeHeld = false;
    gasPointers.clear();
    brakePointers.clear();
    wheel.classList.remove('grabbing');
    gasBtn?.classList.remove('held');
    brakeBtn?.classList.remove('held');
    renderWheel();
  }

  function setVisible(on) {
    const next = !!on;
    if (next === visible) return;
    visible = next;
    root.hidden = !visible;
    document.body.classList.toggle('driving-wheel-on', visible);
    if (!visible) reset();
  }

  function step(dt, keySteer = 0) {
    if (pointerId === null) {
      if (Math.abs(keySteer) > 0.01) {
        const target = Math.max(-1, Math.min(1, keySteer)) * MAX_RAD;
        const rate = 8.8;
        const diff = target - angle;
        const maxStep = rate * dt;
        angle += Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
      } else if (Math.abs(angle) > 0.001) {
        const returnRate = 11.5 * dt;
        angle = Math.abs(angle) <= returnRate ? 0 : angle - Math.sign(angle) * returnRate;
      }
      renderWheel();
    }
    const steer = angleToSteer(angle);
    const throttle = showPedals ? (gasHeld ? 1 : 0) - (brakeHeld ? 1 : 0) : 0;
    return { steer, throttle, angleRad: angle, dragging: pointerId !== null };
  }

  return {
    element: root,
    setVisible,
    step,
    reset,
    isVisible: () => visible,
    isDragging: () => pointerId !== null,
    getSteer: () => angleToSteer(angle),
    getAngleDeg: () => (angle * 180) / Math.PI,
  };
}
