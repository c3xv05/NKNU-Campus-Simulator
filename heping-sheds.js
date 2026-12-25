// 車棚 along the 和平一路 wall of the Heping campus (campuses/heping/campus.json sheds, user 2026-12-22).
// Only the outside: a solid roadside wall, posts on the campus side and a light roof (NLSC 2024
// orthophoto for the place and width; heights are model approximations). Used by heping.html and the drive.
export function addSheds(THREE, parent, sheds, { ox = 0, oz = 0, y = 0 } = {}) {
  const mat = c => new THREE.MeshLambertMaterial({ color: c });
  const M = { wall: mat(0xcfc7b8), base: mat(0xa89f91), roof: mat(0xe4ded2), rim: mat(0x9aa39c), post: mat(0x7d8783) };
  for (const s of sheds || []) {
    const [a, b, c, d] = s.ring, len = Math.hypot(b[0] - a[0], b[1] - a[1]), w = s.width, h = s.height;
    const g = new THREE.Group(); g.name = 'shed:' + s.name;
    g.position.set((a[0] + b[0]) / 2 - ox, y, (a[1] + b[1]) / 2 - oz);
    g.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);   // local x along the road
    const side = Math.sign((d[0] - a[0]) * -(b[1] - a[1]) + (d[1] - a[1]) * (b[0] - a[0])) || 1;   // local z of the campus side
    const box = (sx, sy, sz, x, yy, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); q.position.set(x, yy, z); g.add(q); return q; };
    box(len, 2.0, 0.2, 0, 1.0, side * 0.35, M.wall); box(len, 0.35, 0.26, 0, 0.17, side * 0.35, M.base);
    box(len, 0.14, w, 0, h, side * w / 2, M.roof);
    for (const z of [0.05, w - 0.05]) box(len, 0.26, 0.1, 0, h - 0.04, side * z, M.rim);
    const n = Math.max(2, Math.round(len / 5));
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + 0.2 + (len - 0.4) * i / n;
      box(0.14, h, 0.14, x, h / 2, side * (w - 0.4), M.post); box(0.14, h - 2, 0.14, x, 2 + (h - 2) / 2, side * 0.35, M.post);
    }
    parent.add(g);
  }
}
