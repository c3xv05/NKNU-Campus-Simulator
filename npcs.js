// Yanchao NPCs and quests (user 2026-12-07): a few fixed NPCs built from the player's avatar in
// Morandi colours, a dialogue box, a quest log (J / 📋 任務) and two wandering turkeys.
// The people are fictional (no real names, posts or likenesses; docs/research/story-seeds.md).
// NPC spots are placed beside the quick-travel destinations; the turkey meadow is a model
// approximation (the news report only says they came from the orchard on the back hill).
import { createAvatar } from './avatar.js';
import { createToonKit } from './toon.js';
import { QUESTS, TOUR_STOPS, TURKEY_PHOTOS, createQuestLog, createTrail, questById } from './quests.js';

// Spots relative to a travel destination: right/forward in the destination's facing (metres).
export const NPC_DEFS = [
  { id: 'freshman', name: '新生 · 小禾', at: { dest: 'gate', right: -10, fwd: 14 }, face: 'player',
    colors: { shirt: 0x9fb3a0, collar: 0xf1ece2, pants: 0x5d6673, hair: 0x2c211c, bag: 0xd4bfa0, strap: 0x8f7a5e, sole: 0x9c7f74 } },
  { id: 'senior', name: '學姐 · 若晴', at: { dest: 'canteen', right: 2.6, fwd: -1.4 }, backpack: false,
    colors: { shirt: 0xc29d96, collar: 0xeee5da, pants: 0x6d6879, hair: 0x4a3226, shoe: 0xefe9df, sole: 0x8c7c86 } },
  { id: 'historian', name: '校史社 · 阿碩', at: { dest: 'library', right: 3.4, fwd: -2.6 },
    colors: { shirt: 0x9e978a, collar: 0xe9e3d6, pants: 0x4d5957, hair: 0x1f1a18, bag: 0x8c7b67, strap: 0x5e5140, sole: 0x7d8a84 } },
];
// Where the freshman waits once at the library (relative to the library destination).
const FRESHMAN_LIBRARY = { dest: 'library', right: 1.8, fwd: 1.2 };
// Turkey meadow (model approximation): the open lawn south of 科技大樓 (the tour's last stop), daytime only.
export const TURKEY_ZONE = { x: -32, z: -385, r: 15 };
const TURKEY_MIN = 5, TURKEY_MAX = 35;

const CSS = `
#npcDialog{position:fixed;inset:auto 0 max(18px,env(safe-area-inset-bottom)) 0;margin:0 auto;color:#f4f1ea;background:#56625df2;border:1px solid #d9d2c599;border-radius:18px;padding:14px 16px 12px;width:min(560px,94vw);box-shadow:0 16px 50px #0007}
#npcDialog::backdrop{background:#2a2f2c40}
#npcDialog .npc-name{display:inline-block;background:#b49c94;color:#fff;font-weight:800;font-size:13px;border-radius:999px;padding:3px 12px;margin-bottom:8px}
#npcDialog .npc-text{font-size:16px;line-height:1.75;min-height:3.4em;white-space:pre-line}
#npcDialog .npc-choices{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:10px}
#npcDialog .npc-choices button{padding:9px 16px;min-height:42px;font-size:14px;border-radius:11px}
#npcDialog .npc-choices button.alt{background:#6d7a74}
#npcDialog .npc-page{font-size:11px;opacity:.7;margin-right:auto;align-self:center}
#questDialog{color:#f4f1ea;background:#56625d;border:1px solid #a39c8f;border-radius:20px;padding:18px;width:min(520px,96vw);max-height:90dvh;box-shadow:0 20px 70px #0008}
#questDialog::backdrop{background:#2a2f2cc0;backdrop-filter:blur(3px)}
#questDialog h2{margin:0;font-size:20px}
#questDialog .quest-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}
#questDialog ul{list-style:none;margin:0;padding:0;display:grid;gap:8px;max-height:min(62dvh,520px);overflow:auto}
#questDialog li{background:#6a7771;border-radius:12px;padding:10px 12px}
#questDialog .q-title{font-weight:800;font-size:15px;display:flex;gap:8px;align-items:center}
#questDialog .q-chip{font-size:11px;font-weight:700;border-radius:999px;padding:2px 9px;background:#8a958f}
#questDialog .q-chip.active{background:#b49c94}#questDialog .q-chip.done{background:#8fa391}
#questDialog .q-sum{font-size:12px;color:#e2dcd0;line-height:1.6;margin:4px 0}
#questDialog .q-obj{font-size:13px;color:#e8cfc2}
#questDialog li button{padding:6px 12px;min-height:34px;font-size:12px;border-radius:9px;margin-top:6px;background:#6d7a74}
#questDialog .quest-foot{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:11px;opacity:.85}
#questDialog .quest-foot button{padding:5px 10px;min-height:30px;font-size:11px;background:#6d7a74}
#photoFlash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .35s;z-index:20}
`;

