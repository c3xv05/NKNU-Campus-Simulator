// The gate teardrop as on the NLSC 2023 orthophoto: a paved island (round head, long neck down to the 警衛室
// at [-267.5, 519]) with two planting beds. Traced by eye, about half a metre; campus metres (x east, z south).
const OUTER = [[-267.5, 519], [-269.2, 517], [-270, 515], [-270.4, 510], [-271.3, 506], [-272.7, 502.5], [-274.3, 499], [-276.1, 496.6],
  [-277.9, 492.5], [-279.2, 488.3], [-278.8, 485], [-277, 481.8], [-274, 479.4], [-270, 478.4], [-266, 479.2], [-263, 481.4],
  [-261.2, 484.5], [-260.6, 487.5], [-261.4, 490.8], [-262.9, 496.5], [-264.3, 501], [-265.4, 506], [-265.8, 511], [-265.9, 515], [-266.5, 517.5]];

// Catmull-Rom through the traced points; the two segments at the tip do not reach across it.
export function gateBedRing(steps = 4) {
  const n = OUTER.length, out = [];
  for (let i = 0; i < n; i++) {
    const p1 = OUTER[i], p2 = OUTER[(i + 1) % n], p0 = i ? OUTER[i - 1] : p1, p3 = i + 1 < n ? OUTER[(i + 2) % n] : p2;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, at = a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([+at(0).toFixed(4), +Math.min(519, at(1)).toFixed(4)]);
    }
  }
  return out;
}

export const gatePlanting = [
  [[-270, 480.6], [-266.8, 481.2], [-264.6, 482.9], [-263.3, 485.3], [-263, 488.2], [-263.8, 492], [-265.9, 498.9], [-272.3, 498.9],
    [-275.2, 492], [-276.5, 488.4], [-276.2, 485.4], [-274.9, 483], [-272.8, 481.3]],
  [[-270.9, 500.8], [-266.9, 500.8], [-268.6, 505.8]],
];
