// Room search index: every walkable interior contributes rooms, queries match by building alias + room number,
// and each result has a walkable spot on its own floor (used by teleport and the guide marker).
import assert from 'node:assert/strict';import fs from 'node:fs';
import {createTerrain} from '../terrain.js';
import {PLAN_OSMS,ZHILI_OSM,GAUSS_OSM,HUANYU_OSM,SWALLOW_OSM,BIO_A_OSM,BIO_B_OSM} from '../buildings/zhili/interior.js';
import {LIBRARY_OSM} from '../buildings/library/interior.js';
import {JIYUAN_OSM} from '../buildings/foresight/surface.js';
import {buildRoomIndex,prepareIndex,searchRooms,roomSpot,findRoom} from '../room-search.js';

const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url))),c=read('data/campus.json'),elev=read('data/elevation.json');
const terrain=createTerrain(elev,[...c.places,...c.buildings,...c.courts,...c.water],{levelLink:c.levelLink,courtyard:c.courtyard,bioConnection:c.bioConnection});
const files={[ZHILI_OSM]:'zhili',[GAUSS_OSM]:'gauss',[HUANYU_OSM]:'huanyu',[SWALLOW_OSM]:'swallow-restaurant',[BIO_A_OSM]:'bio-a',[BIO_B_OSM]:'bio-b'};
c.planInteriors={};
for(const osm of PLAN_OSMS){const d=read(`buildings/${files[osm]}/interior.json`);for(const fl of d.floors)for(const e of fl.exits)e.open=Boolean(e.forceOpen);c.planInteriors[osm]=d;}
c.libraryInterior=read('buildings/library/interior.json');c.planInteriors[LIBRARY_OSM]=c.libraryInterior;
c.jiyuanInterior=read('buildings/foresight/interior.json');

const index=prepareIndex(buildRoomIndex(c,terrain));
const by=osm=>index.filter(e=>e.osm===osm);
for(const osm of [...PLAN_OSMS,LIBRARY_OSM,JIYUAN_OSM])assert(by(osm).length>5,'rooms indexed for '+osm);
assert.equal(new Set(index.map(e=>e.id)).size,index.length,'ids are unique');

// Queries
const first=q=>searchRooms(index,q)[0];
assert.equal(first('高斯 110')?.num,'110');assert.equal(first('高斯 110').osm,GAUSS_OSM);
assert.equal(first('高斯110')?.osm,GAUSS_OSM,'alias without a space');
assert.equal(first('圖資 218')?.osm,LIBRARY_OSM);assert.equal(first('圖資 218').floor,'1F','library drawing 2F = game 1F');
assert.equal(first('霽遠 312')?.floor,'3F');
assert(searchRooms(index,'寰宇 實驗室').every(e=>e.osm===HUANYU_OSM),'alias restricts the building');
assert(searchRooms(index,'高斯').length>10,'a building name alone lists its rooms');
assert.equal(searchRooms(index,'').length,0);
assert.equal(findRoom(index,first('高斯 110').id),first('高斯 110'));

// Every indexed room on the searchable floors offers a walkable spot on its own storey.
const missing=[];
for(const e of index){const p=roomSpot(e);if(!p){missing.push(e.building+' '+e.floor+' '+e.title);continue;}assert(Math.abs(p.y-e.floorY)<.7,'spot stays on its floor: '+e.title);}
assert.equal(first('致理 理學院階梯教室')?.num,'B05','the upper half of the hall is the same room');
assert.equal(index.filter(e=>e.type==='void').length,0,'a void is not a room');
assert.equal(missing.length,0,'walkable spots missing for: '+missing.join('、'));
console.log(`room-search: ${index.length} rooms, ${missing.length} without a spot${missing.length?' ('+missing.slice(0,12).join('、')+')':''}`);
