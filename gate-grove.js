// The wooded ground southeast of the gate circle (user 2026-12-31: 校門東南側的空地). NLSC PHOTO2 2023 orthophoto:
// trees right up to 清心路 and the 警衛室, except the yards in front of the two long buildings; it runs on along the
// east side of 清心路 to the campus boundary.
// The outline runs under the edge of the asphalt, so no strip of the former soil colour stays beside the kerb; tree positions and sizes are approximations (own random sequence, landscape.js).
import { prepareRingContains } from './planar.js';

const RING = [[-215, 478], [-190, 477.5], [-166, 473.5], [-154, 468.5], [-143, 460.5], [-137, 454], [-57, 348], [-46, 346], [-43, 424], [-60, 443], [-108, 497], [-123, 511], [-127, 524], [-177, 533.5], [-192, 532], [-208, 527], [-232, 528], [-232, 546], [-254, 546], [-253, 516], [-248.5, 504], [-241.5, 492.5], [-228, 482.5]];
const OPEN = [
  [[-223, 484.5], [-215, 477], [-189, 477], [-187, 488], [-198, 508], [-203, 508], [-201, 497], [-221, 498]],
  [[-80, 386], [-62, 379], [-62, 390], [-75, 402]],
];
const inGrove = prepareRingContains(RING), inOpen = OPEN.map(prepareRingContains);

// 'forest', 'lawn' or null outside the grove
export function gateGroveAt(x, z) {
  if (x < -254 || x > -42 || z < 345 || z > 546 || !inGrove(x, z)) return null;
  return inOpen.some(contains => contains(x, z)) ? 'lawn' : 'forest';
}
export const gateGrove = { west: -252, east: -42, north: 344, south: 535, spacing: 6.2, seed: 20261230 };
