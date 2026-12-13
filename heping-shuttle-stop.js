// Heping campus roundabout school-bus boarding card reader (left half) and alighting stop sign (right half).
import { HEPING_SHUTTLE_STOP } from './campus-link.js';

export function addHepingShuttleStop(THREE, scene, stop = HEPING_SHUTTLE_STOP) {
  const group = new THREE.Group();
  group.name = 'heping-roundabout-shuttle-stop';
  scene.add(group);

  const steel = new THREE.MeshStandardMaterial({ color: 0x6c797d, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x263f49, roughness: 0.8 });

  // Left half of roundabout: boarding card reader matching Gauss stop reader design.
  const r = stop.reader;
  const rAngle = Math.atan2(r.nx, r.nz);
  const addBox = (name, w, h, d, x, y, z, angle, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.name = name;
    m.position.set(x, y, z);
    m.rotation.y = angle;
    group.add(m);
    return m;
  };
  addBox('heping-boarding-card-reader-base', 0.4, 0.06, 0.4, r.x, 0.03, r.z, rAngle, steel);
  addBox('heping-boarding-card-reader-post', 0.12, 0.95, 0.12, r.x, 0.5, r.z, rAngle, steel);
  addBox('heping-boarding-card-reader', r.width, 0.5, r.depth, r.x, 1.1, r.z, rAngle, dark);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256; rCanvas.height = 384;
  const rCtx = rCanvas.getContext('2d');
  rCtx.fillStyle = '#123744'; rCtx.fillRect(0, 0, 256, 384);
  rCtx.fillStyle = '#f2df99'; rCtx.textAlign = 'center'; rCtx.font = 'bold 58px sans-serif';
  rCtx.fillText('上車', 128, 85); rCtx.fillText('刷卡', 128, 160);
  rCtx.strokeStyle = '#b6e8ed'; rCtx.lineWidth = 7; rCtx.strokeRect(61, 210, 134, 80);
  rCtx.fillStyle = '#6de4b2'; rCtx.fillRect(88, 330, 80, 14);
  const rTex = new THREE.CanvasTexture(rCanvas);
  rTex.colorSpace = THREE.SRGBColorSpace;
  const rScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.4), new THREE.MeshBasicMaterial({ map: rTex }));
  rScreen.name = 'heping-boarding-card-reader-screen';
  rScreen.rotation.y = rAngle;
  rScreen.position.set(r.x + r.nx * 0.155, 1.1, r.z + r.nz * 0.155);
  group.add(rScreen);

  // Right half of roundabout: alighting stop sign pole beside the drop-off walkway.
  const s = stop.alightingSign;
  const sAngle = Math.atan2(s.nx, s.nz);
  addBox('heping-alighting-sign-base', 0.36, 0.06, 0.36, s.x, 0.03, s.z, sAngle, steel);
  addBox('heping-alighting-sign-post', 0.09, 1.86, 0.09, s.x, 0.93, s.z, sAngle, steel);
  addBox('heping-alighting-sign-board', 0.62, 0.44, 0.06, s.x, 2.08, s.z, sAngle, dark);

  const sCanvas = document.createElement('canvas');
  sCanvas.width = 256; sCanvas.height = 180;
  const sCtx = sCanvas.getContext('2d');
  sCtx.fillStyle = '#234a54'; sCtx.fillRect(0, 0, 256, 180);
  sCtx.strokeStyle = '#d9d2c5'; sCtx.lineWidth = 8; sCtx.strokeRect(8, 8, 240, 164);
  sCtx.fillStyle = '#f2df99'; sCtx.textAlign = 'center'; sCtx.font = 'bold 46px sans-serif';
  sCtx.fillText('🚌 校車', 128, 76);
  sCtx.fillStyle = '#ffffff'; sCtx.font = 'bold 42px sans-serif';
  sCtx.fillText('下車處', 128, 138);
  const sTex = new THREE.CanvasTexture(sCanvas);
  sTex.colorSpace = THREE.SRGBColorSpace;
  const sMat = new THREE.MeshBasicMaterial({ map: sTex });
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.38), sMat);
    face.name = side > 0 ? 'heping-alighting-sign-front' : 'heping-alighting-sign-back';
    face.rotation.y = side > 0 ? sAngle : sAngle + Math.PI;
    face.position.set(s.x + s.nx * 0.035 * side, 2.08, s.z + s.nz * 0.035 * side);
    group.add(face);
  }

  const blocked = (x, z, radius = 0.35) =>
    Math.hypot(x - r.x, z - r.z) < 0.25 + radius ||
    Math.hypot(x - s.x, z - s.z) < 0.2 + radius;

  return { group, reader: r, alighting: stop.alighting, alightingSign: s, blocked };
}
