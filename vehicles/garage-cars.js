// Zhili B1 underground garage random parked & drivable cars (user 2026-11-29).
// Spawns a randomized mix of recent popular cars (SUVs, EV sedans, crossovers) and 2-3 sports cars
// inside the B1 parking stalls on each load; players can press E nearby to enter and drive anywhere.

const POPULAR_MODELS = [
  { id: 'suv', label: '現代休旅 SUV', style: 'suv', len: 4.55, wid: 1.84, h: 1.66, topSpeed: 17.5, accel: 9.5, colors: [0xf1f3f5, 0x8e969e, 0x2c343d, 0x5c6858, 0x3b5268] },
  { id: 'ev', label: '純電房車 EV', style: 'sedan', len: 4.65, wid: 1.85, h: 1.44, topSpeed: 20.0, accel: 12.0, colors: [0xf5f6f8, 0x394452, 0x1e2530, 0x2a4d7a, 0xa82a2a] },
  { id: 'cross', label: '都會跨界休旅', style: 'crossover', len: 4.40, wid: 1.80, h: 1.58, topSpeed: 16.5, accel: 9.0, colors: [0xe8eaed, 0x5b636b, 0x9b2d30, 0x3f6478, 0xc9b99b] },
  { id: 'sedan', label: '油電中型房車', style: 'sedan', len: 4.60, wid: 1.79, h: 1.45, topSpeed: 17.0, accel: 9.5, colors: [0xdfe3e8, 0x252a30, 0x6c757d, 0x2f4359, 0x8c7b6b] },
];

const SPORTS_MODELS = [
  { id: 'gt', label: '雙門跑車 GT', style: 'sports', len: 4.50, wid: 1.90, h: 1.28, topSpeed: 24.5, accel: 15.5, colors: [0xd62828, 0xf2b705, 0x1f6feb, 0xf2f4f8] },
  { id: 'coupe', label: '寬體性能跑車', style: 'sports', len: 4.58, wid: 1.92, h: 1.30, topSpeed: 25.0, accel: 16.0, colors: [0xe85d04, 0x0b5ed7, 0xc1121f, 0x2b2d42] },
  { id: 'super', label: '中置超跑', style: 'supercar', len: 4.55, wid: 1.96, h: 1.18, topSpeed: 26.5, accel: 17.5, colors: [0x6cc24a, 0xffc300, 0xd90429, 0x00a8e8] },
];

