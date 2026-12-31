// Campus weather atmosphere system (clear / rain / mist) shared by Yanchao & Heping.
// Layers cleanly after dayNight.update() with a single-draw-call 3D rain streak system.

export const WEATHER_MODES = [
  { id: 'clear', label: '☀️ 晴朗' },
  { id: 'rain', label: '🌦 陣雨' },
  { id: 'mist', label: '🌫 薄霧' },
];

export function createWeather(THREE, { scene, hemi, sun, fogNear = 280, fogFar = 920 } = {}) {
  const state = { mode: 'clear' };
  const COUNT = 650;
  const SPAN = 46;
  const HEIGHT = 26;
  const drops = new Float32Array(COUNT * 3);
  const positions = new Float32Array(COUNT * 6);

  // Deterministic pseudo-random seed for repeatable initial distribution
  let seed = 20261231;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < COUNT; i++) {
    drops[i * 3] = (rand() - 0.5) * SPAN;
    drops[i * 3 + 1] = rand() * HEIGHT;
    drops[i * 3 + 2] = (rand() - 0.5) * SPAN;
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xd8e8f5,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    fog: false,
  });
  const rainLines = new THREE.LineSegments(geom, mat);
  rainLines.name = 'campus-weather-rain';
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  rainLines.renderOrder = 4;
  scene.add(rainLines);

  const rainDay = new THREE.Color('#697c88');
  const rainNight = new THREE.Color('#1d2730');
  const mistDay = new THREE.Color('#cfd7d3');
  const mistNight = new THREE.Color('#2b3537');
  const tmpColor = new THREE.Color();

  const listeners = new Set();
  function setMode(mode) {
    const next = WEATHER_MODES.some(m => m.id === mode) ? mode : 'clear';
    if (state.mode === next) return state.mode;
    state.mode = next;
    if (next !== 'rain') rainLines.visible = false;
    for (const fn of listeners) fn(next);
    return next;
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function update(dt, center, { indoor = false, daylight = 1, keepFog = false } = {}) {
    const mode = state.mode;
    if (mode === 'clear') {
      rainLines.visible = false;
      if (!keepFog && scene.fog) {
        scene.fog.near = fogNear;
        scene.fog.far = fogFar;
      }
      return;
    }

    if (mode === 'rain') {
      tmpColor.copy(rainNight).lerp(rainDay, daylight);
      if (scene.background?.lerp) scene.background.lerp(tmpColor, 0.58);
      if (scene.fog) {
        scene.fog.color.copy(scene.background);
        if (!keepFog) {
          scene.fog.near = Math.min(fogNear, 85);
          scene.fog.far = Math.min(fogFar, 420);
        }
      }
      if (sun) sun.intensity *= 0.42;
      if (hemi) hemi.intensity *= 0.88;

      rainLines.visible = !indoor;
      if (!indoor && center) {
        const cx = center.x, cy = center.y, cz = center.z;
        const fall = 25 * dt;
        const drift = -2.2 * dt;
        const half = SPAN / 2;
        const streakY = 0.72, streakX = 0.08;
        const arr = geom.attributes.position.array;
        for (let i = 0; i < COUNT; i++) {
          let ox = drops[i * 3] + drift;
          let oy = drops[i * 3 + 1] - fall;
          let oz = drops[i * 3 + 2];
          if (oy < -2) oy += HEIGHT;
          if (ox < -half) ox += SPAN;
          else if (ox > half) ox -= SPAN;
          drops[i * 3] = ox;
          drops[i * 3 + 1] = oy;
          drops[i * 3 + 2] = oz;
          const x = cx + ox, y = cy + oy, z = cz + oz;
          const idx = i * 6;
          arr[idx] = x;
          arr[idx + 1] = y;
          arr[idx + 2] = z;
          arr[idx + 3] = x + streakX;
          arr[idx + 4] = y + streakY;
          arr[idx + 5] = z;
        }
        geom.attributes.position.needsUpdate = true;
        mat.opacity = 0.28 + 0.22 * daylight;
      }
      return;
    }

    if (mode === 'mist') {
      rainLines.visible = false;
      tmpColor.copy(mistNight).lerp(mistDay, daylight);
      if (scene.background?.lerp) scene.background.lerp(tmpColor, 0.72);
      if (scene.fog) {
        scene.fog.color.copy(scene.background);
        if (!keepFog) {
          scene.fog.near = 18;
          scene.fog.far = 230;
        }
      }
      if (sun) sun.intensity *= 0.65;
      if (hemi) hemi.intensity *= 1.05;
    }
  }

  return { state, setMode, onChange, update, rainLines };
}
