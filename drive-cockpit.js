// First-person driver cockpit for drive.html (user 2026-12-06):
// Attached to the camera when car.view === 'driver'. Provides distinct 3D interiors for:
// - Cars / SUVs / Vans / Supercars: rotating 3D steering wheel, live instrument cluster,
//   infotainment display, A-pillars, roof header, rearview & side mirrors, painted hood edge,
//   and animated windshield wipers in rain.
// - School bus: panoramic transit windshield, wide flatter bus wheel, transit switch console,
//   wide cabin mirror, and dual opposing wipers.
// - Scooter: open-air painted front fairing, turning handlebars with grips & brake levers,
//   stem mirrors, and digital scooter speedometer pod.

export function createCockpit(THREE, spec, colorHex = 0x5c6f78) {
  const group = new THREE.Group();
  group.name = 'driver-cockpit';
  group.visible = false;

  const isBus = !!spec.bus;
  const isScooter = !!spec.scooter;
  const paintColor = new THREE.Color(colorHex);

  // Materials (unlit/lambert mix so cockpit stays readable at day & night without external lights washing it out)
  const matDash = new THREE.MeshLambertMaterial({ color: 0x26292e });
  const matDashTop = new THREE.MeshLambertMaterial({ color: 0x1d2024 });
  const matTrim = new THREE.MeshLambertMaterial({ color: 0x6c737c });
  const matLeather = new THREE.MeshLambertMaterial({ color: 0x1c1e22 });
  const matPillar = new THREE.MeshLambertMaterial({ color: 0xc9c4ba });
  const matRoof = new THREE.MeshLambertMaterial({ color: 0xbcb7ad });
  const matMirrorFrame = new THREE.MeshLambertMaterial({ color: 0x181a1d });
  const matMirrorGlass = new THREE.MeshBasicMaterial({ color: 0x6f8496 });
  const matRubber = new THREE.MeshLambertMaterial({ color: 0x151719 });
  const matChrome = new THREE.MeshLambertMaterial({ color: 0xb8c0c8 });
  const matPaint = new THREE.MeshLambertMaterial({ color: paintColor });
  const matRedMark = new THREE.MeshBasicMaterial({ color: 0xd9483b });

  // Soft interior fill light attached to cockpit so steering wheel & dashboard have 3D shading even at night
  const cabinLight = new THREE.PointLight(0xfff4e2, 0.7, 3.2);
  cabinLight.position.set(0.1, 0.16, -0.12);
  group.add(cabinLight);

  // Live canvas instrument cluster
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 320;
  clusterCanvas.height = 128;
  const clusterCtx = clusterCanvas.getContext('2d');
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const matCluster = new THREE.MeshBasicMaterial({ map: clusterTex });

  // Center infotainment screen (cars & bus)
  let infoCanvas = null, infoCtx = null, infoTex = null;
  let matInfo = null;
  if (!isScooter) {
    infoCanvas = document.createElement('canvas');
    infoCanvas.width = 256;
    infoCanvas.height = 144;
    infoCtx = infoCanvas.getContext('2d');
    infoTex = new THREE.CanvasTexture(infoCanvas);
    infoTex.colorSpace = THREE.SRGBColorSpace;
    matInfo = new THREE.MeshBasicMaterial({ map: infoTex });
  }

  let wheelPivot = null;
  let barPivot = null;
  const wipers = [];

  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

  if (isScooter) {
    // --- Scooter handlebar & fairing cockpit -------------------------------------------------
    barPivot = new THREE.Group();
    barPivot.position.set(0, -0.25, -0.48);
    group.add(barPivot);

    // Front painted fairing cowl + black inner dash
    const fairing = box(0.42, 0.15, 0.16, matPaint);
    fairing.position.set(0, -0.04, -0.10);
    fairing.rotation.x = 0.28;
    barPivot.add(fairing);

    const visor = box(0.30, 0.08, 0.04, matDashTop);
    visor.position.set(0, 0.045, -0.14);
    visor.rotation.x = -0.35;
    barPivot.add(visor);

    // Speedometer pod
    const pod = box(0.22, 0.10, 0.05, matDash);
    pod.position.set(0, 0.015, -0.05);
    pod.rotation.x = -0.52;
    barPivot.add(pod);

    const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.076), matCluster);
    dial.position.set(0, 0.022, -0.024);
    dial.rotation.x = -0.52;
    barPivot.add(dial);

    // Handlebars + rubber grips + brake levers
    const barGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.62, 10);
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, matDash);
    bar.position.set(0, -0.02, 0.0);
    barPivot.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.14, 10);
    gripGeo.rotateZ(Math.PI / 2);
    for (const sgn of [-1, 1]) {
      const grip = new THREE.Mesh(gripGeo, matRubber);
      grip.position.set(sgn * 0.28, -0.02, 0.025);
      grip.rotation.y = sgn * -0.18;
      barPivot.add(grip);

      const lever = box(0.11, 0.010, 0.016, matChrome);
      lever.position.set(sgn * 0.25, -0.022, -0.025);
      lever.rotation.y = sgn * -0.10;
      barPivot.add(lever);

      // Mirror stalk + head
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.17, 6), matChrome);
      stalk.position.set(sgn * 0.21, 0.08, -0.03);
      stalk.rotation.z = sgn * -0.32;
      barPivot.add(stalk);

      const mBack = box(0.115, 0.068, 0.016, matMirrorFrame);
      mBack.position.set(sgn * 0.26, 0.165, -0.03);
      mBack.rotation.y = sgn * -0.16;
      barPivot.add(mBack);

      const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.102, 0.056), matMirrorGlass);
      mGlass.position.set(sgn * 0.26, 0.165, -0.021);
      mGlass.rotation.y = sgn * -0.16;
      barPivot.add(mGlass);
    }
  } else {
    // --- Car or School Bus interior ----------------------------------------------------------
    const dashW = isBus ? 2.1 : 1.55;
    const dashY = isBus ? -0.33 : -0.29;
    const dashZ = isBus ? -0.72 : -0.68;

    // Dashboard base & top cowl
    const dashBase = box(dashW, 0.22, 0.44, matDash);
    dashBase.position.set(isBus ? 0.35 : 0.24, dashY, dashZ);
    group.add(dashBase);

    const dashTop = box(dashW, 0.03, 0.48, matDashTop);
    dashTop.position.set(isBus ? 0.35 : 0.24, dashY + 0.115, dashZ - 0.02);
    group.add(dashTop);

    // Subtle silver trim accent across dashboard
    const trim = box(dashW * 0.85, 0.012, 0.015, matTrim);
    trim.position.set(isBus ? 0.35 : 0.24, dashY + 0.04, dashZ + 0.225);
    group.add(trim);

    // Instrument cluster hood + live screen
    const hoodW = isBus ? 0.38 : 0.32;
    const hood = box(hoodW, 0.135, 0.18, matDashTop);
    hood.position.set(0, dashY + 0.145, dashZ + 0.06);
    group.add(hood);

    const clusterPlane = new THREE.Mesh(new THREE.PlaneGeometry(hoodW - 0.03, 0.105), matCluster);
    clusterPlane.position.set(0, dashY + 0.14, dashZ + 0.155);
    clusterPlane.rotation.x = -0.18;
    group.add(clusterPlane);

    // Center infotainment / transit console screen (positioned clear of the bottom-right minimap)
    const infoX = isBus ? 0.33 : 0.29;
    const infoFrame = box(0.24, 0.145, 0.024, matMirrorFrame);
    infoFrame.position.set(infoX, dashY + 0.135, dashZ + 0.14);
    infoFrame.rotation.y = -0.22;
    group.add(infoFrame);

    const infoScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.215, 0.12), matInfo);
    infoScreen.position.set(infoX - 0.003, dashY + 0.135, dashZ + 0.154);
    infoScreen.rotation.y = -0.22;
    group.add(infoScreen);

    if (isBus) {
      // Transit console indicator buttons (door / PA / hazard)
      const btnCols = [0x3ca36b, 0x3a82c4, 0xd94b3d, 0xd8a836];
      btnCols.forEach((col, idx) => {
        const b = box(0.026, 0.020, 0.014, new THREE.MeshBasicMaterial({ color: col }));
        b.position.set(0.22 + idx * 0.036, dashY + 0.04, dashZ + 0.225);
        group.add(b);
      });
    } else {
      // Painted hood edge peeking just beyond the windshield base
      const hoodEdge = box(1.25, 0.03, 0.45, matPaint);
      hoodEdge.position.set(0.22, dashY + 0.055, -1.18);
      hoodEdge.rotation.x = 0.06;
      group.add(hoodEdge);
    }

    // Steering column
    const colLen = isBus ? 0.32 : 0.24;
    const colGeo = new THREE.CylinderGeometry(0.036, 0.044, colLen, 10);
    colGeo.rotateX(Math.PI / 2);
    const column = new THREE.Mesh(colGeo, matDashTop);
    column.position.set(0, dashY + 0.065, dashZ + 0.20);
    column.rotation.x = isBus ? 0.56 : 0.30;
    group.add(column);

    // Turn signal & wiper stalks behind the steering wheel
    for (const sgn of [-1, 1]) {
      const stalk = box(0.11, 0.011, 0.012, matDashTop);
      stalk.position.set(sgn * 0.085, dashY + 0.085, dashZ + 0.22);
      stalk.rotation.z = sgn * 0.16;
      group.add(stalk);
    }

    // Rotating 3D steering wheel
    wheelPivot = new THREE.Group();
    wheelPivot.position.set(0, isBus ? -0.245 : -0.215, isBus ? -0.46 : -0.43);
    wheelPivot.rotation.x = isBus ? 0.56 : 0.30;
    group.add(wheelPivot);

    const rimR = isBus ? 0.178 : 0.146;
    const rimT = isBus ? 0.016 : 0.015;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, rimT, 12, 36), matLeather);
    wheelPivot.add(rim);

    // Top 12-o'clock reference marker so steering wheel rotation is immediately clear
    const topMark = box(0.016, rimT * 2.2, rimT * 2.2, matRedMark);
    topMark.position.set(0, rimR, 0);
    wheelPivot.add(topMark);

    // Center hub + emblem ring
    const hubGeo = new THREE.CylinderGeometry(0.046, 0.050, 0.028, 18);
    hubGeo.rotateX(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, matDash);
    wheelPivot.add(hub);

    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.003, 8, 20), matChrome);
    emblem.position.set(0, 0, 0.016);
    wheelPivot.add(emblem);

    // Three spokes (left, right, bottom)
    const spokeL = box(rimR - 0.03, 0.024, 0.016, matTrim);
    spokeL.position.set(-(rimR + 0.02) * 0.5, -0.008, -0.004);
    spokeL.rotation.z = 0.08;
    wheelPivot.add(spokeL);

    const spokeR = box(rimR - 0.03, 0.024, 0.016, matTrim);
    spokeR.position.set((rimR + 0.02) * 0.5, -0.008, -0.004);
    spokeR.rotation.z = -0.08;
    wheelPivot.add(spokeR);

    const spokeB = box(0.032, rimR - 0.03, 0.016, matTrim);
    spokeB.position.set(0, -(rimR + 0.02) * 0.5, -0.004);
    wheelPivot.add(spokeB);

    // A-pillars & roof header
    const leftX = isBus ? -0.62 : -0.49;
    const rightX = isBus ? 1.15 : 0.86;
    const roofY = isBus ? 0.34 : 0.295;
    const pillarH = roofY - (dashY + 0.08);
    for (const [px, tiltZ] of [[leftX, -0.14], [rightX, 0.14]]) {
      const pillar = box(0.052, pillarH + 0.12, 0.065, matPillar);
      pillar.position.set(px, (roofY + dashY + 0.10) * 0.5, -0.58);
      pillar.rotation.z = tiltZ;
      pillar.rotation.x = isBus ? -0.12 : -0.34;
      group.add(pillar);
    }

    const header = box(rightX - leftX + 0.25, 0.065, 0.14, matRoof);
    header.position.set((leftX + rightX) * 0.5, roofY + 0.01, -0.48);
    group.add(header);

    // Interior rearview mirror
    const mirX = isBus ? 0.28 : 0.24;
    const mirY = roofY - 0.085;
    const mirW = isBus ? 0.26 : 0.19;
    const mirStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.075, 6), matMirrorFrame);
    mirStalk.position.set(mirX, mirY + 0.045, -0.50);
    group.add(mirStalk);

    const mirBody = box(mirW, 0.056, 0.020, matMirrorFrame);
    mirBody.position.set(mirX, mirY, -0.48);
    mirBody.rotation.y = -0.12;
    group.add(mirBody);

    const mirGlass = new THREE.Mesh(new THREE.PlaneGeometry(mirW - 0.014, 0.044), matMirrorGlass);
    mirGlass.position.set(mirX - 0.001, mirY, -0.469);
    mirGlass.rotation.y = -0.12;
    group.add(mirGlass);

    // Left exterior side mirror visible beside left A-pillar
    const sideBack = box(0.11, 0.07, 0.03, matPaint);
    sideBack.position.set(leftX - 0.11, dashY + 0.17, -0.72);
    sideBack.rotation.y = 0.22;
    group.add(sideBack);
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.056), matMirrorGlass);
    sideGlass.position.set(leftX - 0.106, dashY + 0.17, -0.703);
    sideGlass.rotation.y = 0.22;
    group.add(sideGlass);

    // Windshield wipers (pivoted at windshield base, animate when raining)
    const wiperRoots = isBus ? [-0.36, 0.58] : [-0.32, 0.12];
    wiperRoots.forEach((wx, idx) => {
      const piv = new THREE.Group();
      piv.position.set(wx, dashY + 0.14, -0.76);
      const armLen = isBus ? 0.48 : 0.42;
      const arm = box(armLen, 0.013, 0.012, matRubber);
      arm.position.set((isBus && idx === 1 ? -1 : 1) * armLen * 0.5, 0.008, 0);
      piv.add(arm);
      const blade = box(armLen * 0.65, 0.009, 0.016, matRubber);
      blade.position.set((isBus && idx === 1 ? -1 : 1) * armLen * 0.68, 0.014, 0);
      piv.add(blade);
      group.add(piv);
      wipers.push({ piv, dir: isBus && idx === 1 ? -1 : 1 });
    });
  }

  let wiperPhase = 0;
  let lastDraw = 0;
  let lastKey = '';

  function drawDisplays(kmh, limit, autopilot, gear, roadName, night) {
    const key = `${kmh}|${limit}|${autopilot ? 1 : 0}|${gear}|${roadName}|${night ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    // Instrument cluster
    const g = clusterCtx, w = clusterCanvas.width, h = clusterCanvas.height;
    g.fillStyle = night ? '#0b1016' : '#12171d';
    g.fillRect(0, 0, w, h);

    // Left RPM arc
    const rpmFrac = Math.min(1, 0.14 + ((kmh % 32) / 32) * 0.55 + (kmh / 130) * 0.32);
    const drawGauge = (cx, cy, r, frac, color, label) => {
      g.strokeStyle = '#2a333d'; g.lineWidth = 8;
      g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22); g.stroke();
      g.strokeStyle = color; g.lineWidth = 8;
      g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * frac)); g.stroke();
      g.fillStyle = '#9aa8b6'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center';
      g.fillText(label, cx, cy + 28);
    };
    drawGauge(66, 68, 42, rpmFrac, '#5ec2ff', 'RPM');
    const spdFrac = Math.min(1, kmh / 140);
    const over = limit && kmh > limit + 5;
    drawGauge(254, 68, 42, spdFrac, over ? '#ff5b4d' : '#52e09b', 'KM/H');

    // Center digital speed + gear + autopilot badge
    g.fillStyle = over ? '#ff6b5d' : '#f4f7fa';
    g.font = 'bold 46px ui-monospace, SFMono-Regular, monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(kmh), w / 2, 58);

    g.fillStyle = '#8fa0b0';
    g.font = 'bold 14px sans-serif';
    g.fillText(`檔位 ${gear}`, w / 2, 96);

    if (autopilot) {
      g.fillStyle = '#2a6f52';
      g.fillRect(w / 2 - 36, 10, 72, 20);
      g.fillStyle = '#eafff3';
      g.font = 'bold 12px sans-serif';
      g.fillText('AUTO', w / 2, 21);
    }
    clusterTex.needsUpdate = true;

    // Infotainment navigation screen
    if (infoCtx) {
      const ig = infoCtx, iw = infoCanvas.width, ih = infoCanvas.height;
      ig.fillStyle = night ? '#111820' : '#1b2630';
      ig.fillRect(0, 0, iw, ih);
      // Stylized road corridor
      ig.fillStyle = '#2d3b46';
      ig.beginPath();
      ig.moveTo(iw * 0.36, ih); ig.lineTo(iw * 0.64, ih);
      ig.lineTo(iw * 0.55, 42); ig.lineTo(iw * 0.45, 42);
      ig.closePath(); ig.fill();
      ig.strokeStyle = '#62d99b'; ig.lineWidth = 4;
      ig.beginPath(); ig.moveTo(iw * 0.5, ih - 8); ig.lineTo(iw * 0.5, 52); ig.stroke();
      // Header bar with road name & speed limit
      ig.fillStyle = '#0f161c';
      ig.fillRect(0, 0, iw, 36);
      ig.fillStyle = '#edf2f7';
      ig.font = 'bold 16px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
      ig.textAlign = 'left'; ig.textBaseline = 'middle';
      ig.fillText((roadName || '導航中').slice(0, 10), 12, 18);
      if (limit) {
        ig.beginPath(); ig.arc(iw - 22, 18, 13, 0, Math.PI * 2);
        ig.fillStyle = '#ffffff'; ig.fill();
        ig.lineWidth = 3; ig.strokeStyle = '#d9382e'; ig.stroke();
        ig.fillStyle = '#181c20'; ig.font = 'bold 12px sans-serif'; ig.textAlign = 'center';
        ig.fillText(String(limit), iw - 22, 19);
      }
      infoTex.needsUpdate = true;
    }
  }

  function update({ steer = 0, kmh = 0, limit = 0, autopilot = false, gear = 'D', roadName = '', rain = false, night = false, dt = 0.016 }) {
    // Rotate steering wheel or scooter handlebars
    if (wheelPivot) wheelPivot.rotation.z = steer * 2.5;
    if (barPivot) barPivot.rotation.y = steer * 0.72;

    // Animate windshield wipers smoothly during rain, park cleanly when dry
    if (wipers.length) {
      if (rain) {
        wiperPhase = (wiperPhase + dt * 3.4) % (Math.PI * 2);
        const sweep = (1 - Math.cos(wiperPhase)) * 0.5 * 1.12;
        for (const w of wipers) w.piv.rotation.z = w.dir * sweep;
      } else {
        for (const w of wipers) w.piv.rotation.z += (0 - w.piv.rotation.z) * Math.min(1, dt * 6);
        wiperPhase = 0;
      }
    }

    // Adjust interior fill light & mirror tint for night/day
    cabinLight.intensity = night ? 0.85 : 0.55;
    matMirrorGlass.color.setHex(night ? 0x263240 : 0x7a92a4);

    lastDraw += dt;
    if (lastDraw >= 0.08) {
      lastDraw = 0;
      drawDisplays(Math.round(kmh), limit, autopilot, gear, roadName, night);
    }
  }

  function dispose() {
    clusterTex.dispose();
    if (infoTex) infoTex.dispose();
    group.traverse(o => {
      if (o.isMesh) {
        o.geometry.dispose();
        if (o.material) o.material.dispose();
      }
    });
  }

  return { group, update, dispose };
}
