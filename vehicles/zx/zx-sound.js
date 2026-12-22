// ZX's own engine sound: a twin-turbo V8 (user 2026-12-22), generated in the browser, no audio files.
// Each loop is a whole number of engine cycles built cylinder by cylinder (exhaust pulses of two banks through
// fixed pipe resonances) at a few engine speeds, on and off throttle; playback blends and stretches them.
// Turbo whistle, blow-off valve, gear-change cut and overrun pops are added live.

// bank order over one 720 degree cycle: a flat-plane crank alternates sides, a cross-plane one does not (burble)
const FLAT = [0, 1, 0, 1, 0, 1, 0, 1], CROSS = [0, 1, 0, 0, 1, 0, 1, 1];
export const TUNES = {
  street: { name: '低沉街道', note: '厚實的隆隆聲，怠速有節奏，渦輪收斂', banks: CROSS, uneven: 0.20, rasp: 0.55, drive: 1.5, pops: 0.35, turbo: 0.6, loud: 0.92,
    body: [[78, 1.1, 1.5], [165, 1.6, 1.0], [370, 2.0, 0.55], [820, 2.0, 0.26], [1900, 1.4, 0.10]] },
  track: { name: '賽道平面曲軸', note: '低音仍厚，轉速拉高會變得緊實銳利', banks: FLAT, uneven: 0.13, rasp: 0.9, drive: 1.9, pops: 0.6, turbo: 0.9, loud: 1,
    body: [[92, 1.1, 1.25], [215, 1.8, 1.0], [480, 2.2, 0.75], [1050, 2.0, 0.42], [2300, 1.4, 0.18]] },
  wild: { name: '狂野直排', note: '最大聲、最粗糙，放炮和洩壓最明顯', banks: CROSS, uneven: 0.26, rasp: 1.5, drive: 2.8, pops: 1, turbo: 1.25, loud: 1.25,
    body: [[86, 1.2, 1.3], [240, 1.6, 1.1], [560, 1.8, 0.95], [1250, 1.8, 0.62], [2700, 1.2, 0.30]] },
};
export const DEFAULT_TUNE = 'track';
export const ANCHORS = [900, 1700, 2900, 4400, 6200, 8200];
const LOOP_RATE = 32000, TUNE_KEY = 'nknu-zx-tune';
export function savedTune() { try { const t = localStorage.getItem(TUNE_KEY); return TUNES[t] ? t : DEFAULT_TUNE; } catch { return DEFAULT_TUNE; } }
export function saveTune(id) { try { localStorage.setItem(TUNE_KEY, id); } catch { /* private window */ } }

function bandpass(input, freq, q, rate) {   // run round the loop twice, so the ring-out wraps and the seam is silent
  const w = 2 * Math.PI * Math.min(freq, rate * 0.45) / rate, a = Math.sin(w) / (2 * q), k = 1 / (1 + a), c = 2 * Math.cos(w);
  const out = new Float32Array(input.length), n = input.length;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const x = input[i], y = k * (a * x - a * x2 + c * y1 - (1 - a) * y2);
    x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}

