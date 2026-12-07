// Yanchao quests (user 2026-12-07: 任務／導覽 + 解謎, a few fixed NPCs, Yanchao only).
// All NPCs are fictional (no real names, posts or likenesses); see docs/research/story-seeds.md.
// Pure data + state, no THREE/DOM, so tests/quests.mjs can run it in Node.
// Progress is kept in localStorage `nknu-quests-v1`.

export const QUEST_KEY = 'nknu-quests-v1';

// Campus tour stops, in walking order from 歸燕食巢. `place` must match campus.places[].name.
export const TOUR_STOPS = [
  { place: '詠絮樓', line: '這是詠絮樓，校園宿舍之一。從歸燕食巢走過來只要一下子。' },
  { place: '寰宇大樓', line: '寰宇大樓是教學大樓。它的一樓和致理大樓一樓、高斯大樓二樓一樣高，都接到下層廣場。' },
  { place: '高斯大樓', line: '高斯大樓的入口朝著外面的大路，門口南側的人行道上有候車棚。' },
  { place: '致理大樓', line: '致理大樓是教學及行政大樓。二樓的中央廣場可以走到化學系廣場，就是上層廣場。' },
  { place: '科技大樓', line: '最後一站：科技大樓，在校園北端。旁邊就是燕窩宿舍和操場。' },
];

export const TURKEY_PHOTOS = 3;

export const QUESTS = [
  {
    id: 'freshman', title: '新生問路', giver: 'freshman',
    summary: '迷路的新生小禾要去圖資大樓參加社團迎新。帶小禾從大門走到圖資大樓。',
    steps: ['帶小禾走到圖資大樓', '跟小禾說話'],
  },
  {
    id: 'tour', title: '學姐的校園導覽', giver: 'senior',
    summary: '若晴學姐給了一張導覽集章卡：依序走到 5 個地標蓋章。',
    steps: TOUR_STOPS.map((s, i) => `集章 ${i + 1}／${TOUR_STOPS.length}：走到${s.place}`),
  },
  {
    id: 'turkey', title: '火雞觀察', giver: null,
    summary: `兩隻火雞從後山散步到校園。在 5 公尺外替牠們拍 ${TURKEY_PHOTOS} 張照片；不追逐、不餵食。`,
    steps: [`遠距離拍下火雞（${TURKEY_PHOTOS} 張）`],
  },
  {
    id: 'mystery', title: '抽水站之謎', giver: 'historian',
    summary: '校史社的阿碩說，校園裡藏著四張紙條，拼起來就是碧茵湖邊抽水站的門禁密碼。',
    steps: ['找到四張紙條', '到湖邊抽水站輸入密碼'],
  },
];

export const questById = id => QUESTS.find(q => q.id === id) ?? null;

// storage: anything with getItem/setItem (localStorage, or a Map-backed stub in tests).
export function createQuestLog(storage = globalThis.localStorage) {
  let state = { quests: {} };
  try { const raw = JSON.parse(storage?.getItem(QUEST_KEY) || 'null'); if (raw && typeof raw.quests === 'object') state = raw; } catch {}
  const listeners = new Set();
  const save = () => { try { storage?.setItem(QUEST_KEY, JSON.stringify(state)); } catch {} listeners.forEach(f => f()); };
  const entry = id => state.quests[id];
  const api = {
    status: id => entry(id)?.status ?? 'none',            // none | active | done
    step: id => entry(id)?.step ?? 0,
    data: id => entry(id)?.data ?? {},
    accept(id) {
      if (!questById(id) || entry(id)) return false;
      state.quests[id] = { status: 'active', step: 0, data: {} }; save(); return true;
    },
    // Moves to the next step; finishing the last step completes the quest. Returns the new status.
    advance(id) {
      const q = questById(id), e = entry(id);
      if (!q || e?.status !== 'active') return api.status(id);
      e.step += 1;
      if (e.step >= q.steps.length) { e.step = q.steps.length; e.status = 'done'; }
      save(); return e.status;
    },
    setStep(id, step) {
      const q = questById(id), e = entry(id);
      if (!q || e?.status !== 'active') return;
      e.step = Math.max(0, Math.min(step, q.steps.length - 1)); save();
    },
    complete(id) { const e = entry(id); if (e && e.status === 'active') { e.status = 'done'; e.step = questById(id).steps.length; save(); } },
    setData(id, patch) { const e = entry(id); if (e) { e.data = { ...e.data, ...patch }; save(); } },
    objective(id) {
      const q = questById(id), e = entry(id);
      if (!q || !e) return null;
      return e.status === 'done' ? '已完成' : q.steps[Math.min(e.step, q.steps.length - 1)];
    },
    list: () => QUESTS.map(q => ({ ...q, status: api.status(q.id), step: api.step(q.id), objective: api.objective(q.id) })),
    reset() { state = { quests: {} }; save(); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  };
  return api;
}

// Freshman escort: the NPC walks the player's own breadcrumb trail (no path-finding needed; the
// player's positions are always walkable, stairs and floors included). Pure so tests can drive it.
export function createTrail({ spacing = .4, keep = 2.2, max = 400 } = {}) {
  const pts = [];
  return {
    points: pts,
    clear() { pts.length = 0; },
    push(p) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) >= spacing || Math.abs(p.y - last.y) > .5) pts.push({ x: p.x, y: p.y, z: p.z });
      if (pts.length > max) pts.splice(0, pts.length - max);
    },
    // Moves `pos` up to `step` metres along the trail, stopping `keep` metres (path length) short
    // of `head` (the player's current position; defaults to the newest point). Consumed points are
    // dropped. Returns the distance moved.
    follow(pos, step, head = null) {
      let moved = 0;
      for (;;) {
        if (!pts.length) return moved;
        let ahead = Math.hypot(pts[0].x - pos.x, pts[0].z - pos.z);
        for (let i = 1; i < pts.length; i++) ahead += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        if (head) { const l = pts[pts.length - 1]; ahead += Math.hypot(head.x - l.x, head.z - l.z); }
        const room = Math.min(step - moved, ahead - keep);
        if (room <= 1e-4) return moved;
        const t = pts[0], d = Math.hypot(t.x - pos.x, t.z - pos.z);
        if (d <= room) { pos.x = t.x; pos.y = t.y; pos.z = t.z; moved += d; pts.shift(); continue; }
        const k = room / d; pos.x += (t.x - pos.x) * k; pos.z += (t.z - pos.z) * k; pos.y += (t.y - pos.y) * k; moved += room;
        return moved;
      }
    },
  };
}
