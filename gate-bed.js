// The gate teardrop as on the NLSC 2023 orthophoto: a paved island (round head, long neck down to the 警衛室
// at [-267.5, 519]) with two planting beds. Traced by eye, about half a metre; campus metres (x east, z south).
const OUTER = [[-267.5, 519], [-269.2, 517], [-270.1, 514.5], [-270.6, 511.5], [-271.5, 508], [-272.9, 504.3], [-274.5, 500.5], [-276.1, 496.6],
  [-277.8, 492.6], [-279.1, 488.4], [-278.8, 485], [-277, 481.8], [-274, 479.4], [-270, 478.4], [-266, 479.2], [-263, 481.4],
  [-261.2, 484.5], [-260.6, 487.7], [-261.3, 491.2], [-262.6, 496], [-263.9, 501], [-265.1, 506], [-265.8, 511], [-265.9, 515], [-266.5, 517.5]];

// Catmull-Rom through traced points. closed: the ring joins up without reaching across its first point (the tip).
export function smoothLine(points, steps = 4, closed = false) {
  const n = points.length, out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p1 = points[i], p2 = points[(i + 1) % n], p0 = i ? points[i - 1] : p1, p3 = i + 2 < n || (closed && i + 1 < n) ? points[(i + 2) % n] : p2;
    for (let k = 0; k < steps; k++) {
      const t = k / steps, at = a => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t * t + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t * t * t);
      out.push([+at(0).toFixed(4), +at(1).toFixed(4)]);
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}
export const gateBedRing = () => smoothLine(OUTER, 4, true).map(([x, z]) => [x, Math.min(519, z)]);

// Planting beds: a round head closed by a straight kerb at the cross band, and the small triangle behind it.
export const gatePlanting = [
  smoothLine([[-272.3, 498.9], [-275, 492.8], [-276.4, 488.4], [-276.2, 485.4], [-274.8, 482.7], [-272.7, 481.1], [-270, 480.6], [-267, 481.1],
    [-264.8, 482.7], [-263.4, 485.2], [-263.1, 488.1], [-263.9, 492.3], [-265.9, 498.9]]),
  [[-271.2, 500.8], [-266.9, 500.8], [-268, 504.9], [-268.6, 505.7], [-269.2, 505.2]],
];
