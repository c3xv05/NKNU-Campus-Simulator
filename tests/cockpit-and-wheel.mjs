// Pure Node test for limited vehicle 3D cockpits (drive-cockpit.js),
// rotatable on-campus steering wheel (steering-wheel.js), and campus integration.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cockpitTrim, driverEyeHeight } from '../drive-cockpit.js';
import { mountSteeringWheel } from '../steering-wheel.js';
import { LIMITED_MODELS } from '../vehicles/limited-cars.js';
import { SUPER_TRUCK, SCHOOL_BUS } from '../vehicles/garage-cars.js';

// 1. Test cockpitTrim & driverEyeHeight across all vehicle classes
assert.equal(cockpitTrim(SUPER_TRUCK), 'super-truck');
assert.equal(driverEyeHeight(SUPER_TRUCK), 1.48);

for (const model of LIMITED_MODELS) {
  const spec = { ...model, limited: true };
  assert.equal(cockpitTrim(spec), 'modern', `expected modern flagship trim for ${model.id}`);
  assert.equal(driverEyeHeight(spec), 1.16, `expected low supercar eye height for ${model.id}`);
}

assert.equal(cockpitTrim(SCHOOL_BUS), 'bus');
assert.equal(cockpitTrim({ id: 'scooter', scooter: true }), 'scooter');
assert.equal(cockpitTrim({ id: 'gt', style: 'sports' }), 'sport');
assert.equal(cockpitTrim({ id: 'sedan', style: 'sedan' }), 'standard');

// 2. Test rotatable steering wheel UI & progressive keyboard sync
function makeEl(tag = 'div', id = '') {
  const listeners = {};
  const attrs = {};
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(), id, hidden: false, style: {},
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
const gasEl = makeEl('button', 'driveGas');
const brakeEl = makeEl('button', 'driveBrake');

globalThis.document = {
  body: makeEl('body'),
  head: makeEl('head'),
  getElementById: () => null,
  createElement(tag) {
    const el = makeEl(tag);
    el._children = { '#driveWheel': wheelEl, '#driveWheelSvg': svgEl, '#driveGas': gasEl, '#driveBrake': brakeEl };
    return el;
  },
};

const sw = mountSteeringWheel();
sw.setVisible(true);
assert.equal(document.body.classList.contains('driving-wheel-on'), true);

// Drag clockwise around wheel center (cx=93, cy=573): start at top (93, 520), move to right (146, 573) -> +90 deg
wheelEl.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 93, clientY: 520 });
wheelEl.dispatch('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 146, clientY: 573 });
assert.ok(sw.getAngleDeg() > 80 && sw.getAngleDeg() < 100, `expected ~90deg, got ${sw.getAngleDeg()}`);
// Gentle progressive curve at 90° (20% of 450°): steer should be ~0.12–0.14 (much smoother than linear)
assert.ok(sw.getSteer() > 0.10 && sw.getSteer() < 0.16, `expected gentle steer ~0.126 at 90deg, got ${sw.getSteer()}`);

// Continue clockwise 1.5 full turns (past +450 deg lock) and verify clamping at 450°
const pts = [[93, 626], [40, 573], [93, 520], [146, 573], [93, 626], [40, 573]];
for (const [x, y] of pts) wheelEl.dispatch('pointermove', { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y });
assert.ok(Math.abs(sw.getAngleDeg() - 450) < 0.5, `expected clamped 450deg, got ${sw.getAngleDeg()}`);
assert.ok(Math.abs(sw.getSteer() - 1) < 0.01, `expected full steer 1.0 at 450deg, got ${sw.getSteer()}`);

// Release and verify auto-centering
wheelEl.dispatch('pointerup', { pointerId: 1, pointerType: 'touch' });
for (let i = 0; i < 60; i++) sw.step(0.02, 0);
assert.ok(Math.abs(sw.getAngleDeg()) < 1, `expected auto-center to 0, got ${sw.getAngleDeg()}`);

// Progressive keyboard steering left (-1)
for (let i = 0; i < 60; i++) sw.step(0.02, -1);
assert.ok(sw.getSteer() < -0.95, `expected full left from keyboard, got ${sw.getSteer()}`);

// Touch gas & brake pedals
gasEl.dispatch('pointerdown', { pointerId: 2, pointerType: 'touch' });
assert.equal(sw.step(0.016, 0).throttle, 1);
gasEl.dispatch('pointerup', { pointerId: 2, pointerType: 'touch' });
brakeEl.dispatch('pointerdown', { pointerId: 3, pointerType: 'touch' });
assert.equal(sw.step(0.016, 0).throttle, -1);
brakeEl.dispatch('pointerup', { pointerId: 3, pointerType: 'touch' });

sw.setVisible(false);
assert.equal(document.body.classList.contains('driving-wheel-on'), false);
assert.equal(sw.getSteer(), 0);

// 3. Check Yanchao, Heping & drive-cockpit.js wiring
const cockpitSrc = readFileSync(new URL('../drive-cockpit.js', import.meta.url), 'utf8');
assert.ok(cockpitSrc.includes('isSuperTruck') && cockpitSrc.includes('addTurbineVent'), 'drive-cockpit.js missing super-truck / flagship turbine vents');
const yanchao = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const heping = readFileSync(new URL('../heping.js', import.meta.url), 'utf8');
for (const [name, src] of [['index.html', yanchao], ['heping.js', heping]]) {
  assert.ok(src.includes('./drive-cockpit.js'), `${name} missing drive-cockpit import`);
  assert.ok(src.includes('./steering-wheel.js'), `${name} missing steering-wheel import`);
  assert.ok(src.includes('steeringWheel.step('), `${name} missing steeringWheel.step`);
  assert.ok(src.includes('inCarCockpit'), `${name} missing first-person car cockpit rendering`);
}

console.log(`PASS: cockpit trims (super-truck + ${LIMITED_MODELS.length} flagship supercars + sport/standard/bus/scooter), rotatable steering wheel, and Yanchao/Heping integration`);
