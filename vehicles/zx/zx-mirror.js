// Live rear-view mirror of the ZX: the scene behind the car, drawn small and only now and then so it stays
// light on older laptops. Used in first person only; the caller skips it at the lowest render quality.
const EVERY = 4;                 // one mirror image per this many frames
const SIZE = [320, 78], FOV = 15, FAR = 260;
export function createZxMirror(THREE, glass) {
  const target = new THREE.WebGLRenderTarget(SIZE[0], SIZE[1]);
  target.texture.colorSpace = THREE.SRGBColorSpace;
  // glTF uv has v downwards, and a mirror swaps left and right
  target.texture.repeat.set(-1, -1); target.texture.offset.set(1, 1);
  const cam = new THREE.PerspectiveCamera(FOV, SIZE[0] / SIZE[1], 0.3, FAR);
  const live = new THREE.MeshBasicMaterial({ map: target.texture, color: 0xd8dcde, toneMapped: false, name: 'ZX_mirror' });
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  let frame = 0;
  return {
    target, cam, count: 0,
    render(renderer, scene, car) {
      if (frame++ % EVERY) return false;
      car.updateWorldMatrix(true, false);
      cam.position.copy(from.set(0, 1.08, 0.9).applyMatrix4(car.matrixWorld));
      cam.lookAt(to.set(0, 0.85, 12).applyMatrix4(car.matrixWorld));
      const shown = car.visible, shadows = renderer.shadowMap.autoUpdate, before = renderer.getRenderTarget();
      car.visible = false; renderer.shadowMap.autoUpdate = false;   // own cabin out of the way, reuse last shadows
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.setRenderTarget(before);
      car.visible = shown; renderer.shadowMap.autoUpdate = shadows;
      if (!this.count++) glass.material = live;
      return true;
    },
  };
}
