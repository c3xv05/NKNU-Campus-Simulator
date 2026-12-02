// Day-night curve: noon is full daylight, midnight is full night, the sun rises in the east (+x) and sets in the west.
import assert from 'node:assert/strict';
import {sunDirection,daylightAt,formatHour} from '../day-night.js';
assert.equal(daylightAt(12),1);assert.equal(daylightAt(14.5),1);assert.equal(daylightAt(0),0);assert.equal(daylightAt(22),0);
assert(daylightAt(6)>0&&daylightAt(6)<1,'dawn is a transition');assert(daylightAt(18)>0&&daylightAt(18)<1,'dusk is a transition');
assert(sunDirection(7).x>0,'morning sun in the east');assert(sunDirection(17).x<0,'afternoon sun in the west');
assert(sunDirection(12).y>.9&&sunDirection(12).z>0,'noon sun high and slightly south (22.8°N)');
assert.equal(formatHour(17.75),'17:45');assert.equal(formatHour(24),'00:00');
console.log('day-night ok');