function labelTexture(THREE, text, { bg = '#5f6b66e6', fg = '#f4f1ea', w = 320, h = 72, font = 'bold 30px system-ui,"Noto Sans TC",sans-serif' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, (h - 8) / 2); g.fill();
  g.strokeStyle = '#d9d2c5aa'; g.lineWidth = 2; g.stroke();
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function markerTexture(THREE, glyph) {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#b49c94'; g.beginPath(); g.arc(48, 48, 40, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f4f1ea'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 54px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, 48, 51);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function spotFrom(dest, { right = 0, fwd = 0 }) {
  const fx = -Math.sin(dest.yaw), fz = -Math.cos(dest.yaw), rx = Math.cos(dest.yaw), rz = -Math.sin(dest.yaw);
  return { x: dest.x + rx * right + fx * fwd, z: dest.z + rz * right + fz * fwd };
}

function buildTurkey(THREE) {
  const { part, pivot } = createToonKit(THREE, { outlineWidth: .01 });
  const g = new THREE.Group(); g.name = 'turkey';
  const C = { body: 0x4f3e31, wing: 0x6a5240, tail: 0x5c4838, tip: 0xd8cbb4, neck: 0xa9b4c4, wattle: 0xb8504f, beak: 0xd4b06a, leg: 0xc39a6c, eye: 0x1e1a18 };
  const body = pivot(g, 0, 0, 0);
  part(body, new THREE.SphereGeometry(.26, 16, 12), C.body, { y: .48, sx: 1.05, sy: .95, sz: 1.35 });
  for (const s of [-1, 1]) part(body, new THREE.SphereGeometry(.17, 12, 8), C.wing, { x: s * .2, y: .5, z: .04, sx: .35, sy: .8, sz: 1.25, outline: false });
  const tail = pivot(body, 0, .56, .3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - .5) * 2.4, f = pivot(tail, 0, 0, 0); f.rotation.set(-.35, 0, a);
    part(f, new THREE.CapsuleGeometry(.055, .32, 3, 6), C.tail, { y: .2, sx: 1.4, sz: .35, outline: false });
    part(f, new THREE.SphereGeometry(.05, 8, 6), C.tip, { y: .4, sx: 1.4, sz: .4, outline: false });
  }
  const neck = pivot(body, 0, .6, -.26);
  part(neck, new THREE.CapsuleGeometry(.05, .2, 3, 8), C.neck, { y: .12, rx: -.25 });
  const head = pivot(neck, 0, .27, -.05);
  part(head, new THREE.SphereGeometry(.07, 12, 10), C.neck, { sz: 1.15 });
  part(head, new THREE.ConeGeometry(.025, .07, 8), C.beak, { z: -.09, rx: -Math.PI / 2, outline: false });
  part(head, new THREE.CapsuleGeometry(.018, .07, 3, 6), C.wattle, { y: -.06, z: -.07, outline: false });
  part(head, new THREE.CapsuleGeometry(.012, .05, 3, 6), C.wattle, { y: .04, z: -.09, rx: .6, outline: false });
  for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.013, 6, 5), C.eye, { x: s * .055, y: .02, z: -.03, outline: false });
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = pivot(g, s * .09, .3, .02); legs.push(hip);
    part(hip, new THREE.CylinderGeometry(.016, .016, .3, 6), C.leg, { y: -.15, outline: false });
    part(hip, new THREE.BoxGeometry(.09, .015, .12), C.leg, { y: -.3, z: -.03, outline: false });
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { group: g, body, neck, head, tail, legs };
}

