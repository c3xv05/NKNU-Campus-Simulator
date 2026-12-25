// The RMP4's own cabin (vehicles/limited/blender/rmp4.py -> vehicles/limited/rmp4-cabin.glb) for the driver's view.
// drive-cockpit.js shows its simpler built-in dashboard until this file has loaded, and keeps it if it cannot load.
// The file carries colours and baked ambient occlusion; leather grain, quilting, perforation and carbon weave are
// drawn in the shader here, so there are no image textures to download.
import { carEnvironment } from './glb-car.js';
import { carbonWeave } from './zx/zx-materials.js';

const FILE = new URL('./limited/rmp4-cabin.glb', import.meta.url).href;
let gltf = null;
function load() {
  gltf ??= import('../vendor/three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().loadAsync(FILE));
  gltf.catch(() => { gltf = null; });
  return gltf;
}

// Surface patterns, in metres on the dominant plane of the part. Each returns a height (m); `tone` tints the colour.
const PATTERN = {
  grain: `float H(vec2 p){ p /= .0016; vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return .00016 * mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    float tone(vec2 p, float px){ return 1.; } const float SCALE = .0016;`,
  quilt: `vec2 cell(vec2 p){ return vec2(p.x/.050 + p.y/.066, p.x/.050 - p.y/.066); }
    float H(vec2 p){ vec2 f = fract(cell(p)); f = 4.*f*(1.-f); return .0050 * pow(f.x*f.y + .0004, .34); }
    float tone(vec2 p, float px){ vec2 c = cell(p), f = min(fract(c), 1.-fract(c)); float e = min(f.x, f.y);
      float along = f.x < f.y ? c.y : c.x, thread = step(.42, fract(along*7.)) * (1.-smoothstep(.012, .020, e));
      return mix(mix(.50, 1.06, smoothstep(.0, .16, e)), 2.3, thread * (1.-smoothstep(.0012, .0030, px))); } const float SCALE = .02;`,
  dots: `float H(vec2 p){ return 0.; }
    float tone(vec2 p, float px){ p /= .0042; p.x += .5*mod(floor(p.y),2.); float d = length(fract(p)-.5);
      return mix(mix(.25, 1.1, smoothstep(.20, .28, d)), .9, smoothstep(.0010, .0028, px)); } const float SCALE = .002;`,
  pile: `float H(vec2 p){ p /= .0011; vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return .00006 * mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
    float tone(vec2 p, float px){ return 1.; } const float SCALE = .0011;`,
};
function surface(m, kind) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRcP; varying vec3 vRcN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcP = position; vRcN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRcP; varying vec3 vRcN;
      float hash(vec2 p){ p = fract(p*vec2(.1031,.1130)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
      vec2 rcPlane(){ vec3 a = abs(vRcN); return a.y >= a.x && a.y >= a.z ? vRcP.xz : a.x >= a.z ? vRcP.zy : vRcP.xy; }
      ${PATTERN[kind]}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = rcPlane(); diffuseColor.rgb *= tone(q, max(length(dFdx(q)), length(dFdy(q)))); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 q = rcPlane(), dx = dFdx(q), dy = dFdy(q); float fade = 1. - smoothstep(.35, 1., max(length(dx), length(dy)) / SCALE);
        if (fade > 0. && length(dx) < .05) { float h = H(q); vec2 d = vec2(H(q+dx)-h, H(q+dy)-h) * fade;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det)*normal - sign(det)*(d.x*r1 + d.y*r2)); } }`)
      .replace('#include <lights_fragment_end>', SHELTER);
  };
  m.customProgramCacheKey = () => 'rc-' + kind;
}
// The sun is not shadowed inside the cabin, so sheltered corners take their share from the baked occlusion, and the
// tinted roof takes the glare off the piano black and metal.
const SHELTER = '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vColor.r * vColor.r; reflectedLight.directSpecular = min(reflectedLight.directSpecular * .35 * vColor.r, vec3(.28));';
function shelter(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = s => { before?.(s); if (!s.fragmentShader.includes('vColor.r * vColor.r')) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', SHELTER); };
  m.customProgramCacheKey = () => key + '-rc-shelter';
}

// name -> [roughness, metalness, reflection strength, pattern]
const FINISH = {
  leather_char: [.58, 0, .22, 'grain'], leather_burg: [.52, 0, .25, 'grain'], quilt_burg: [.50, 0, .25, 'quilt'], suede: [.96, 0, 0, 'pile'], carpet: [1, 0, 0, 'pile'],
  perforated: [.6, 0, .2, 'dots'], speaker_bright: [.42, .75, .7, 'dots'], piano_lens: [.16, .1, .75], champagne_bright: [.30, .92, 1.1], champagne_bright2: [.34, .92, 1.05],
  gunmetal_bright: [.38, .85, .9], knurl_bright: [.33, .92, 1.1], pedal_bright: [.36, .9, .9], paint: [.2, .42, 1.1], black_lens: [.12, .2, .8], start_red: [.2, .1, .8],
};
/** Resolves to { group, wheel, setNight } with the driver's eye at the origin, front = -Z. */
export async function createRmp4Cabin(THREE, eye, slots, paint) {
  const root = (await load()).scene.clone(true), env = carEnvironment(THREE), made = new Map(), lit = [];
  const finish = src => {
    if (slots[src.name]) return slots[src.name];
    let m = made.get(src.name); if (m) return m;
    if (src.name === 'glass') m = new THREE.MeshStandardMaterial({ color: 0x0d1416, roughness: .05, metalness: .1, envMap: env, envMapIntensity: .25, transparent: true, opacity: .10, depthWrite: false, side: THREE.DoubleSide });
    else {
      const [r, me, e, pattern] = FINISH[src.name] ?? [.7, 0, .15];
      m = new THREE.MeshStandardMaterial({ color: src.name === 'paint' ? paint : src.color, roughness: r, metalness: me, vertexColors: true, side: THREE.DoubleSide, emissive: src.emissive, emissiveIntensity: Math.min(1, src.emissiveIntensity || 0) });
      if (e) { m.envMap = env; m.envMapIntensity = e; }
      if (src.name === 'weave') { m.envMap = env; m.envMapIntensity = .7; carbonWeave(m); } else if (pattern) surface(m, pattern);
      shelter(m);
    }
    m.name = src.name; if (m.envMap) lit.push([m, m.envMapIntensity]); made.set(src.name, m); return m;
  };
  root.traverse(o => {
    if (!o.isMesh) return;
    const name = o.material.name, screen = name.startsWith('screen_');
    if (!screen && name !== 'glass' && !slots[name] && !o.geometry.attributes.color) {   // parts from outside the bake
      const n = o.geometry.attributes.position.count; o.geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(n * 3).fill(255), 3, true));
    }
    if (screen && !o.geometry.userData.upright) {   // glTF counts v downwards, canvas textures upwards
      const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); o.geometry.userData.upright = true;
    }
    o.material = finish(o.material); o.castShadow = false; o.receiveShadow = false; if (name === 'glass') o.renderOrder = 4;
  });
  const group = new THREE.Group(); group.name = 'rmp4-cabin'; group.add(root);
  root.rotation.y = Math.PI / 2; root.position.set(-eye[0], -eye[1], -eye[2]);
  const node = root.getObjectByName('RC_steering_wheel'), rest = node.quaternion.clone(), turn = new THREE.Quaternion(), axis = new THREE.Vector3(0, 1, 0);
  const face = new THREE.Group(); face.rotation.x = -Math.PI / 2; node.add(face);   // local x right, y up, z to the driver
  return {
    group, face, steer(a) { node.quaternion.copy(rest).multiply(turn.setFromAxisAngle(axis, a)); },
    setNight(night) { for (const [m, e] of lit) m.envMapIntensity = e * (night ? .16 : 1); },
  };
}

// ---------------------------------------------------------------- displays (information only)
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', NUM = '"SF Pro Display","Helvetica Neue",Arial,sans-serif';
const GOLD = '#d8b97c', FG = '#f2efe8', DIM = '#8d9299', WINE = '#7d1c2e';
const say = (g, t, x, y, size, color, align = 'left', weight = 600, font = FONT) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y); };

/** Centre display, 800 x 320: live map on the left, trip and climate on the right (the wheel rim hides the left edge). `drawMap` is the page's own map. */
export function drawRmp4Info(tex, s, trip, drawMap, withMap) {
  const { canvas, ctx: g } = tex, w = canvas.width, h = canvas.height, X = 268, W = w - X;
  if (withMap) {
    g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip(); g.fillStyle = '#1c2124'; g.fillRect(0, 0, W, h);
    if (drawMap) { try { drawMap(g, W, h); } catch { /* the map is optional */ } }
    else if (s.roads) {
      g.translate(W / 2, h * .62); g.rotate(s.heading || 0); g.scale(1.15, 1.15); g.translate(-s.x, -s.z); g.lineCap = g.lineJoin = 'round';
      for (const [pad, color] of [[4, '#33393c'], [0, null]]) for (const r of s.roads) {
        g.strokeStyle = color || (r.osm === s.roadId ? '#b89a6a' : '#6d7478'); g.lineWidth = Math.max(7, r.width || 6) + pad;
        g.beginPath(); r.line.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
      }
    }
    g.restore();
    if (s.night) { g.fillStyle = 'rgba(8,10,14,.35)'; g.fillRect(0, 0, W, h); }
    const cx = W / 2, cy = drawMap ? h / 2 : h * .62;
    g.fillStyle = GOLD; g.strokeStyle = '#101214'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy - 20); g.lineTo(cx + 14, cy + 14); g.lineTo(cx, cy + 6); g.lineTo(cx - 14, cy + 14); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = 'rgba(12,13,16,.84)'; g.beginPath(); g.roundRect(14, 12, W - 28, 46, 10); g.fill();
    say(g, (s.next || s.roadName || '校園行駛中').slice(0, 17), 30, 36, 24, FG);
    if (s.limit) { g.fillStyle = FG; g.beginPath(); g.arc(W - 44, 90, 22, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#c8473c'; g.stroke(); say(g, String(s.limit), W - 44, 91, 20, '#16181a', 'center', 700, NUM); }
  }
  g.save(); g.translate(W, 0); g.fillStyle = '#0d0e11'; g.fillRect(0, 0, X, h); g.fillStyle = WINE; g.fillRect(0, 0, 3, h);
  say(g, s.clock, 24, 46, 46, FG, 'left', 500, NUM); say(g, s.temp, X - 24, 48, 22, DIM, 'right', 500, NUM);
  g.fillStyle = '#24262b'; g.fillRect(24, 82, X - 51, 2);
  const rows = [['本趟', `${trip.trip.toFixed(1)} km`], ['水溫', `${Math.round(trip.water)}°C`], ['油溫', `${Math.round(trip.oil)}°C`], ['空調', '22.0°']];
  rows.forEach(([a, b], i) => { say(g, a, 24, 112 + i * 40, 22, DIM); say(g, b, X - 27, 112 + i * 40, 25, FG, 'right', 600, NUM); });
  say(g, s.autopilot ? '自動駕駛' : s.laneKeep ? '車道維持' : '手動駕駛', 24, 288, 24, GOLD); g.restore();
  tex.tex.needsUpdate = true;
}
/** Passenger display, 640 x 160: speed, gear, engine speed and cornering force. */
export function drawRmp4Passenger(tex, s, eng) {
  const { canvas, ctx: g } = tex, w = canvas.width, h = canvas.height;
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, w, h);
  say(g, String(s.kmh), 150, 74, 92, FG, 'right', 600, NUM); say(g, 'km/h', 164, 98, 22, DIM, 'left', 500, NUM);
  say(g, s.gear === 'D' ? `${eng.gear} 檔` : s.gear, 164, 58, 28, GOLD);
  const n = 26, frac = Math.min(1, eng.rpm / 9000);
  for (let i = 0; i < n; i++) { g.fillStyle = i / n < frac ? (i / n > .88 ? '#e0453c' : i / n > .7 ? GOLD : '#c9c2b3') : '#24262b'; g.fillRect(24 + i * 23, 130, 17, 12); }
  const cx = 556, cy = 64, r = 46, c = v => Math.max(-1, Math.min(1, v / 9.8));
  g.strokeStyle = '#33363c'; g.lineWidth = 2; for (const k of [1, .5]) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(cx - r, cy); g.lineTo(cx + r, cy); g.moveTo(cx, cy - r); g.lineTo(cx, cy + r); g.stroke();
  g.fillStyle = GOLD; g.beginPath(); g.arc(cx + c(s.lateral) * r, cy - c(s.accel) * r, 8, 0, 7); g.fill();
  say(g, (s.roadName || '').slice(0, 8), 290, 52, 26, FG); say(g, `${Math.hypot(c(s.lateral), c(s.accel)).toFixed(2)} G`, 290, 90, 24, DIM, 'left', 500, NUM);
  tex.tex.needsUpdate = true;
}
