"""Widen and re-centre 詠霽路 in front of 歸燕食巢 on the NLSC 2023 map (user 2026-12-04).

The user observed that the game road in front of the canteen is too narrow and, after
review, asked to also move the S21-side half onto the map. The NLSC 2023 EMAP road
layer (and the orthophoto's yellow no-stopping grid) shows a ~10 m wide road whose
centre lies 3-4 m towards the canteen from the model's original S06 centre line on
the last S06 segment, and ~2 m along the start of S07:

* S06 (293423729) keeps its full 10.5 m width up to the S06xS07 node (no end taper);
  its last segment (after the S21 node, which does not move) is densified (<= 2 m)
  and shifted towards the canteen: 0 at the S21 node, easing to 3.8 m within 10 m,
  held to 24 m, easing to 2.5 m at the S06xS07 node.
* S07 (382869349) starts at 10.5 m and tapers back to 7 m within 20 m, before the S22
  branch node (not moved); its shift eases from 2.5 m back to 0 with the taper.

Only these two roads change; route nodes shared with other roads stay put. The
script is idempotent: the original values are kept in beforeSwallowWidening and
always used as the source. Never run the whole-campus build-road-curves.mjs.
"""
import json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATH = ROOT / 'data/campus.json'
S06, S07 = 293423729, 382869349
WIDE, NARROW, TAPER = 10.5, 7.0, 20.0
SHIFT = 2.5          # centre-line shift at the S06xS07 node (EMAP centre ~+2.2..+3.0 m)
HOLD, RISE, HOLD_END = 3.8, 10.0, 24.0   # S06 last segment: EMAP centre ~+3.5..+4.4 m
REFERENCE = ('2026-12-04 使用者：食巢前道路不夠寬，並同意把靠 S21 那半段整條移到地圖位置。依國土測繪中心 2023 通用電子地圖道路面'
             '（約 10 m 寬、中心在原中心線往食巢側 3～4 m，S07 起點約 2 m）與正射影像黃色禁停網格：S06 保持 10.5 m 到 S06×S07，'
             'S06 末段中心線往食巢側移（S21 節點 0、10 m 內到 3.8 m、到節點 2.5 m），S07 由 10.5 m 在 20 m 內收回 7 m、位移同步歸零。')

c = json.loads(PATH.read_text())
roads = {r['osm']: r for r in c['roads']}
s06, s07 = roads[S06], roads[S07]
for r in (s06, s07):
    r.setdefault('beforeSwallowWidening', {k: r[k] for k in ('line', 'sourceLine', 'widthTransition') if k in r})
b06, b07 = s06['beforeSwallowWidening'], s07['beforeSwallowWidening']
line06, line07 = [list(p) for p in b06['line']], [list(p) for p in b07['line']]
node = line06[-1]
assert node == line07[0], 'S06 must end where S07 starts'


def unit(a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dz)
    return dx / d, dz / d


def towards_canteen(direction):
    # The canteen lies on the left-hand side when walking S06 -> S07 (x east, z south).
    dx, dz = direction
    return dz, -dx


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


canteen = [-212.8, -18.8]
n06 = towards_canteen(unit(line06[-2], line06[-1]))
n07 = towards_canteen(unit(line07[0], line07[1]))
for n in (n06, n07):
    assert (canteen[0] - node[0]) * n[0] + (canteen[1] - node[1]) * n[1] > 0, 'normal must face the canteen'
mitre = [n06[0] + n07[0], n06[1] + n07[1]]
scale = SHIFT / (mitre[0] * n06[0] + mitre[1] * n06[1])  # same shift seen from both segments
mitre = [mitre[0] * scale, mitre[1] * scale]

# S06: only the last segment moves (densified, shifted by s06_shift).
start = line06[-2]
assert start == [-217.2, -68.7]
seg06 = math.dist(start, node)


def s06_shift(d):
    if d <= RISE:
        return HOLD * smooth(d / RISE)
    if d <= HOLD_END:
        return HOLD
    return HOLD + (SHIFT - HOLD) * smooth((d - HOLD_END) / (seg06 - HOLD_END))


parts = math.ceil(seg06 / 2.0)
new06 = [list(p) for p in line06[:-1]]
for j in range(1, parts):
    t = j / parts
    shift = s06_shift(seg06 * t)
    p = [start[0] + (node[0] - start[0]) * t, start[1] + (node[1] - start[1]) * t]
    new06.append([round(p[0] + n06[0] * shift, 4), round(p[1] + n06[1] * shift, 4)])
new06.append([round(node[0] + mitre[0], 4), round(node[1] + mitre[1], 4)])

# S07: the shift eases back to 0 together with the 10.5 -> 7 m taper.
# Densify the taper (<= 2 m spacing) so road edge, sidewalk sections and the shared
# pavement all follow the same smooth width curve instead of a 9 m chord.
STEP = 2.0
dense, dist = [(list(line07[0]), 0.0, None)], 0.0
for i in range(1, len(line07)):
    a, b = line07[i - 1], line07[i]
    seg = math.dist(a, b)
    if dist < TAPER + STEP and seg > STEP:
        parts = math.ceil(seg / STEP)
        for j in range(1, parts):
            t = j / parts
            dense.append(([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dist + seg * t, unit(a, b)))
    dist += seg
    dense.append((list(b), dist, None))
new07 = []
for i, (p, d, direction) in enumerate(dense):
    if i == 0:
        new07.append(list(new06[-1]))
        continue
    k = 1 - smooth(d / TAPER)
    if k <= 1e-9:
        new07.append(list(p))
        continue
    if direction is None:
        direction = unit(dense[i - 1][0], dense[min(len(dense) - 1, i + 1)][0])
    n = towards_canteen(direction)
    new07.append([round(p[0] + n[0] * SHIFT * k, 4), round(p[1] + n[1] * SHIFT * k, 4)])

s06['line'] = new06
s07['line'] = new07
if 'sourceLine' in b06:
    s06['sourceLine'] = [list(p) for p in b06['sourceLine'][:-1]] + [list(new06[-1])]
if 'sourceLine' in b07:
    s07['sourceLine'] = [list(new07[0])] + [list(p) for p in b07['sourceLine'][1:]]
# preservedLine keeps prepareRoadCurves from re-rounding the densified shapes from sourceLine;
# unwidened roads are also checked against it, and S07's moved start is an authorised change.
for r, line in ((s06, new06), (s07, new07)):
    r['beforeSwallowWidening'].setdefault('preservedLine', r.get('preservedLine'))
    r['preservedLine'] = [list(p) for p in line]
wt = dict(b06.get('widthTransition') or {})
wt.pop('end', None)
s06['widthTransition'] = wt
s07['widthTransition'] = {'start': WIDE, 'length': TAPER}
for r in (s06, s07):
    r['swallowWidening'] = {'reference': REFERENCE, 'nodeShift': SHIFT, 's06Shift': [HOLD, RISE, HOLD_END], 'taper': TAPER}

PATH.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('Widened S06/S07 in front of 歸燕食巢:', new06[-1], 'S07 shifted points', sum(1 for a, b in zip(new07, line07) if a != b))