function buildCarMesh(THREE, spec, colorHex) {
  const g = new THREE.Group();
  const L = spec.len, W = spec.wid, H = spec.h;
  const paint = new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.45, roughness: 0.28 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2b36, metalness: 0.25, roughness: 0.12, transparent: true, opacity: 0.78 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8cfd6, metalness: 0.75, roughness: 0.25 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, emissive: 0xfff2cc, emissiveIntensity: 0.4, roughness: 0.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xc91c1c, emissiveIntensity: 0.45, roughness: 0.25 });

  const box = (w, h, d, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // Forward direction is -Z (matches player/scooter heading convention in index.html).
  const wheelR = spec.style === 'suv' || spec.style === 'crossover' ? 0.36 : 0.33;
  const wheelW = spec.style === 'sports' || spec.style === 'supercar' ? 0.27 : 0.23;
  const clearance = spec.style === 'supercar' ? 0.14 : spec.style === 'sports' ? 0.17 : spec.style === 'suv' ? 0.25 : 0.20;
  const bodyH = spec.style === 'supercar' ? 0.44 : spec.style === 'sports' ? 0.48 : spec.style === 'suv' ? 0.62 : 0.54;
  const bodyY = clearance + bodyH / 2;

  // Lower chassis / rocker skirt
  box(W * 0.96, 0.12, L * 0.96, darkTrim, 0, clearance + 0.04, 0);
  // Main lower body
  box(W, bodyH, L * 0.94, paint, 0, bodyY, 0);
  // Front bumper & grille
  box(W * 0.94, bodyH * 0.68, 0.18, paint, 0, clearance + bodyH * 0.38, -L * 0.47);
  box(W * 0.56, bodyH * 0.34, 0.08, darkTrim, 0, clearance + bodyH * 0.28, -L * 0.50);
  // Rear bumper & diffuser
  box(W * 0.94, bodyH * 0.72, 0.18, paint, 0, clearance + bodyH * 0.38, L * 0.47);
  box(W * 0.64, 0.16, 0.10, darkTrim, 0, clearance + 0.10, L * 0.50);

  // Cabin greenhouse
  const cabTop = H;
  const cabBase = clearance + bodyH - 0.02;
  const cabH = Math.max(0.36, cabTop - cabBase);
  const cabW = W * (spec.style === 'supercar' ? 0.78 : spec.style === 'sports' ? 0.80 : 0.86);
  const cabL = L * (spec.style === 'suv' ? 0.58 : spec.style === 'crossover' ? 0.53 : spec.style === 'supercar' ? 0.44 : 0.49);
  const cabZ = spec.style === 'suv' ? 0.28 : spec.style === 'supercar' ? 0.08 : 0.22;

  // Roof & pillars
  box(cabW, 0.08, cabL * 0.86, paint, 0, cabTop - 0.04, cabZ);
  box(cabW * 0.98, cabH * 0.88, cabL * 0.90, glass, 0, cabBase + cabH * 0.44, cabZ);
  // Sloped windshield & rear glass accent
  box(cabW * 0.94, cabH * 0.92, 0.06, glass, 0, cabBase + cabH * 0.42, cabZ - cabL * 0.52, -0.48);
  if (spec.style === 'sedan' || spec.style === 'sports' || spec.style === 'supercar') {
    box(cabW * 0.92, cabH * 0.86, 0.06, glass, 0, cabBase + cabH * 0.40, cabZ + cabL * 0.52, 0.55);
  }
  // Roof rails on SUVs
  if (spec.style === 'suv' || spec.style === 'crossover') {
    for (const sx of [-1, 1]) box(0.05, 0.06, cabL * 0.82, darkTrim, sx * (cabW * 0.46), cabTop + 0.02, cabZ);
  }
  // Rear wing / spoiler on sports cars & supercars
  if (spec.style === 'sports' || spec.style === 'supercar') {
    const wingY = clearance + bodyH + (spec.style === 'supercar' ? 0.24 : 0.18);
    box(W * 0.88, 0.05, 0.26, darkTrim, 0, wingY, L * 0.43);
    for (const sx of [-1, 1]) box(0.06, wingY - (clearance + bodyH) + 0.04, 0.16, darkTrim, sx * W * 0.26, (wingY + clearance + bodyH) / 2, L * 0.43);
    // Hood scoop / side air vents
    box(W * 0.34, 0.04, 0.55, darkTrim, 0, clearance + bodyH + 0.01, -L * 0.24);
  }

  // Side mirrors
  for (const sx of [-1, 1]) {
    box(0.16, 0.10, 0.12, paint, sx * (W * 0.54), cabBase + 0.08, cabZ - cabL * 0.35);
  }

  // Headlights & taillights
  const hlY = clearance + bodyH * 0.62;
  const hlMeshes = [];
  for (const sx of [-1, 1]) {
    hlMeshes.push(box(W * 0.20, 0.10, 0.07, headMat, sx * W * 0.34, hlY, -L * 0.48));
    box(W * 0.22, 0.09, 0.07, tailMat, sx * W * 0.34, hlY + 0.03, L * 0.48);
  }
  if (spec.id === 'ev' || spec.style === 'supercar') {
    box(W * 0.72, 0.05, 0.06, tailMat, 0, hlY + 0.03, L * 0.485);
  }

  // 4 wheels (front wheels in pivots for steering)
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.60, wheelR * 0.60, wheelW + 0.02, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelZ = L * 0.31, wheelX = W * 0.47;
  const frontPivots = [], spinMeshes = [];
  for (const [isFront, wz] of [[true, -wheelZ], [false, wheelZ]]) {
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * wheelX, wheelR, wz);
      const wheel = new THREE.Group();
      wheel.add(new THREE.Mesh(wheelGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
      pivot.add(wheel);
      g.add(pivot);
      if (isFront) frontPivots.push(pivot);
      spinMeshes.push(wheel);
    }
  }

  g.userData = { headMat, frontPivots, spinMeshes, wheelR };
  return g;
}

function extractB1Stalls(zhiliInterior) {
  const b1 = zhiliInterior?.floors?.[0];
  const lines = b1?.stallLines || [];
  const t = zhiliInterior?.transform;
  if (!b1 || !t || lines.length < 4) return [];
  const toWorld = (x, y) => [t.a * x - t.b * y + t.tx, t.b * x + t.a * y + t.tz];
  const walls = b1.walls || [];
  const nearWall = (cx, cy) => walls.some(w => cx >= w[0] - 0.7 && cx <= w[2] + 0.7 && cy >= w[1] - 0.7 && cy <= w[3] + 0.7);
  const stalls = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const s = lines.slice(i, i + 4);
    const x0 = Math.min(...s.map(r => r[0])), x1 = Math.max(...s.map(r => r[2]));
    const y0 = Math.min(...s.map(r => r[1])), y1 = Math.max(...s.map(r => r[3]));
    const dx = x1 - x0, dy = y1 - y0;
    if (Math.max(dx, dy) < 4.2 || Math.min(dx, dy) < 2.0) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (nearWall(cx, cy)) continue;
    const [wx, wz] = toWorld(cx, cy);
    // Axis along the long dimension of the stall
    const [ax, az] = dx >= dy ? toWorld(cx + 1, cy) : toWorld(cx, cy + 1);
    const dirX = ax - wx, dirZ = az - wz;
    // Forward is -Z in local mesh space, so heading yaw aligns -Z with (dirX, dirZ)
    let yaw = Math.atan2(-dirX, -dirZ);
    if (Math.random() < 0.5) yaw += Math.PI;
    stalls.push({ x: wx, z: wz, yaw });
  }
  return stalls;
}

