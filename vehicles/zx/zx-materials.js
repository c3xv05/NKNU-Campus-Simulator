// Real-time finish for the ZX materials exported from Blender: something for metal, gloss and paint to
// reflect (the campus scene has no environment map), and a carbon weave drawn in the shader, because the
// procedural Blender textures are not part of the glb. Only ZX's own materials are touched.

// envMapIntensity by daylight = 1. Matte leather, alcantara and carpet get none, so they are not lit twice.
const REFLECT = {
  ZX_paint: 0.35, ZX_gloss_black: 0.8, ZX_carbon: 0.7, ZX_lamp_housing: 0.8, ZX_glass: 0.8,
  ZX_rim_forged: 1.9, ZX_rim_lip: 1.1, ZX_disc: 1.2, ZX_exhaust: 1.0, ZX_metal_trim: 1.0,
  ZX_knob_gunmetal: 0.65, ZX_wheel_gunmetal: 0.9, ZX_caliper: 0.4,
  ZX_pedal_alu: 0.8, ZX_mirror: 1.0,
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

/** Prepare the materials of one ZX; returns setDaylight(0..1) so reflections fade at night. */
export function finishZxMaterials(THREE, model) {
  const mats = new Map();
  model.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (m) mats.set(m.uuid, m); });
  const lit = [];
  for (const m of mats.values()) {
    if (m.name === 'ZX_carbon') carbonWeave(m);
    for (const t of [m.map, m.emissiveMap]) if (t) t.anisotropy = 8;   // key labels are seen at a flat angle
    if (m.name === 'ZX_rim_forged') m.color.set(0x55585d);
    if (m.name === 'ZX_knob_gunmetal') m.roughness = 0.5;   // no blown-out highlight on the lever gate
    if (REFLECT[m.name]) { m.envMap = environment(THREE); lit.push(m); m.needsUpdate = true; }
  }
  let last = -1;
  const setDaylight = day => {
    if (Math.abs(day - last) < 0.01) return;
    last = day;
    for (const m of lit) m.envMapIntensity = REFLECT[m.name] * (0.12 + 0.88 * day);
  };
  setDaylight(1);
  return setDaylight;
}
