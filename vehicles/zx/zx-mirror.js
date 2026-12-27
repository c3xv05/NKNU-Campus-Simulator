// Live mirrors of the ZX (rear-view 2026-12-22, side mirrors 2026-12-25): the scene behind the car, drawn small and one
// mirror at a time so they stay light on older laptops. First person only; at the lowest render quality the caller
// passes enabled = false and the glass goes back to plain silver instead of freezing.
const EVERY = 2;                                  // one mirror image per this many frames, the three taking turns
const ORDER = ['C', 'L', 'C', 'R'];               // the rear-view mirror is watched most
// Views in the car frame (front is -Z, the driver on the left = -X). The side glass is slightly convex: a wide view,
// turned outward so that only a strip of the car's own flank shows on its inner edge.
const VIEWS = {
  C: { size: [320, 78], fov: 15, eye: [0, 1.08, 0.9], look: [0, 0.85, 12] },
  L: { size: [256, 140], fov: 17, eye: [-1.13, 0.86, -0.60], look: [-2.5, 0.42, 9.4] },
  R: { size: [256, 140], fov: 17, eye: [1.13, 0.86, -0.60], look: [2.5, 0.42, 9.4] },
};
const FAR = { C: 260, L: 180, R: 180 };
export function createZxMirrors(THREE, glasses) {
  const set = {};
  for (const [id, glass] of Object.entries(glasses)) {
    const v = VIEWS[id], target = new THREE.WebGLRenderTarget(...v.size);
    target.texture.colorSpace = THREE.SRGBColorSpace;
    // glTF uv has v downwards, and a mirror swaps left and right
    target.texture.repeat.set(-1, -1); target.texture.offset.set(1, 1);
    set[id] = { glass, plain: glass.material, target, eye: new THREE.Vector3(...v.eye), look: new THREE.Vector3(...v.look), count: 0,
      cam: new THREE.PerspectiveCamera(v.fov, v.size[0] / v.size[1], id === 'C' ? 0.3 : 0.05, FAR[id]),
      live: new THREE.MeshBasicMaterial({ map: target.texture, color: id === 'C' ? 0xd8dcde : 0xccd6dc, toneMapped: false, name: 'ZX_mirror' }) };
  }
  const at = new THREE.Vector3();
  let frame = 0, turn = 0, on = false;
  return {
    set,
    get count() { return Object.values(set).reduce((n, m) => n + m.count, 0); },
    /** parts: the car's children seen in the side mirrors ({ body, L, R }); everything else of the car is hidden. */
    render(renderer, scene, car, parts, enabled = true) {
      if (!enabled) {
        if (on) for (const m of Object.values(set)) m.glass.material = m.plain;
        on = false; return false;
      }
      on = true;
      if (frame++ % EVERY) return false;
      const id = ORDER[turn++ % ORDER.length], m = set[id];
      if (!m) return false;
      car.updateWorldMatrix(true, false);
      m.cam.position.copy(at.copy(m.eye).applyMatrix4(car.matrixWorld));
      m.cam.lookAt(at.copy(m.look).applyMatrix4(car.matrixWorld));
      const shown = car.visible, shadows = renderer.shadowMap.autoUpdate, before = renderer.getRenderTarget(), hidden = [];
      if (id === 'C') car.visible = false;        // own cabin out of the way
      else {
        const keep = new Set();
        for (const p of [parts.body, parts[id]]) for (let o = p; o && o !== car; o = o.parent) keep.add(o);
        const hide = o => { if (o.visible) { o.visible = false; hidden.push(o); } };
        const walk = o => { for (const c of o.children) if (!keep.has(c)) hide(c); else if (c !== parts.body && c !== parts[id]) walk(c); };
        walk(car); hide(m.glass);
      }
      renderer.shadowMap.autoUpdate = false;      // reuse the last shadows
      renderer.setRenderTarget(m.target);
      renderer.render(scene, m.cam);
      renderer.setRenderTarget(before);
      for (const o of hidden) o.visible = true;
      car.visible = shown; renderer.shadowMap.autoUpdate = shadows;
      m.count++; m.glass.material = m.live;
      return true;
    },
  };
}
