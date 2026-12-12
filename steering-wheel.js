// Shared rotatable steering wheel & pedal controls for on-campus driving (Yanchao & Heping).
// Replaces directional steering with a rotatable wheel (touch or mouse drag) plus progressive
// keyboard sync (A/D or Left/Right) and auto-centering on release.

const MAX_DEG = 450; // ±1.25 turns (900° lock-to-lock, matching real passenger/sports cars)
const MAX_RAD = (MAX_DEG * Math.PI) / 180;

function angleToSteer(rad) {
  const n = Math.max(-1, Math.min(1, rad / MAX_RAD));
  const a = Math.abs(n);
  // Gentle precision near centre, smooth ramp to full lock at ±450°.
  return Math.sign(n) * (0.45 * a + 0.55 * Math.pow(a, 1.7));
}

const STYLE = `
#driveControls{position:fixed;inset:0;pointer-events:none;z-index:6}
#driveControls[hidden]{display:none!important}
#driveWheelBox{position:fixed;left:max(18px,env(safe-area-inset-left));bottom:max(20px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;user-select:none;-webkit-user-select:none}
#driveWheel{position:relative;width:146px;height:146px;border-radius:50%;pointer-events:auto;touch-action:none;cursor:grab;display:grid;place-items:center;background:radial-gradient(circle,rgba(20,24,30,.58),rgba(14,17,22,.78));box-shadow:0 6px 20px rgba(0,0,0,.38),inset 0 0 0 1.5px rgba(255,255,255,.16);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#driveWheel.grabbing{cursor:grabbing;box-shadow:0 6px 24px rgba(41,207,255,.32),inset 0 0 0 2px rgba(41,207,255,.65)}
#driveWheelSvg{width:134px;height:134px;will-change:transform;pointer-events:none;filter:drop-shadow(0 2px 5px rgba(0,0,0,.45))}
#driveWheelHint{font-size:11px;color:#edf2f7;text-shadow:0 1px 3px rgba(0,0,0,.7);letter-spacing:.03em;pointer-events:none}
#drivePedals{position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));display:flex;gap:10px;align-items:end;pointer-events:none}
#drivePedals button{pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;border-radius:14px;border:1.5px solid rgba(255,255,255,.22);color:#f4f7fa;font:inherit;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;box-shadow:0 4px 14px rgba(0,0,0,.35);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px);transition:transform .08s,background .12s,border-color .12s}
#drivePedals button small{font-size:10px;font-weight:500;opacity:.82}
#driveBrake{width:66px;height:78px;background:rgba(168,54,48,.82);font-size:14px}
#driveGas{width:72px;height:102px;background:rgba(44,126,92,.86);font-size:15px}
#drivePedals button.held{transform:scale(.93);border-color:#fff}
#driveBrake.held{background:rgba(210,64,56,.96)}
#driveGas.held{background:rgba(52,164,116,.96)}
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
`;

const WHEEL_SVG = `
<svg id="driveWheelSvg" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <linearGradient id="dwRim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#343a44"/>
      <stop offset="50%" stop-color="#191c22"/>
      <stop offset="100%" stop-color="#2c313a"/>
    </linearGradient>
    <linearGradient id="dwSpoke" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#c4ccd6"/>
      <stop offset="100%" stop-color="#6e7784"/>
    </linearGradient>
  </defs>
  <circle cx="60" cy="60" r="49" fill="none" stroke="url(#dwRim)" stroke-width="11"/>
  <circle cx="60" cy="60" r="54.2" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
  <rect x="56.5" y="5.5" width="7" height="11" rx="2" fill="#29cfff"/>
  <path d="M16 58 L46 56 L46 65 L16 63 Z" fill="url(#dwSpoke)"/>
  <path d="M104 58 L74 56 L74 65 L104 63 Z" fill="url(#dwSpoke)"/>
  <path d="M54 74 L66 74 L64 106 L56 106 Z" fill="url(#dwSpoke)"/>
  <circle cx="60" cy="60" r="16" fill="#181b21" stroke="#9aa4b2" stroke-width="2.2"/>
  <circle cx="60" cy="60" r="7.5" fill="none" stroke="rgba(41,207,255,0.75)" stroke-width="1.6"/>
</svg>`;

function wrapAngleDelta(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function mountSteeringWheel() {
  if (!document.getElementById('driveWheelStyle')) {
    const style = document.createElement('style');
    style.id = 'driveWheelStyle';
    style.textContent = STYLE;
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
    `<div id="drivePedals">` +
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
      // Near the hub center, fall back gently to horizontal drag so steering never stalls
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
    btn.addEventListener('pointerdown', event => {
      if (!visible) return;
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
    gasBtn.classList.remove('held');
    brakeBtn.classList.remove('held');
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

  // Called once per frame while driving.
  // keySteer: -1 (left), 0, +1 (right) from keyboard.
  // Returns { steer: [-1..1] (+ = right), throttle: [-1..1], angleRad }.
  function step(dt, keySteer = 0) {
    if (pointerId === null) {
      if (Math.abs(keySteer) > 0.01) {
        const target = Math.max(-1, Math.min(1, keySteer)) * MAX_RAD;
        const rate = 8.8; // ~0.89s from centre to full ±450° lock
        const diff = target - angle;
        const maxStep = rate * dt;
        angle += Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
      } else if (Math.abs(angle) > 0.001) {
        const returnRate = 11.5 * dt; // ~0.68s self-centring from full lock
        angle = Math.abs(angle) <= returnRate ? 0 : angle - Math.sign(angle) * returnRate;
      }
      renderWheel();
    }
    const steer = angleToSteer(angle);
    const throttle = (gasHeld ? 1 : 0) - (brakeHeld ? 1 : 0);
    return { steer, throttle, angleRad: angle };
  }

  return {
    element: root,
    setVisible,
    step,
    reset,
    getSteer: () => angleToSteer(angle),
    getAngleDeg: () => (angle * 180) / Math.PI,
  };
}
