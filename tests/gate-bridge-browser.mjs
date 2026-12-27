// The link road from the Yanchao gate (user 2026-12-25): the trees beside it stand on the ground, and the road
// crosses 面埔前溪 on a bridge before it turns right onto 深中路 (scripts/drive_gate_link.py BRIDGE / STREAM).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requireBrowser } from './browser-skip.mjs';
import { serveRepo } from './serve-repo.mjs';
const { chromium } = await requireBrowser(import.meta.url, 'gate-bridge-browser');
const base = 'http://127.0.0.1:8000/';
const read = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url)));
const gate = read('routes/yanchao-gate.json');

// --- data: the same bridge in every route ---------------------------------------------------------
for (const id of ['highway', 'highway-north', 'surface', 'surface-n10']) {
  const S = read(`routes/${id}/route.json`).samples, n = S.x.length, seq = [];
  let s = 0;
  for (let k = 0; k < 150; k++) {
    const i = id === 'highway-north' ? n - 1 - k : k, j = id === 'highway-north' ? i + 1 : i - 1;
    if (k) s += Math.hypot(S.x[i] - S.x[j], S.z[i] - S.z[j]);
    seq.push({ s, x: S.x[i], z: S.z[i], y: S.y[i], clr: S.y[i] - S.groundY[i] });
  }
  const deck = seq.filter(q => q.clr > 0.8), turn = seq.find(q => q.s > 505);
  assert(deck[0].s > 290 && deck[0].s < 315 && deck.at(-1).s > 455 && deck.at(-1).s < 480, `${id}: bridge ${deck[0].s}-${deck.at(-1).s}`);
  assert(deck.at(-1).s < turn.s - 25, `${id}: the bridge ends before the turn onto 深中路`);
  assert(Math.max(...deck.map(q => q.clr)) > 9, `${id}: the stream runs well below the deck`);
  const mid = seq.filter(q => q.s >= 345 && q.s <= 455);
  for (let k = 1; k < mid.length; k++) {
    const g = (mid[k].y - mid[k - 1].y) / (mid[k].s - mid[k - 1].s);
    assert(Math.abs(g + 0.025) < 0.002, `${id}: one even fall on the bridge (${g.toFixed(4)} at ${mid[k].s | 0})`);
  }
  for (let k = 2; k < seq.length; k++) {
    if (seq[k].s < 240 || seq[k].s > 520) continue;
    const g = i => (seq[i].y - seq[i - 1].y) / (seq[i].s - seq[i - 1].s);
    assert(Math.abs(g(k) - g(k - 1)) < 0.012, `${id}: no kink in the grade at ${seq[k].s | 0}`);
  }
}

// --- the page ---------------------------------------------------------------------------------------
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
try {
  await Promise.all([['highway', 'yanchao'], ['highway-north', 'heping']].map(async ([id, from]) => {
    const ctx = await browser.newContext({ viewport: { width: 500, height: 280 } });
    await serveRepo(ctx, base);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.stack));
    await page.goto(base + 'drive.html');
    await page.waitForSelector('#startActions a', { timeout: 60000 });
    await page.evaluate(([route, f]) => sessionStorage.setItem('nknu-drive-handoff', JSON.stringify({ route, vehicle: 'sedan', from: f, at: Date.now() })), [id, from]);
    await page.goto(base + 'drive.html?route=' + id);
    await page.waitForFunction('window.driveDebug && driveDebug.car && driveDebug.car.spec', null, { timeout: 60000 });
    await page.evaluate(north => { const d = driveDebug; d.setAutopilot(false, true); d.jumpTo(north ? d.route.length - 330 : 330); d.car.v = 0; }, id === 'highway-north');
    await page.waitForTimeout(6000);
    const out = await page.evaluate(async ([north, stream]) => {
      const T = await import('three'), d = driveDebug, W = d.world;
      let scene = d.car.mesh || d.car.model; while (scene.parent) scene = scene.parent;
      scene.updateMatrixWorld(true);
      const ground = [], forest = [], piers = [];
      scene.traverse(o => {
        if (o.isMesh && !o.isInstancedMesh && /terrain/.test(o.name)) ground.push(o);
        if (o.isInstancedMesh && o.name === 'gate-forest' && o.geometry.type === 'CylinderGeometry') forest.push(o);
        if (o.isInstancedMesh && /pier/.test(o.name)) piers.push(o);
      });
      const groundAt = (x, z) => new T.Raycaster(new T.Vector3(x, 200, z), new T.Vector3(0, -1, 0)).intersectObjects(ground, false)[0]?.point.y;
      const m = new T.Matrix4(), v = new T.Vector3(), gaps = [];
      for (const f of forest) for (let i = 0; i < f.count; i += 2) {
        f.getMatrixAt(i, m); m.premultiply(f.matrixWorld); v.set(0, -0.5, 0).applyMatrix4(m);
        const g = groundAt(v.x, v.z); if (g !== undefined) gaps.push([v.y - g, v.x - 0 + W.ox, v.z + W.oz]);
      }
      const s0 = north ? d.route.length - 404 : 404, q = d.route.frame(s0);
      const under = groundAt(q.x - W.ox, q.z - W.oz);
      let nPiers = 0; for (const p of piers) for (let i = 0; i < p.count; i++) { p.getMatrixAt(i, m); m.premultiply(p.matrixWorld); v.setFromMatrixPosition(m); if (Math.hypot(v.x + W.ox - q.x, v.z + W.oz - q.z) < 90) nPiers++; }
      const bed = stream.line.slice(1, -3).map(([x, z]) => (groundAt(x - W.ox, z - W.oz) ?? NaN));
      return { ground: ground.length, trees: gaps.length, worst: gaps.sort((a, b) => b[0] - a[0]).slice(0, 6), buried: gaps.at(-1), deck: q.y - under, nPiers, bed };
    }, [id === 'highway-north', gate.stream]);
    if (process.env.SHOW) console.log(id, JSON.stringify(out));
    assert(out.trees > 250, `${id}: ${out.trees} trees checked`);
    assert(out.worst[0][0] < 0, `${id}: a tree hangs ${out.worst[0][0].toFixed(2)} m above the ground at ${out.worst[0].slice(1).map(Math.round)}`);
    assert(out.buried[0] > -4, `${id}: no tree is buried (${out.buried})`);
    assert(out.deck > 9 && out.nPiers >= 4, `${id}: a deck on piers over the valley (${out.deck}, ${out.nPiers})`);
    await ctx.close();
  }));
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
console.log('gate-bridge-browser: ok');
