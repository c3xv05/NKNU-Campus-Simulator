import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {joinEvents,filterEvents,effectList,formatDelta} from '../story-events-data.js';
const draft=JSON.parse(readFileSync(new URL('../docs/research/story-events-draft.json',import.meta.url)));
const review=JSON.parse(readFileSync(new URL('../docs/research/story-events-review.json',import.meta.url)));
const ev=joinEvents(draft,review);
assert.equal(ev.length,draft.total_events);assert.equal(new Set(ev.map(e=>e.id)).size,ev.length);
assert.deepEqual(Object.keys(review.events).sort(),ev.map(e=>e.id).sort());
for(const e of ev){assert(['A','B','C'].includes(e.grade),e.id);assert.equal(e.choices.length,2,e.id);}
assert.equal(filterEvents(ev,{campus:'heping'}).length,30);assert.equal(filterEvents(ev,{campus:'yanchao',grades:[]}).length,0);
assert(filterEvents(ev,{query:'好漢坡'}).some(e=>e.id==='YC_07'));assert(filterEvents(ev,{verifyOnly:true}).every(e=>e.verify));
assert.deepEqual(effectList({social:5,energy:-2}).map(f=>f.key),['energy','social']);assert.equal(formatDelta(3),'+3');assert.equal(formatDelta(-3),'-3');
console.log('PASS: 60 story events joined with review notes, filters and effect formatting');
