// Pure Node test for limited vehicle 3D cockpits (drive-cockpit.js),
// shared settings & rotatable steering wheel (drive-controls.js), and campus/highway handling fixes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIMITED_CABINS, limitedRim } from '../vehicles/cabin/limited-cabin.js';
import { cockpitTrim, driverEyeHeight } from '../drive-cockpit.js';
import { angleToSteer, loadDriveSettings, saveDriveSettings, mountDriveSettings, mountSteeringWheel } from '../drive-controls.js';
import { LIMITED_MODELS } from '../vehicles/limited-cars.js';
import { SUPER_TRUCK, SCHOOL_BUS } from '../vehicles/garage-cars.js';

// 1. Test cockpitTrim & driverEyeHeight across all vehicle classes
assert.equal(cockpitTrim(SUPER_TRUCK), 'super-truck');
assert.equal(driverEyeHeight(SUPER_TRUCK), 1.48);

for (const model of LIMITED_MODELS) {
  const spec = { ...model, limited: true };
  const expectedTrim = model.id === 'rmp4' ? 'rmp4' : 'modern';
  assert.equal(cockpitTrim(spec), expectedTrim, `expected ${expectedTrim} trim for ${model.id}`);
  assert.equal(driverEyeHeight(spec), model.id === 'rmp4' ? 1.075 : 1.16, `expected low supercar/GT eye height for ${model.id}`);
}
assert.ok(LIMITED_MODELS.some(m => m.id === 'rmp4' && m.label === 'RMP4' && m.roofGlass === true), 'expected RMP4 in LIMITED_MODELS with panoramic glass roof');

assert.equal(cockpitTrim(SCHOOL_BUS), 'bus');
assert.equal(cockpitTrim({ id: 'scooter', scooter: true }), 'scooter');
assert.equal(cockpitTrim({ id: 'gt', style: 'sports' }), 'sport');
assert.equal(cockpitTrim({ id: 'sedan', style: 'sedan' }), 'standard');

// 2. Test persistent settings & rotatable ±450° steering wheel (campus + highway)
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
};
assert.deepEqual(loadDriveSettings(), { campus: 'keys', highway: 'keys' });
saveDriveSettings({ campus: 'wheel' });
assert.deepEqual(loadDriveSettings(), { campus: 'wheel', highway: 'keys' });
saveDriveSettings({ highway: 'wheel' });
assert.deepEqual(loadDriveSettings(), { campus: 'wheel', highway: 'wheel' });
saveDriveSettings({ campus: 'keys', highway: 'keys' });

// Verify gentle progressive steering curve
assert.ok(Math.abs(angleToSteer(0)) < 1e-6);
const steer90 = angleToSteer((90 * Math.PI) / 180);
assert.ok(steer90 > 0.10 && steer90 < 0.16, `expected gentle ~0.126 at 90deg, got ${steer90}`);
assert.ok(Math.abs(angleToSteer((450 * Math.PI) / 180) - 1) < 1e-6);

function makeEl(tag = 'div', id = '') {
  const listeners = {};
  const attrs = {};
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(), id, hidden: false, style: {}, value: 'keys',
    innerHTML: '', textContent: '',
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      toggle: (c, v) => (v ? classes.add(c) : classes.delete(c)),
      contains: c => classes.has(c),
    },
    setAttribute: (k, v) => { attrs[k] = String(v); },
    getAttribute: k => attrs[k] ?? null,
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    dispatch(t, ev = {}) {
      ev.preventDefault ||= () => {};
      ev.stopPropagation ||= () => {};
      for (const fn of listeners[t] || []) fn(ev);
    },
    setPointerCapture() {},
    getBoundingClientRect: () => ({ left: 20, top: 500, width: 146, height: 146 }),
    querySelector: sel => el._children?.[sel] || null,
    append() {},
  };
  return el;
}

const wheelEl = makeEl('div', 'driveWheel');
const svgEl = makeEl('svg', 'driveWheelSvg');
const hintEl = makeEl('span', 'driveWheelHint');
const gasEl = makeEl('button', 'driveGas');
const brakeEl = makeEl('button', 'driveBrake');
const selCampusEl = makeEl('select', 'settingCampusDrive');
const selHighwayEl = makeEl('select', 'settingHighwayDrive');

globalThis.document = {
  body: makeEl('body'),
  head: makeEl('head'),
  getElementById: () => null,
  createElement(tag) {
    const el = makeEl(tag);
    el._children = {
      '#driveWheel': wheelEl, '#driveWheelSvg': svgEl, '#driveWheelHint': hintEl,
      '#driveGas': gasEl, '#driveBrake': brakeEl,
      '#settingCampusDrive': selCampusEl, '#settingHighwayDrive': selHighwayEl,
    };
    return el;
  },
};

const menuContainer = makeEl('div', 'tools');
let lastChanged = null;
mountDriveSettings(menuContainer, { onChange: st => { lastChanged = st; } });
selCampusEl.value = 'wheel';
selHighwayEl.value = 'wheel';
selCampusEl.dispatch('change');
assert.deepEqual(lastChanged, { campus: 'wheel', highway: 'wheel' });
assert.deepEqual(loadDriveSettings(), { campus: 'wheel', highway: 'wheel' });