export function createGarageCars(THREE, parent, campus, terrain) {
  const data = campus.planInteriors?.[444867693] ?? campus.zhiliInterior;
  const building = [...(campus.places || []), ...(campus.buildings || [])].find(b => b.osm === 444867693);
  const group = new THREE.Group();
  group.name = 'zhili-b1-garage-cars';
  parent.add(group);
  const cars = [];
  if (!data || !building) {
    return { group, cars, nearest: () => null, blocked: () => false, stepCar: () => ({ dx: 0, dz: 0 }) };
  }
  const b1Y = terrain.platformHeight(building) + (data.floors[0]?.level ?? -3.6) + 0.08;
  const stalls = extractB1Stalls(data);
  // Fisher-Yates shuffle on every page load for random parking placement
  for (let i = stalls.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [stalls[i], stalls[j]] = [stalls[j], stalls[i]];
  }
  const sportsCount = Math.min(stalls.length, 2 + Math.floor(Math.random() * 2)); // 2 or 3 sports cars
  const totalCount = Math.min(stalls.length, 11 + Math.floor(Math.random() * 4)); // 11 to 14 cars total

  for (let i = 0; i < totalCount; i++) {
    const isSports = i < sportsCount;
    const pool = isSports ? SPORTS_MODELS : POPULAR_MODELS;
    const spec = pool[Math.floor(Math.random() * pool.length)];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const mesh = buildCarMesh(THREE, spec, color);
    const st = stalls[i];
    mesh.position.set(st.x, b1Y, st.z);
    mesh.rotation.y = st.yaw;
    group.add(mesh);
    cars.push({
      id: `car-${i + 1}`,
      label: spec.label,
      spec,
      mesh,
      x: st.x,
      y: b1Y,
      z: st.z,
      yaw: st.yaw,
      steer: 0,
    });
  }

  function nearest(x, z, y, maxDist = 4.0, exclude = null) {
    let best = null, bestD = maxDist;
    for (const c of cars) {
      if (c === exclude) continue;
      if (Math.abs(y - c.y) > 2.0) continue;
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < bestD) { best = c; bestD = d; }
    }
    return best;
  }

  // Oriented bounding-box collision against all parked cars (excluding the currently driven car).
  function blocked(x, z, r, y, exclude = null) {
    for (const c of cars) {
      if (c === exclude) continue;
      if (Math.abs(y - c.y) > 1.8) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const hw = c.spec.wid / 2 + r * 0.85;
      const hl = c.spec.len / 2 + r * 0.85;
      if (Math.abs(lx) < hw && Math.abs(lz) < hl) return true;
    }
    return false;
  }

  function stepCar(motion, dt, throttle, steerInput, car, onRoad, indoor) {
    const maxF = indoor ? 9.5 : (onRoad ? car.spec.topSpeed : Math.min(13.5, car.spec.topSpeed * 0.65));
    const maxR = -5.5;
    if (throttle > 0.05) {
      motion.speed = Math.min(maxF, motion.speed + car.spec.accel * throttle * dt);
    } else if (throttle < -0.05) {
      if (motion.speed > 0.4) motion.speed = Math.max(0, motion.speed + 18.0 * throttle * dt);
      else motion.speed = Math.max(maxR, motion.speed + 7.5 * throttle * dt);
    } else {
      const drag = Math.min(Math.abs(motion.speed), 5.5 * dt);
      motion.speed -= Math.sign(motion.speed) * drag;
    }
    if (Math.abs(motion.speed) > 0.15) {
      const dir = motion.speed >= 0 ? 1 : -1;
      const turnRate = 1.95 * Math.min(1, Math.abs(motion.speed) / 3.2);
      motion.heading -= steerInput * turnRate * dir * dt;
    }
    car.steer += (-steerInput * 0.42 - car.steer) * Math.min(1, dt * 10);
    for (const p of car.mesh.userData.frontPivots) p.rotation.y = car.steer;
    const spin = -(motion.speed * dt) / car.mesh.userData.wheelR;
    for (const w of car.mesh.userData.spinMeshes) w.rotation.x += spin;
    car.mesh.userData.headMat.emissiveIntensity = 1.4;
    return {
      dx: -Math.sin(motion.heading) * motion.speed * dt,
      dz: -Math.cos(motion.heading) * motion.speed * dt,
    };
  }

  return { group, cars, nearest, blocked, stepCar };
}