export function createGameplay(THREE, scene, deps) {
  const { walkHeight, places, destinations, distanceToRing, canStand, lakeGarage, guide, toast, showInfo, camera, clearInput, daylight, isMobile } = deps;
  const log = createQuestLog(deps.storage ?? globalThis.localStorage);
  const dest = id => destinations.find(d => d.id === id);
  const placeByName = name => places.find(p => p.name === name);
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const flash = document.createElement('div'); flash.id = 'photoFlash'; document.body.append(flash);
  const markers = { '！': markerTexture(THREE, '！'), '？': markerTexture(THREE, '？') };
  const markerMats = Object.fromEntries(Object.entries(markers).map(([k, t]) => [k, new THREE.SpriteMaterial({ map: t, depthWrite: false })]));

  // ---------------- NPC bodies ----------------
  const npcs = NPC_DEFS.map(def => {
    const d = dest(def.at.dest), spot = spotFrom(d, def.at);
    const avatar = createAvatar(THREE, { colors: def.colors, backpack: def.backpack !== false });
    const root = new THREE.Group(); root.name = 'npc-' + def.id; root.add(avatar.group); scene.add(root);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(THREE, def.name), depthWrite: false }));
    tag.scale.set(1.9, .43, 1); tag.position.y = avatar.height + .4; root.add(tag);
    const mark = new THREE.Sprite(markerMats['！']); mark.scale.setScalar(.5); mark.position.y = avatar.height + .94; root.add(mark);
    const home = { x: spot.x, y: walkHeight(spot.x, spot.z), z: spot.z };
    const npc = { ...def, avatar, root, tag, mark, home, pos: { ...home }, facing: d.yaw + Math.PI, mode: 'idle', speed: 0, phase: Math.random() * 6 };
    root.position.set(home.x, home.y, home.z);
    return npc;
  });
  const npc = id => npcs.find(n => n.id === id);
  const libraryWait = (() => { const s = spotFrom(dest('library'), FRESHMAN_LIBRARY); return { x: s.x, y: walkHeight(s.x, s.z), z: s.z }; })();

  // ---------------- turkeys ----------------
  const turkeys = [0, 1].map(i => {
    const t = buildTurkey(THREE); t.group.scale.setScalar(i ? 1.05 : 1.15); scene.add(t.group);
    const a = i * Math.PI, x = TURKEY_ZONE.x + Math.cos(a) * 4, z = TURKEY_ZONE.z + Math.sin(a) * 4;
    return { ...t, x, z, y: walkHeight(x, z), yaw: a, target: null, pause: 1 + i * 2, peck: 0, flee: 0, step: 0 };
  });
  let turkeysOut = false;

  // ---------------- quest-driven NPC state ----------------
  const trail = createTrail();
  const fresh = npc('freshman');
  function placeNpc(n, p) { n.pos = { ...p }; n.root.position.set(p.x, p.y, p.z); }
  function syncFreshman() {
    const s = log.status('freshman');
    if (s === 'done' || (s === 'active' && log.step('freshman') === 1)) { placeNpc(fresh, libraryWait); fresh.mode = 'idle'; fresh.facing = dest('library').yaw; }
    else if (s === 'active') { fresh.mode = fresh.data?.ahead ? 'ahead' : 'resume'; if (fresh.mode === 'ahead') placeNpc(fresh, libraryWait); else placeNpc(fresh, fresh.home); }
    else { placeNpc(fresh, fresh.home); fresh.mode = 'idle'; }
  }
  fresh.data = log.data('freshman');
  syncFreshman();

  // ---------------- guide helpers ----------------
  function pointFor(questId) {
    const s = log.status(questId), step = log.step(questId);
    const at = (n, label) => ({ x: n.pos.x, y: n.pos.y, z: n.pos.z, label, arrive: true, floors: false });
    if (questId === 'freshman') {
      if (s === 'none') return at(fresh, '找新生小禾（大門）');
      if (s === 'active' && step === 0) { const d = dest('library'); return { x: d.x, y: walkHeight(d.x, d.z), z: d.z, label: '帶小禾到圖資大樓', arrive: false, floors: false }; }
      if (s === 'active') return at(fresh, '跟小禾說話');
    }
    if (questId === 'tour') {
      if (s === 'none') return at(npc('senior'), '找若晴學姐（歸燕食巢）');
      if (s === 'active') { const stop = TOUR_STOPS[step], p = placeByName(stop.place); if (p) return { x: p.x, y: walkHeight(p.x, p.z), z: p.z, label: `導覽集章 ${step + 1}／${TOUR_STOPS.length}：${stop.place}`, arrive: false, floors: false }; }
    }
    if (questId === 'turkey') return { x: TURKEY_ZONE.x, y: walkHeight(TURKEY_ZONE.x, TURKEY_ZONE.z), z: TURKEY_ZONE.z, label: '火雞常出沒的草地', arrive: false, floors: false };
    if (questId === 'mystery') {
      if (s === 'none') return at(npc('historian'), '找校史社阿碩（圖資大樓）');
      if (s === 'active' && step === 0) {
        const spots = lakeGarage.clueSpots().filter(c => !c.found), me = deps.player();
        const c = spots.sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
        if (c) return { x: c.x, y: c.y, z: c.z, label: '提示：最近的紙條', arrive: true, floors: false };
      }
      if (s === 'active') { const k = lakeGarage.keypadSpot; return { ...k, label: '碧茵湖邊的抽水站', arrive: false, floors: false }; }
    }
    return null;
  }
  function guideTo(questId, { quiet = false } = {}) { const p = pointFor(questId); if (p) guide.set({ ...p, owner: questId, quiet }); return !!p; }
  const guidedBy = id => guide.current()?.owner === id;

  // ---------------- dialogue ----------------
  const dlg = document.createElement('dialog'); dlg.id = 'npcDialog';
  dlg.innerHTML = '<div class="npc-name"></div><div class="npc-text" aria-live="polite"></div><div class="npc-choices"></div>';
  document.body.append(dlg);
  const nameEl = dlg.querySelector('.npc-name'), textEl = dlg.querySelector('.npc-text'), choiceEl = dlg.querySelector('.npc-choices');
  let convo = null;
  function say(speaker, pages, choices = [{ label: '好', alt: false }]) {
    convo = { speaker, pages: [].concat(pages), page: 0, choices };
    render(); if (!dlg.open) { clearInput(); dlg.showModal(); }
  }
  function render() {
    const c = convo, last = c.page >= c.pages.length - 1;
    nameEl.textContent = c.speaker; textEl.textContent = c.pages[c.page];
    choiceEl.innerHTML = '';
    if (c.pages.length > 1) { const p = document.createElement('span'); p.className = 'npc-page'; p.textContent = `${c.page + 1} / ${c.pages.length}`; choiceEl.append(p); }
    const opts = last ? c.choices : [{ label: '繼續 ▸', next: true }];
    opts.forEach((o, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = (last && opts.length > 1 && !isMobile() ? `${i + 1}. ` : '') + o.label;
      if (o.alt) b.className = 'alt';
      b.onclick = () => choose(o); choiceEl.append(b);
    });
    choiceEl.querySelector('button')?.focus({ preventScroll: true });
  }
  function choose(o) {
    if (o.next) { convo.page++; render(); return; }
    convo = null;
    o.then?.();                       // may open the next line with say()
    if (!convo && dlg.open) dlg.close();
  }
  dlg.addEventListener('keydown', e => {
    e.stopPropagation();
    if (!convo) return;
    const last = convo.page >= convo.pages.length - 1;
    if (!last && ['Enter', 'Space', 'KeyE'].includes(e.code)) { e.preventDefault(); convo.page++; render(); return; }
    if (last) {
      const n = Number(e.key);
      if (n >= 1 && n <= convo.choices.length) { e.preventDefault(); choose(convo.choices[n - 1]); }
      else if (e.code === 'KeyE' && convo.choices.length === 1) { e.preventDefault(); choose(convo.choices[0]); }
    }
  });
  dlg.addEventListener('keyup', e => e.stopPropagation());
  dlg.addEventListener('close', () => { convo = null; });

  // ---------------- conversations ----------------
  const talk = {
    freshman() {
      const s = log.status('freshman'), step = log.step('freshman'), N = fresh.name;
      if (s === 'none') return say(N, ['那個……不好意思！請問圖資大樓要怎麼走？', '我是新生，社團迎新說在圖資大樓集合，可是我第一次來燕巢，完全不知道方向……'], [
        { label: '我帶你去！', then: () => { log.accept('freshman'); trail.clear(); fresh.mode = 'follow'; guideTo('freshman', { quiet: true });
          say(N, '真的嗎？太好了！我跟在你後面走，你走慢一點喔～'); } },
        { label: '我也不太熟……', alt: true, then: () => say(N, '沒關係！我再問問看別人～') },
      ]);
      if (s === 'active' && step === 0) return say(N, fresh.mode === 'ahead' ? '我在這裡等你～我們到了嗎？' : '我跟著你喔！圖資大樓還遠嗎？', [
        { label: '快到了', then: () => { if (fresh.mode !== 'ahead') fresh.mode = 'follow'; } },
        { label: '幫我標方向', alt: true, then: () => { guideTo('freshman'); if (fresh.mode !== 'ahead') fresh.mode = 'follow'; } },
      ]);
      if (s === 'active') return say(N, ['到了！就是這裡吧？謝謝你帶我過來！', '迎新好像在一樓的會議室……我自己找找看就好。下次在校園遇到再打招呼～'], [
        { label: '加油！', then: () => { log.advance('freshman'); if (guidedBy('freshman')) guide.clear(); toast('✅ 任務完成：新生問路', 3000); } },
      ]);
      return say(N, '迎新很好玩！謝謝你那天帶我來～');
    },
    senior() {
      const N = npc('senior').name, s = log.status('tour'), step = log.step('tour');
      if (s === 'none') return say(N, ['嗨！你也是來逛校園的嗎？', '我是若晴，大三。學弟妹常問我教學區怎麼走，所以我做了一張導覽集章卡！', `從詠絮樓開始，一路走到科技大樓，一共 ${TOUR_STOPS.length} 站。要不要試試看？`], [
        { label: '我想參加！', then: () => { log.accept('tour'); guideTo('tour', { quiet: true });
          say(N, '第一站是詠絮樓，我幫你標好方向了。每走到一站就會自動蓋章，加油！'); } },
        { label: '下次吧', alt: true, then: () => say(N, '好喔～我常在食巢門口，想逛再來找我！') },
      ]);
      if (s === 'active') return say(N, `目前集到 ${step} 章，下一站是${TOUR_STOPS[step].place}。慢慢走，不用趕！`, [
        { label: '好', then: () => {} }, { label: '再幫我標一次方向', alt: true, then: () => guideTo('tour') },
      ]);
      return say(N, ['你把整張集章卡都集滿了！現在你比很多新生還熟校園了。', '對了，聽說最近有兩隻火雞從後山散步到校園。看到的話遠遠拍就好，別追牠們、也別餵牠們喔。'], [
        { label: '好', then: () => {} }, { label: '火雞在哪附近？', alt: true, then: () => guideTo('turkey') },
      ]);
    },
    historian() {
      const N = npc('historian').name, s = log.status('mystery'), step = log.step('mystery'), clues = lakeGarage.clues();
      if (s === 'none') return say(N, ['你好！我是校史社的阿碩，正在整理學校的老資料。', '這所學校的歷史，比燕巢校區還要久很多喔。', '偷偷告訴你：有人在校園裡藏了四張紙條，拼起來就是碧茵湖邊那間抽水站的門禁密碼。要不要挑戰看看？'], [
        { label: '我來挑戰！', then: () => { log.accept('mystery'); checkMystery();
          say(N, `第一張好像就在大門附近。看到地上插著紙條，走近按${isMobile() ? '右下角按鈕' : ' E'} 就能讀。目前你找到 ${clues.found.length}／${clues.total} 張。`); } },
        { label: '改天吧', alt: true, then: () => say(N, '好～我都在圖資大樓這邊，想挑戰再來找我。') },
      ]);
      if (s === 'active' && step === 0) return say(N, `你已經找到 ${clues.found.length}／${clues.total} 張紙條了。`, [
        { label: '我再找找', then: () => {} },
        { label: '給我一點提示', alt: true, then: () => { guideTo('mystery'); say(N, '我把離你最近、還沒找到的那張標出來了。看到光柱就對了！'); } },
      ]);
      if (s === 'active') return say(N, ['四張都找到了？厲害！', '密碼是學校的「生日」：西元年 4 位，加上月份 2 位。民國年加 1911 就是西元年。'], [
        { label: '我去試試', then: () => {} }, { label: '抽水站在哪？', alt: true, then: () => guideTo('mystery') },
      ]);
      return say(N, '你解開了！湖底車庫裡有什麼……就留給你自己慢慢看吧。');
    },
  };

  function checkMystery() {
    if (log.status('mystery') !== 'active') return;
    const c = lakeGarage.clues();
    if (c.unlocked) { log.complete('mystery'); if (guidedBy('mystery')) guide.clear(); toast('🔓 任務完成：抽水站之謎', 3200); return; }
    if (log.step('mystery') === 0 && c.found.length >= c.total) {
      log.advance('mystery'); toast('📜 四張紙條都找到了！到碧茵湖邊的抽水站輸入密碼吧', 3400);
      if (guidedBy('mystery')) guideTo('mystery', { quiet: true });
    }
  }

  // ---------------- per-frame ----------------
  let clock = 0, lastPlayer = null, lagWarnAt = 0, fleeWarnAt = 0, photoAt = -1e9, sightingShown = false;
  function stepNpc(n, dt, p) {
    const d = Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
    const visible = d < 170; n.root.visible = visible;
    if (!visible) return;
    let moved = 0;
    if (n === fresh && n.mode === 'follow') {
      moved = trail.follow(n.pos, 6.8 * dt, p);
      if (moved > 1e-3) { const last = trail.points[0] ?? p; n.facing = Math.atan2(-(last.x - n.pos.x), -(last.z - n.pos.z)); }
      n.root.position.set(n.pos.x, n.pos.y, n.pos.z);
    }
    n.speed += ((moved / Math.max(dt, 1e-3)) - n.speed) * Math.min(1, dt * 8);
    // Idle: turn towards a nearby player, glance with the head.
    if (n.speed < .3 && d < 7) { const want = Math.atan2(-(p.x - n.pos.x), -(p.z - n.pos.z)); n.facing += Math.atan2(Math.sin(want - n.facing), Math.cos(want - n.facing)) * Math.min(1, dt * 3); }
    n.root.rotation.y = n.facing;
    n.avatar.update(dt, n.speed);
    n.avatar.torso.scale.y = 1 + Math.sin(clock * 2.2 + n.phase) * .008;
    // Quest marker.
    const glyph = markerFor(n.id);
    n.mark.visible = !!glyph; if (glyph) { n.mark.material = markerMats[glyph]; n.mark.position.y = n.avatar.height + .94 + Math.sin(clock * 2.6 + n.phase) * .07; }
    n.tag.visible = d < 28;
  }
  function markerFor(id) {
    if (id === 'freshman') { const s = log.status('freshman'); return s === 'none' ? '！' : s === 'active' && log.step('freshman') === 1 ? '？' : null; }
    if (id === 'senior') return log.status('tour') === 'none' ? '！' : null;
    if (id === 'historian') return log.status('mystery') === 'none' ? '！' : null;
    return null;
  }

  function updateFreshman(dt, p, mode) {
    if (log.status('freshman') !== 'active' || log.step('freshman') !== 0) return;
    const lib = dest('library'), atLibrary = Math.hypot(p.x - lib.x, p.z - lib.z) < 10;
    const jumped = lastPlayer && Math.hypot(p.x - lastPlayer.x, p.z - lastPlayer.z) > 25;
    if (fresh.mode === 'resume' && Math.hypot(p.x - fresh.pos.x, p.z - fresh.pos.z) < 6) { trail.clear(); fresh.mode = 'follow'; toast('小禾：我們繼續走吧！', 2200); }
    if (fresh.mode === 'follow') {
      if (mode !== 'walk' || jumped) {
        fresh.mode = 'ahead'; log.setData('freshman', { ahead: true }); fresh.data = log.data('freshman'); placeNpc(fresh, libraryWait); trail.clear();
        toast(mode === 'walk' ? '小禾：你突然不見了！我自己走過去，圖資大樓見～' : '小禾：你騎車太快了！我自己走過去，圖資大樓見～', 3400);
      } else {
        trail.push(p);
        let gap = 0; const pts = trail.points; if (pts.length) { gap = Math.hypot(pts[0].x - fresh.pos.x, pts[0].z - fresh.pos.z); for (let i = 1; i < pts.length; i++) gap += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); }
        if (gap > 40 && clock > lagWarnAt) { lagWarnAt = clock + 8; toast('小禾：等等我～', 1800); }
      }
    }
    const together = fresh.mode === 'ahead' || Math.hypot(p.x - fresh.pos.x, p.z - fresh.pos.z) < 14;
    if (atLibrary && together && mode === 'walk') {
      log.advance('freshman');
      if (fresh.mode === 'follow') { fresh.mode = 'idle'; trail.clear(); } else fresh.mode = 'idle';
      if (guidedBy('freshman')) guide.clear();
      toast('📍 到圖資大樓了！跟小禾說說話吧', 3000);
    }
  }

  function updateTour(p) {
    if (log.status('tour') !== 'active') return;
    const step = log.step('tour'), stop = TOUR_STOPS[step], place = placeByName(stop.place);
    if (!place || distanceToRing(p.x, p.z, place.ring) > 10) return;
    const status = log.advance('tour');
    showInfo(`<strong>🟤 集章 ${step + 1}／${TOUR_STOPS.length} · ${stop.place}</strong><div>若晴：「${stop.line}」</div>`, 9000);
    if (status === 'done') { toast('🎉 導覽集章卡集滿了！回歸燕食巢跟若晴學姐說一聲吧', 3800); if (guidedBy('tour')) guide.clear(); }
    else { toast(`集章 ${step + 1}／${TOUR_STOPS.length} ✓ 下一站：${TOUR_STOPS[step + 1].place}`, 2800); if (guidedBy('tour')) guideTo('tour', { quiet: true }); }
  }

  function updateTurkeys(dt, p, mode) {
    const out = daylight() > .3; turkeysOut = out;
    for (const t of turkeys) {
      t.group.visible = out && Math.hypot(p.x - t.x, p.z - t.z) < 200;
      if (!t.group.visible) continue;
      const dp = Math.hypot(p.x - t.x, p.z - t.z), scare = mode === 'walk' ? 4 : 9;
      if (dp < scare) t.flee = 2.5;
      let speed = 0;
      if (t.flee > 0) {
        t.flee -= dt; t.target = null; t.pause = 0;
        const ax = t.x - p.x, az = t.z - p.z, al = Math.hypot(ax, az) || 1;
        const nx = t.x + ax / al * 2.4 * dt, nz = t.z + az / al * 2.4 * dt;
        if (Math.hypot(nx - TURKEY_ZONE.x, nz - TURKEY_ZONE.z) < TURKEY_ZONE.r + 6 && canStand(nx, nz)) { t.yaw = Math.atan2(-ax, -az); t.x = nx; t.z = nz; speed = 2.4; }
        if (clock > fleeWarnAt && dp < scare) { fleeWarnAt = clock + 6; toast('🦃 火雞被嚇到了！保持 5 公尺以上，別追逐、別餵食', 2600); }
      } else if (t.pause > 0) {
        t.pause -= dt; t.peck = Math.max(0, Math.sin(clock * 3 + t.x));
      } else {
        if (!t.target) {
          for (let k = 0; k < 8 && !t.target; k++) {
            const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * TURKEY_ZONE.r, x = TURKEY_ZONE.x + Math.cos(a) * r, z = TURKEY_ZONE.z + Math.sin(a) * r;
            if (canStand(x, z)) t.target = { x, z };
          }
          if (!t.target) { t.pause = 2; continue; }
        }
        const dx = t.target.x - t.x, dz = t.target.z - t.z, dd = Math.hypot(dx, dz);
        if (dd < .3) { t.target = null; t.pause = 2 + Math.random() * 5; }
        else {
          const nx = t.x + dx / dd * .7 * dt, nz = t.z + dz / dd * .7 * dt;
          if (canStand(nx, nz)) { t.x = nx; t.z = nz; speed = .7; } else t.target = null;
          const want = Math.atan2(-dx, -dz); t.yaw += Math.atan2(Math.sin(want - t.yaw), Math.cos(want - t.yaw)) * Math.min(1, dt * 4);
        }
        t.peck = 0;
      }
      t.y = walkHeight(t.x, t.z);
      t.step += dt * (speed ? 4 + speed * 3 : 0);
      t.group.position.set(t.x, t.y + Math.abs(Math.sin(t.step)) * .03 * Math.min(1, speed), t.z); t.group.rotation.y = t.yaw;
      t.legs[0].rotation.x = Math.sin(t.step) * .5 * Math.min(1, speed); t.legs[1].rotation.x = -t.legs[0].rotation.x;
      t.neck.rotation.x = -t.peck * .9 + Math.sin(clock * 5 + t.z) * .05;
      t.tail.scale.setScalar(t.flee > 0 ? 1.15 : 1);
    }
    // First sighting adds the quest by itself.
    if (out && !sightingShown && log.status('turkey') === 'none' && turkeys.some(t => Math.hypot(p.x - t.x, p.z - t.z) < 40)) {
      sightingShown = true; log.accept('turkey');
      toast(`🦃 遠處有兩隻火雞在散步！站在 5 公尺外，${isMobile() ? '點右下角的「拍照」' : '按 E'} 拍照`, 4200);
    }
  }

  function photoTarget(p) {
    if (!turkeysOut || log.status('turkey') === 'done') return null;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; dir.normalize();
    let best = null;
    for (const t of turkeys) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > TURKEY_MAX) continue;
      const cos = (dx * dir.x + dz * dir.z) / (d || 1);
      if (cos < Math.cos(.6) && d > 2) continue;
      if (!best || d < best.d) best = { t, d };
    }
    return best;
  }
  function takePhoto(p) {
    const hit = photoTarget(p); if (!hit) return false;
    if (log.status('turkey') === 'none') log.accept('turkey');
    if (hit.d < TURKEY_MIN) { toast('太近了！退到 5 公尺外再拍，別打擾牠們', 2400); return true; }
    const now = performance.now();
    if (now - photoAt < 2000) { toast('換個角度，等一下再拍', 1400); return true; }
    photoAt = now;
    flash.style.transition = 'none'; flash.style.opacity = '.85'; requestAnimationFrame(() => { flash.style.transition = 'opacity .45s'; flash.style.opacity = '0'; });
    const n = (log.data('turkey').photos ?? 0) + 1; log.setData('turkey', { photos: n });
    if (n >= TURKEY_PHOTOS) { log.complete('turkey'); if (guidedBy('turkey')) guide.clear(); toast(`📷 拍到第 ${n} 張！任務完成：火雞觀察`, 3200); }
    else toast(`📷 拍到了！火雞照片 ${n}／${TURKEY_PHOTOS}`, 2200);
    return true;
  }

  function nearestNpc(p) {
    let best = null;
    for (const n of npcs) {
      if (!n.root.visible) continue;
      const d = Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
      if (d < 2.8 && Math.abs(p.y - n.pos.y) < 1.8 && (!best || d < best.d)) best = { n, d };
    }
    return best?.n ?? null;
  }

  function update(dt, p, mode) {
    clock += dt;
    updateFreshman(dt, p, mode);
    for (const n of npcs) stepNpc(n, dt, p);
    updateTour(p);
    updateTurkeys(dt, p, mode);
    checkMystery();
    lastPlayer = { x: p.x, z: p.z };
  }

  // ---------------- quest log ----------------
  const qd = document.createElement('dialog'); qd.id = 'questDialog';
  qd.innerHTML = `<div class="quest-head"><h2>📋 任務</h2><button type="button" data-close style="padding:8px 14px;min-height:40px">✕</button></div><ul></ul>
    <div class="quest-foot"><span>角色皆為虛構；地點為模型示意。</span><button type="button" data-reset>重設任務進度</button></div>`;
  document.body.append(qd);
  qd.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'KeyJ') qd.close(); });
  qd.addEventListener('keyup', e => e.stopPropagation());
  qd.querySelector('[data-close]').onclick = () => qd.close();
  qd.querySelector('[data-reset]').onclick = () => {
    if (!confirm('要重設所有任務進度嗎？（不影響湖邊紙條與抽水站門禁）')) return;
    log.reset(); trail.clear(); fresh.data = {}; syncFreshman(); sightingShown = false; if (guide.current()?.owner) guide.clear(); renderLog();
  };
  const CHIP = { none: ['未接', ''], active: ['進行中', 'active'], done: ['完成', 'done'] };
  function progressText(q) {
    if (q.id === 'turkey' && q.status !== 'none') return `照片 ${log.data('turkey').photos ?? 0}／${TURKEY_PHOTOS}`;
    if (q.id === 'mystery' && q.status === 'active' && q.step === 0) { const c = lakeGarage.clues(); return `紙條 ${c.found.length}／${c.total}`; }
    if (q.id === 'tour' && q.status === 'active') return `已集章 ${q.step}／${TOUR_STOPS.length}`;
    return '';
  }
  function hintFor(q) {
    if (q.status !== 'none') return q.objective;
    return q.id === 'freshman' ? '大門口好像有人在找路……' : q.id === 'tour' ? '歸燕食巢門口有位學姐在發導覽卡。' : q.id === 'mystery' ? '圖資大樓前有位校史社同學。' : '聽說白天會有火雞出現在草地上。';
  }
  function renderLog() {
    const ul = qd.querySelector('ul'); ul.innerHTML = '';
    for (const q of log.list()) {
      const li = document.createElement('li'), [chip, cls] = CHIP[q.status], prog = progressText(q);
      li.innerHTML = `<div class="q-title">${q.title}<span class="q-chip ${cls}">${chip}</span></div><div class="q-sum"></div><div class="q-obj"></div>`;
      li.querySelector('.q-sum').textContent = q.summary;
      li.querySelector('.q-obj').textContent = (q.status === 'done' ? '✓ 已完成' : '▸ ' + hintFor(q)) + (prog ? `（${prog}）` : '');
      if (q.status !== 'done' && pointFor(q.id) && !(q.id === 'turkey' && !turkeysOut && q.status === 'none')) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = '🧭 導引';
        b.onclick = () => { qd.close(); guideTo(q.id); }; li.append(b);
      }
      ul.append(li);
    }
  }
  function openLog() { clearInput(); renderLog(); qd.showModal(); }

  return {
    log, npcs, turkeys, update, openLog,
    dialogOpen: () => dlg.open || qd.open,
    // E / action button: talk to a nearby NPC, or photograph the turkeys. Returns true if handled.
    interact(p, mode) {
      if (mode !== 'walk') return false;
      const n = nearestNpc(p); if (n) { talk[n.id](); return true; }
      return takePhoto(p);
    },
    actionLabel(p, mode) { if (mode !== 'walk') return null; if (nearestNpc(p)) return '對話'; return photoTarget(p) ? '拍照' : null; },
    prompt(p, mode, action) {
      if (mode !== 'walk') return null;
      const n = nearestNpc(p); if (n) return `靠近 <strong>${n.name}</strong>，${action} 對話`;
      const t = photoTarget(p); if (t) return t.d < TURKEY_MIN ? '🦃 離火雞太近了，退到 5 公尺外再拍' : `🦃 火雞在 ${t.d.toFixed(0)} m 外，${action} 拍照`;
      return null;
    },
    blocked(x, z, r, y) {
      for (const n of npcs) if (n.root.visible && n.mode !== 'follow' && Math.abs(y - n.pos.y) < 1.6 && Math.hypot(x - n.pos.x, z - n.pos.z) < r + .3) return true;
      return false;
    },
    say, talk, guideTo, pointFor,
  };
}

export { QUESTS, questById };