const sw = mountSteeringWheel({ showPedals: true });
sw.setVisible(true);
assert.equal(document.body.classList.contains('driving-wheel-on'), true);
wheelEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 93, clientY: 520 });
wheelEl.dispatch('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 146, clientY: 573 });
assert.ok(sw.getAngleDeg() > 80 && sw.getAngleDeg() < 100);
const pts = [[93, 626], [40, 573], [93, 520], [146, 573], [93, 626], [40, 573]];
for (const [x, y] of pts) wheelEl.dispatch('pointermove', { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y });
assert.ok(Math.abs(sw.getAngleDeg() - 450) < 0.5);
wheelEl.dispatch('pointerup', { pointerId: 1, pointerType: 'touch' });
for (let i = 0; i < 60; i++) sw.step(0.02, 0);
assert.ok(Math.abs(sw.getAngleDeg()) < 1);
sw.setVisible(false);
assert.equal(document.body.classList.contains('driving-wheel-on'), false);

// 3. Check wiring & high-speed fixes across all 3 pages + garage-cars.js
const cockpitSrc = readFileSync(new URL('../drive-cockpit.js', import.meta.url), 'utf8');
const garageSrc = readFileSync(new URL('../vehicles/garage-cars.js', import.meta.url), 'utf8');
const yanchao = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const heping = readFileSync(new URL('../heping.js', import.meta.url), 'utf8');
const drive = readFileSync(new URL('../drive.js', import.meta.url), 'utf8');

assert.ok(cockpitSrc.includes('buildLimitedCabin') && cockpitSrc.includes('dressLimitedWheel') && cockpitSrc.includes('drawLimitedCluster'));
assert.ok(cockpitSrc.includes('buildRmp4Instruments') && cockpitSrc.includes('drawRmp4Cluster') && cockpitSrc.includes('drawChrono') && cockpitSrc.includes('quiltedBurgundyTexture'));
// Every other limited car has a cabin of its own: own builder, own wheel outline, own colours.
const ownCabins = [SUPER_TRUCK, ...LIMITED_MODELS].filter(m => m.id !== 'rmp4').map(m => { const c = LIMITED_CABINS[m.id]; assert.ok(c, `no cabin for ${m.id}`); return c; });
assert.equal(new Set(ownCabins.map(c => c.build)).size, ownCabins.length); assert.equal(new Set(ownCabins.map(c => c.theme.upper + c.theme.lower)).size, ownCabins.length);
for (const c of ownCabins) { const rim = limitedRim(c.rim); assert.equal(rim.length, 48); assert.ok(rim.every(p => p.every(Number.isFinite))); }
// The RMP4's own cabin: the file is there, the eye agrees with the Blender script, and every page sits in that seat.
const rmp4 = LIMITED_MODELS.find(m => m.id === 'rmp4'), interior = readFileSync(new URL('../vehicles/limited/blender/rmp4_interior.py', import.meta.url), 'utf8');
const [ex, ey, ez] = interior.match(/EYE = \(([^)]+)\)/)[1].split(',').map(Number);
assert.deepEqual(rmp4.eye, [-ey, ez, -ex], 'RMP4 eye differs from rmp4_interior.py');
const cabinFile = readFileSync(new URL('../vehicles/limited/rmp4-cabin.glb', import.meta.url)), cabinJson = JSON.parse(cabinFile.toString('utf8', 20, 20 + cabinFile.readUInt32LE(12)));
const cabinNames = cabinJson.nodes.map(n => n.name), cabinMats = cabinJson.materials.map(m => m.name);
for (const n of ['RC_cabin', 'RC_glass', 'RC_steering_wheel']) assert.ok(cabinNames.includes(n), 'RMP4 cabin lacks ' + n);
for (const n of ['screen_cluster', 'screen_info', 'screen_passenger', 'screen_clock', 'ambient', 'suede', 'quilt_burg']) assert.ok(cabinMats.includes(n), 'RMP4 cabin lacks ' + n);
assert.ok(yanchao.includes('...sp.eye') && heping.includes('...sp.eye') && drive.includes('car.spec.eye[0]'), 'a page ignores the driver seat position');
assert.ok(garageSrc.includes('speedSoften') && garageSrc.includes('steerSmooth'), 'garage-cars.js missing high-speed steering fixes');
for (const [name, src] of [['index.html', yanchao], ['heping.js', heping], ['drive.js', drive]]) {
  assert.ok(src.includes('./drive-controls.js'), `${name} missing drive-controls.js import`);
  assert.ok(src.includes('mountDriveSettings('), `${name} missing settings menu mount`);
  assert.ok(src.includes('mountSteeringWheel('), `${name} missing steering wheel mount`);
}
assert.ok(yanchao.includes('followRate') && heping.includes('followRate'), 'campus pages missing speed-adaptive chase camera follow');

console.log(`PASS: cockpit trims (super-truck + ${LIMITED_MODELS.length} flagship supercars), settings menu, ±450° wheel, and high-speed handling fixes across Yanchao, Heping & drive.html`);
