// Real-time finish for the ZX materials exported from Blender: something for metal, gloss and paint to
// reflect (the campus scene has no environment map), and a carbon weave drawn in the shader, because the
// procedural Blender textures are not part of the glb. Only ZX's own materials are touched.

// envMapIntensity by daylight = 1. Matte leather, alcantara and carpet get none, so they are not lit twice.
const REFLECT = {
  ZX_paint: 0.35, ZX_paint_deep: 0.35, ZX_gloss_black: 0.8, ZX_carbon: 0.7, ZX_lamp_housing: 0.8, ZX_glass: 0.8,
  ZX_rim_forged: 1.9, ZX_rim_lip: 1.1, ZX_disc: 1.2, ZX_exhaust: 1.0, ZX_metal_trim: 1.0,
  ZX_knob_gunmetal: 0.65, ZX_wheel_gunmetal: 0.9, ZX_caliper: 0.4,
  ZX_pedal_alu: 0.8, ZX_leather_dark: 0.12, ZX_mirror: 1.0,
};
let env = null;
function environment(THREE) {
  if (env) return env;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 128);
  for (const [t, k] of [[0, '#dfe5ea'], [0.3, '#b4bec7'], [0.47, '#8d979e'], [0.51, '#4c5150'], [1, '#2b2e2f']]) sky.addColorStop(t, k);
  g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(255,253,247,.95)'; g.fillRect(14, 22, 96, 9); g.fillRect(146, 24, 92, 8);
  env = new THREE.CanvasTexture(c);
  env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
  return env;
}

export function carbonWeave(m) {
  m.color.set(0x1b1d20); m.roughness = 0.36; m.metalness = 0.15;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZxP = position; vZxN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { // 2x2 twill, 5 mm tows, on the dominant plane; fades out before it can shimmer
        vec3 a = abs(vZxN);
        vec2 p = (a.y >= a.x && a.y >= a.z ? vZxP.xz : a.x >= a.z ? vZxP.zy : vZxP.xy) / .005;
        float px = max(length(dFdx(p)), length(dFdy(p)));
        vec2 c = floor(p), f = fract(p);
        float warp = step(2., mod(c.x + c.y, 4.));
        float round_ = warp > .5 ? 1. - abs(f.x * 2. - 1.) : 1. - abs(f.y * 2. - 1.);
        float w = mix(.55, 1.5, warp) * (.72 + .5 * round_);
        diffuseColor.rgb *= mix(w, 1., smoothstep(.25, .7, px));
      }`);
  };
  m.customProgramCacheKey = () => 'zx-carbon';
}

// Hexagon mesh for the intakes and the tail, drawn in the shader: no triangles, and it fades to a flat tone far away.
function hexMesh(m) {
  m.color.set(0xffffff); m.roughness = 0.5; m.metalness = 0.2;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZxP = position; vZxN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 a = abs(vZxN);
        vec2 p = (a.y >= a.x && a.y >= a.z ? vZxP.xz : a.x >= a.z ? vZxP.zy : vZxP.xy) / .021;   // 21 mm cells
        const vec2 r = vec2(1., 1.7320508);
        vec2 u = mod(p, r) - r * .5, v = mod(p - r * .5, r) - r * .5;
        vec2 q = abs(dot(u, u) < dot(v, v) ? u : v);
        float d = max(dot(q, r * .5), q.x), px = max(length(dFdx(p)), length(dFdy(p)));
        float bar = smoothstep(.40 - px, .40 + px, d);
        diffuseColor.rgb = mix(vec3(.004), vec3(.11, .115, .125), mix(bar, .30, smoothstep(.35, .9, px))); }`);
  };
  m.customProgramCacheKey = () => 'zx-hex';
}

// Leather grain: one small tileable normal map, laid on by object position (the parts have no uv).
let grain = null;
function grainMap(THREE) {
  if (grain) return grain;
  const n = 256, cells = 26, pts = [], h = new Float32Array(n * n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + 0.7 * rnd()) * n / cells, (j + 0.15 + 0.7 * rnd()) * n / cells]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {   // rounded pebbles between creases: F2 - F1
    const ci = Math.floor(x * cells / n), cj = Math.floor(y * cells / n); let a = 1e9, b = 1e9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const q = pts[((cj + dj + cells) % cells) * cells + (ci + di + cells) % cells];
      let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy);
      const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    h[y * n + x] = Math.min(1, (b - a) / 4.5);
  }
  const data = new Uint8Array(n * n * 4), at = (x, y) => h[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (y * n + x) * 4;
    data[k] = 127.5 + 63 * (at(x - 1, y) - at(x + 1, y)); data[k + 1] = 127.5 + 63 * (at(x, y - 1) - at(x, y + 1)); data[k + 2] = 255 * at(x, y); data[k + 3] = 255;
  }
  grain = new THREE.DataTexture(data, n, n);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  return grain;
}
function leatherGrain(THREE, m) {
  m.onBeforeCompile = s => {
    s.uniforms.zxGrain = { value: grainMap(THREE) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvZxP = position; vZxN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZxP; varying vec3 vZxN; uniform sampler2D zxGrain; uniform mat3 normalMatrix;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 a = abs(vZxN); int k = a.y >= a.x && a.y >= a.z ? 1 : a.x >= a.z ? 0 : 2;
        vec2 p = (k == 1 ? vZxP.xz : k == 0 ? vZxP.zy : vZxP.xy) / .062;   // 62 mm tile, pebbles about 2.4 mm
        vec3 t = texture2D(zxGrain, p).xyz; vec2 d = (t.xy - .5) * 1.1;
        vec3 o = k == 1 ? vec3(d.x, 0., d.y) : k == 0 ? vec3(0., d.y, d.x) : vec3(d.x, d.y, 0.);
        normal = normalize(normal + normalMatrix * o);
        diffuseColor.rgb *= mix(.86, 1.03, t.z); }`);
  };
  m.customProgramCacheKey = () => 'zx-leather';
}

/** Prepare the materials of one ZX; returns setDaylight(0..1) so reflections fade at night. */
export function finishZxMaterials(THREE, model) {
  const mats = new Map();
  model.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (m) mats.set(m.uuid, m); });
  const lit = [];
  for (const m of mats.values()) {
    if (m.name === 'ZX_carbon') carbonWeave(m);
    if (m.name === 'ZX_grille') hexMesh(m);
    if (/^ZX_(leather|leather_dark|pad_leather)$/.test(m.name)) leatherGrain(THREE, m);
    for (const t of [m.map, m.emissiveMap]) if (t) t.anisotropy = 8;   // key labels are seen at a flat angle
    if (m.name === 'ZX_rim_forged') m.color.set(0x55585d);
    if (m.name === 'ZX_lamp_housing') m.roughness = 0.5;   // flat facets mirrored the sun as a white patch under the running light
    if (m.name === 'ZX_knob_gunmetal') m.roughness = 0.5;   // no blown-out highlight on the lever gate
    if (REFLECT[m.name]) { m.envMap = environment(THREE); lit.push(m); m.needsUpdate = true; }
  }
  let last = -1;
  const setDaylight = day => {
    if (Math.abs(day - last) < 0.01) return;
    last = day;
    for (const m of mats.values()) if (m.name === 'ZX_headliner') m.emissiveIntensity = 0.45 * (0.12 + 0.88 * day);   // stands in for light bouncing up
    for (const m of lit) m.envMapIntensity = REFLECT[m.name] * (0.12 + 0.88 * day);
  };
  setDaylight(1);
  return setDaylight;
}
