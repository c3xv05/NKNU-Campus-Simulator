// Pure Node test for limited vehicle 3D cockpits (drive-cockpit.js) and campus first-person cockpit wiring.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cockpitTrim, driverEyeHeight } from '../drive-cockpit.js';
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

// 2. Check Yanchao, Heping & drive-cockpit.js wiring (no steering-wheel overlay)
const cockpitSrc = readFileSync(new URL('../drive-cockpit.js', import.meta.url), 'utf8');
assert.ok(cockpitSrc.includes('isSuperTruck') && cockpitSrc.includes('addTurbineVent'), 'drive-cockpit.js missing super-truck / flagship turbine vents');
const yanchao = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const heping = readFileSync(new URL('../heping.js', import.meta.url), 'utf8');
for (const [name, src] of [['index.html', yanchao], ['heping.js', heping]]) {
  assert.ok(src.includes('./drive-cockpit.js'), `${name} missing drive-cockpit import`);
  assert.ok(!src.includes('./steering-wheel.js'), `${name} should not import removed steering-wheel.js`);
  assert.ok(src.includes('inCarCockpit'), `${name} missing first-person car cockpit rendering`);
}

console.log(`PASS: cockpit trims (super-truck + ${LIMITED_MODELS.length} flagship supercars + sport/standard/bus/scooter) and Yanchao/Heping first-person cockpit wiring`);
