// ZX scissor doors and get-in / get-out (user 2026-12-13):
//  - near the car press E: the driver's scissor door lifts by itself in 1.2 s
//  - the view switches to third person and the character walks to the door and steps into the seat
//  - no seatbelt action; the door closes again before driving starts
// Getting out (E or R while stopped) plays it backwards. The door motion itself lives on the car mesh
// (vehicles/zx/zx-car.js setDoor / tickDoors); this module drives the character and the camera mode.

export const ZX_DOOR_SECONDS = 1.2;
const STEP_SECONDS = 1.1;
// car frame (front is -Z, driver on the left = -X)
const DOOR_POINT = [-1.55, 0, 0.05];
export const ZX_SEAT = [-0.40, 0, 0.32];

export function createZxBoarding(THREE, ctx) {
  // ctx: { player, avatar, groundAt, enterCar, exitCar, isFirstPerson, setFirstPerson, showToast, motion }
  let job = null;
  const v = new THREE.Vector3();
  const local = (car, p) => { car.mesh.updateMatrixWorld(true); return car.mesh.localToWorld(v.set(p[0], 0, p[2]).clone()); };
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  const angleLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

  function begin(car, dir) {
    if (job || !car?.mesh.userData.setDoor) return false;
    const wasFirst = ctx.isFirstPerson();
    if (wasFirst) ctx.setFirstPerson(false);
    job = { car, dir, t: 0, wasFirst, entered: false, exited: false };
    car.mesh.userData.setDoor('L', 1);
    if (dir === 'in') {
      job.from = ctx.player.position.clone();
      job.door = local(car, DOOR_POINT);
      job.door.y = ctx.groundAt(job.door.x, job.door.z);
      job.seat = local(car, ZX_SEAT);
      job.seat.y = car.y;
      job.fromYaw = ctx.player.rotation.y;
    }
    return true;
  }

  // returns true while the sequence owns the player (no walking or driving input)
  function update(dt) {
    if (!job) return false;
    const { car } = job;
    job.t += dt;
    const t = job.t, P = ctx.player.position, A = ZX_DOOR_SECONDS, B = A + STEP_SECONDS;
    if (job.dir === 'in') {
      if (t < A) {                      // walk to the open door while it lifts
        const k = ease(t / A), prev = P.clone();
        P.lerpVectors(job.from, job.door, k);
        const mv = P.clone().sub(prev);
        if (mv.lengthSq() > 1e-6) ctx.player.rotation.y = Math.atan2(-mv.x, -mv.z);
        ctx.avatar.update(dt, mv.length() / Math.max(dt, 1e-3));
      } else if (t < B) {               // step over the sill and sit down, turning to face forward
        const k = ease((t - A) / STEP_SECONDS);
        P.lerpVectors(job.door, job.seat, k);
        ctx.player.rotation.y = angleLerp(ctx.player.rotation.y, car.yaw, Math.min(1, dt * 8));
        ctx.avatar.setSeated(k > 0.45);
        ctx.avatar.update(dt, 0);
      } else if (!job.entered) {
        job.entered = true;
        car.mesh.userData.setDoor('L', 0);
        ctx.enterCar(car);             // player moves to the car centre; the seated avatar is offset to the seat
      } else if (t >= B + A) {          // door closed: hand over
        if (job.wasFirst) ctx.setFirstPerson(true);
        job = null;
        return false;
      }
      return true;
    }
    // out
    if (t < A) return true;             // door lifts, still seated
    if (!job.exited) {
      job.exited = true;
      job.seat = local(car, ZX_SEAT); job.seat.y = car.y;
      job.door = local(car, DOOR_POINT);
      ctx.exitCar();
      job.door.y = ctx.groundAt(job.door.x, job.door.z);
      ctx.player.position.copy(job.seat);
      ctx.player.rotation.y = car.yaw;
      ctx.avatar.setSeated(true);
    }
    if (t < B) {
      const k = ease((t - A) / STEP_SECONDS);
      P.lerpVectors(job.seat, job.door, k);
      ctx.avatar.setSeated(k < 0.5);
      ctx.player.rotation.y = angleLerp(ctx.player.rotation.y, car.yaw + Math.PI / 2, Math.min(1, dt * 5));
      ctx.avatar.update(dt, k > 0.5 ? 1.5 : 0);
      return true;
    }
    car.mesh.userData.setDoor('L', 0);   // door closes behind the character, who is free to walk
    ctx.avatar.setSeated(false);
    if (job.wasFirst) ctx.setFirstPerson(true);
    job = null;
    return false;
  }

  return {
    enter: car => begin(car, 'in'),
    exit: car => {
      if (Math.abs(ctx.motion.speed) > 0.6) { ctx.showToast('請先停車再下車', 1400); return false; }
      ctx.motion.speed = 0;
      return begin(car, 'out');
    },
    busy: () => !!job,
    update,
  };
}