/** One seamless loop at a steady engine speed; load 1 = full throttle, 0 = overrun. */
export function engineLoop(tune, rpm, load, rate = LOOP_RATE) {
  let seed = 1234 + rpm; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cycle = 120 / rpm, cycles = Math.max(8, Math.round(0.9 / cycle)), n = Math.round(cycles * cycle * rate), per = n / cycles;
  const pulses = new Float32Array(n), hiss = new Float32Array(n);
  const cyl = tune.banks.map((b, i) => 1 + tune.uneven * Math.sin(i * 2.4 + 0.7 + b));   // cylinders are never equal
  const calm = Math.min(1, rpm / 3500), rise = (0.00022 + 0.00035 * (1 - load)) * rate, fall = (0.0011 + 0.0011 * (1 - load)) * rate;
  for (let c = 0; c < cycles; c++) for (let i = 0; i < 8; i++) {
    const wobble = (rnd() - 0.5) * (0.020 - 0.012 * calm) * per / 8 * (load ? 1 : 1.8);
    const start = (c + i / 8) * per + wobble + (tune.banks[i] ? 0.00042 * rate : 0);        // one pipe is a little longer
    const amp = cyl[i] * (1 + (rnd() - 0.5) * (0.26 - 0.16 * calm) * (load ? 1 : 1.7)), len = Math.ceil(fall * 6);
    for (let k = 0; k < len; k++) {
      const t = k, e = (1 - Math.exp(-t / rise)) * Math.exp(-t / fall), p = ((Math.floor(start) + k) % n + n) % n;
      pulses[p] += amp * (e - 0.42 * (t / fall) * Math.exp(-t / (fall * 1.7)));   // blow-down, then the returning rarefaction
      hiss[p] += amp * e * (rnd() * 2 - 1);
    }
  }
  const out = new Float32Array(n);
  tune.body.forEach(([f, q, g], i) => {
    const bright = i < 2 ? 1 : 0.35 + 0.65 * load, tone = bandpass(pulses, f, q, rate);
    for (let k = 0; k < n; k++) out[k] += tone[k] * g * bright;
  });
  const rasp = bandpass(hiss, 1700, 0.8, rate), g = tune.rasp * (0.10 + 0.30 * load);
  let sum = 0;
  for (let k = 0; k < n; k++) { out[k] += rasp[k] * g; sum += out[k] * out[k]; }
  const level = tune.drive * (0.6 + 0.4 * load) / Math.sqrt(sum / n);
  let mean = 0, power = 0;
  for (let k = 0; k < n; k++) { out[k] = Math.tanh(out[k] * level * 0.55); mean += out[k]; }
  mean /= n;
  for (let k = 0; k < n; k++) { out[k] -= mean; power += out[k] * out[k]; }
  const norm = 0.22 / Math.sqrt(power / n);
  for (let k = 0; k < n; k++) out[k] *= norm;
  return out;
}

