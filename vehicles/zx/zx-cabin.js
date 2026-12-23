// ZX outside the Yanchao page (drive.html, heping.html): the same interface as a drive-cockpit.js cockpit, but the
// cabin is ZX's own model, so there is nothing extra to draw; plus the per-frame tick that page loops call.
import { createAvatar } from '../../avatar.js';
import { ZX_SEAT } from './zx-boarding.js';

export function createZxCabin(THREE, mesh) {
  const driver = createAvatar(THREE);   // seen through the glass or the open roof from outside
  driver.setSeated(true); driver.group.position.set(ZX_SEAT[0], -0.6, ZX_SEAT[2]); driver.backpack.visible = false; mesh.add(driver.group);
  mesh.userData.driver = driver.group;
  return {
    group: new THREE.Group(), own: true, trim: 'zx', mirrors: [],
    update() {}, dispose() { mesh.remove(driver.group); mesh.userData.driver = null; },
    renderMirrors(renderer, scene, { enabled = true } = {}) { if (enabled) mesh.userData.renderMirror(renderer, scene); },
  };
}

/** s: what the car is doing (see updateScreen in zx-car.js); road = off campus (long gears, 360 km/h dial). */
export function tickZx(mesh, s, dt, audio) {
  const u = mesh.userData;
  u.zx.engine.road = !!s.road;
  if (u.driver) u.driver.visible = !s.firstPerson;
  u.tickDoors(dt);
  u.updateScreen({ ...s, volume: audio.state.enabled ? audio.state.volume : 0 }, dt);
  if (audio.running && audio.state.enabled && !s.silent) u.updateSound(audio.bus, dt, s.firstPerson); else u.muteSound();
}

/** Fold or close the roof; returns the message to show. */
export function toggleZxRoof(mesh) {
  const u = mesh.userData;
  return u.setRoof(!u.zx.roofOn) ? 'ZX 車頂關上中…' : 'ZX 車頂收起中…';
}