export function createZxSound(ctx, dest, tuneId = savedTune()) {
  let tune = TUNES[tuneId], voices = [], queue = [], boost = 0, wasLoad = 0, nextPop = 0, wasShift = null;
  const out = ctx.createGain(), squash = ctx.createDynamicsCompressor(), tone = ctx.createBiquadFilter(), engine = ctx.createGain(), cut = ctx.createGain();
  out.gain.value = 0; squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.12;
  tone.type = 'lowpass'; tone.frequency.value = 9000; tone.Q.value = 0.4;
  const soft = ctx.createWaveShaper();   // pops may add a peak, never a hard clip
  soft.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1; return Math.tanh(1.3 * x) / 1.3; });
  engine.connect(cut).connect(tone).connect(squash).connect(soft).connect(out).connect(dest);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const osc = ctx.createOscillator(), whine = ctx.createGain(), air = ctx.createBufferSource(), airBand = ctx.createBiquadFilter(), airGain = ctx.createGain();
  osc.type = 'triangle'; whine.gain.value = 0; osc.connect(whine).connect(tone); osc.start();
  air.buffer = noise; air.loop = true; airBand.type = 'bandpass'; airBand.Q.value = 1.2; airGain.gain.value = 0; air.connect(airBand).connect(airGain).connect(tone); air.start();
  const to = (p, v, t) => p.setTargetAtTime(v, ctx.currentTime, t);
  const burst = (at, len, peak, type, f0, f1, q) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.006); g.gain.exponentialRampToValueAtTime(peak * 0.03, at + len); g.gain.linearRampToValueAtTime(0, at + len + 0.02);
    src.connect(f).connect(g).connect(tone); src.start(at, Math.random() * 0.5, len + 0.02);
  };
  const pop = (at, k) => { burst(at, 0.10, 6.5 * k, 'lowpass', 900, 130, 1.5); burst(at, 0.04, 2.2 * k, 'bandpass', 2100, 900, 0.9); };
  const blowOff = (at, k) => {   // released boost: a falling "psshh" with a little flutter
    burst(at, 0.38, 0.5 * k, 'bandpass', 4600, 1500, 1.1);
    for (let i = 0; i < 4; i++) burst(at + 0.05 + i * 0.055, 0.045, 0.32 * k * (1 - i * 0.2), 'bandpass', 2600 - i * 260, 1500, 2.2);
  };
  function load(id) {
    tune = TUNES[id] || TUNES[DEFAULT_TUNE];
    for (const v of voices) { to(v.g.gain, 0, 0.05); v.src.stop(ctx.currentTime + 0.4); }
    voices = []; queue = ANCHORS.flatMap((rpm, i) => [[rpm, 1, i], [rpm, 0, i]]);
  }
  function makeOne() {   // one loop per call, so entering the car never stalls a frame for long
    const [rpm, on, i] = queue.shift(), data = engineLoop(tune, rpm, on), buffer = ctx.createBuffer(1, data.length, LOOP_RATE);
    buffer.copyToChannel(data, 0);
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; g.gain.value = 0;
    src.connect(g).connect(engine); voices.push({ src, g, rpm, on, i });
    if (!queue.length) for (const v of voices) v.src.start(ctx.currentTime + 0.02);
  }
  load(tuneId);
  return {
    get ready() { return !queue.length; }, get boost() { return boost; }, get tune() { return tune; }, out,
    setTune: load,
    /** e: { rpm, load 0..1, shifts (count) }; inside: driver's view, open: roof folded away */
    update(e, dt, { inside = false, open = false } = {}) {
      if (queue.length) { makeOne(); return; }
      const now = ctx.currentTime, rpm = Math.max(700, e.rpm), rev = Math.min(1, rpm / 8000);
      const k = Math.min(ANCHORS.length - 1.0001, Math.max(0, ANCHORS.findIndex(a => a > rpm) < 0 ? ANCHORS.length - 1.0001
        : (j => j === 0 ? 0 : j - 1 + Math.log(rpm / ANCHORS[j - 1]) / Math.log(ANCHORS[j] / ANCHORS[j - 1]))(ANCHORS.findIndex(a => a > rpm))));
      const lo = Math.floor(k), f = k - lo;
      for (const v of voices) {
        const near = v.i === lo ? Math.cos(f * Math.PI / 2) : v.i === lo + 1 ? Math.sin(f * Math.PI / 2) : 0;
        const mix = v.on ? Math.sin(e.load * Math.PI / 2) : 0.62 * Math.cos(e.load * Math.PI / 2);
        to(v.g.gain, near * mix, 0.03); to(v.src.playbackRate, rpm / v.rpm, 0.025);
      }
      to(engine.gain, 0.55 + 0.75 * rev, 0.05);
      const goal = e.load * Math.min(1, Math.max(0, (rpm - 1600) / 3200));
      boost += (goal - boost) * (1 - Math.exp(-dt * (goal > boost ? 3.2 : 9)));
      to(osc.frequency, 2600 + 5200 * boost * (0.6 + 0.4 * rev), 0.05); to(whine.gain, 0.012 * tune.turbo * boost * boost, 0.05);
      to(airBand.frequency, 1500 + 2600 * boost, 0.06); to(airGain.gain, 0.055 * tune.turbo * boost + 0.006, 0.06);
      if (wasLoad > 0.6 && e.load <= 0.6 && boost > 0.35) blowOff(now, tune.turbo * boost);
      if (wasShift != null && e.shifts !== wasShift && e.load > 0.3) {   // ignition cut for a full-throttle change
        cut.gain.cancelScheduledValues(now); cut.gain.setTargetAtTime(0.25, now, 0.008); cut.gain.setTargetAtTime(1, now + 0.055, 0.015);
        pop(now + 0.05, 0.35 + 0.45 * tune.pops);
      }
      wasShift = e.shifts; wasLoad = e.load;
      if (e.load < 0.12 && rpm > 3200 && now > nextPop) {
        if (Math.random() < tune.pops) pop(now + 0.01, (0.25 + 0.5 * Math.random()) * (0.5 + 0.5 * tune.pops) * rev);
        nextPop = now + 0.07 + Math.random() * 0.22;
      }
      to(tone.frequency, inside && !open ? 1900 + 1600 * rev : inside ? 5200 : 9500, 0.12);
      to(out.gain, (inside && !open ? 0.42 : 0.55) * tune.loud, 0.12);
    },
    mute() { to(out.gain, 0, 0.12); wasShift = null; wasLoad = 0; },
  };
}
