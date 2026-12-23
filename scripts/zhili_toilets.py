"""Zhili toilets (user 2026-12-23: both toilet blocks are the same on every floor from 2F to 8F; the user then agreed to
give 1F and B1 the same recess entrance and fittings).

Drawing metres. 2F–8F are measured on floor-2F.pdf (3F–8F repeat it within a few cm; the 1F/7F/8F north 女廁 vanity
stands at the east end), 1F on floor-1F-current.pdf (north block 6 cm further south, the same south-east block, and the
己梯 block), B1 on floor-B1-current.pdf. `edits(label)` returns builder overrides (same kinds as
buildings/zhili/overrides.json, where the user's own strokes still win), `extras(label)` the stall doors, signs, paper
boxes / bins and tiled rooms drawn by buildings/zhili/toilets.js. Fixture `face` is the side its back/hood is on.
Finishes, partition/window heights and small fittings (bins, paper, soap) are model approximations.
"""
from functools import lru_cache
UPPER = ('2F', '3F', '4F', '5F', '6F', '7F', '8F')
FLOORS = ('B1', '1F', *UPPER)
STALL_TOP, SCREEN_TOP, TILE_TOP, SILL, HEAD = 2.0, 1.25, 1.5, 1.6, 2.4
STAIR_Y1 = 58.28   # 乙梯's south wall face on every sheet; the hall used to run on to y58.86, through the 女廁
DY_1F = .06        # the 1F sheet draws the north block 6 cm further south (its outer north wall stays)


class Layout:
    """One floor's toilets. `y` maps the 2F drawing's y to this floor (north block only)."""
    def __init__(self, label):
        self.label, self.out, self.doors, self.signs, self.rooms, self.recesses, self.fittings, self.ink, self.fine = label, [], [], [], [], [], [], [], []
        self.y = lambda v: v
    def add(self, kind, **k): self.out.append({'id': f'wc{self.label[0]}-{len(self.out) + 1:03d}', 'floor': self.label, 'kind': kind, 'source': 'scripts/zhili_toilets.py', **k})
    def zone(self, r, ink=None, fine=None):
        """Inside `r` only the measured walls stay: line-work (`ink`) and raster bumps (`fine`) are dropped."""
        self.add('clear', rect=r); self.add('nodoor', rect=[r[0] - .1, r[1], r[2] - .05, r[3]]); self.add('noexit', rect=[r[0] - .1, r[1] - .3, r[2] + .2, r[3] + .2])
        self.ink.append(ink or [*r[:3], r[3] + .16]); self.fine.append(fine or [r[0], r[1], r[2] - .02, r[3]])
    def wall(self, x0, y0, x1, y1, w=.06): self.add('wall', a=[x0, self.y(y0)], b=[x1, self.y(y1)], w=w)
    def panel(self, x0, y0, x1, y1, front=False, top=STALL_TOP, w=.025): self.add('wall', a=[x0, self.y(y0)], b=[x1, self.y(y1)], w=w, top=top, wc='screen' if top < STALL_TOP else 'stall', front=front)
    def fix(self, wc, rect, h, face, room, **k): self.add('fixture', rect=[rect[0], self.y(rect[1]), rect[2], self.y(rect[3])], h=h, wc=wc, face=face, room=room, **k)
    def squat(self, r, face, room, side, back=None):
        """`side`: the partition/wall face with the paper box; `back`: the wall behind an x-facing stall (bin corner)."""
        self.fix('squat', r, .2, face, room); y0, y1 = self.y(r[1]), self.y(r[3])
        if face[0] == 'x':
            s = 1 if side < r[0] else -1; t = 1 if back < y0 else -1
            self.fittings += [['roll', [side, y0 + .15], [s, 0]], ['bin', [side + s * .16, back + t * .14], [0, 1]]]
        else:
            s = 1 if side < r[0] else -1
            self.fittings += [['roll', [side, y1 - .1], [s, 0]], ['bin', [side + s * .13, y0 + .12], [0, 1]]]
    def leaf(self, a, b, out, locked=False): self.doors.append({'a': [a[0], self.y(a[1])], 'b': [b[0], self.y(b[1])], 'out': out, **({'locked': True} if locked else {})})
    def sign(self, p, n, t, s=None): self.signs.append({'p': [p[0], self.y(p[1])], 'n': n, 't': t, **({'s': s} if s else {})})
    def room(self, r, seed): self.rooms.append(([r[0] - .04, self.y(r[1]) - .04, r[2] + .04, self.y(r[3]) + .04], seed))   # a little into the walls, so every wall face gets its tiles
    def window(self, a, b, normal, depth=.45): self.add('window', a=a, b=b, normal=normal, sill=SILL, head=HEAD, depth=depth)   # depth: how far in it cuts (the shell only, not the cross walls)
    def door(self, a, b, name): self.add('door', a=a, b=b, label=name)


def north(L):
    """女廁 (north half) and 男廁 (south half), entered from the recess x41.14–42.1 / y6.79–8.41."""
    label = L.label
    L.zone([35.55, 4.5, 42.2, 10.7 if label != '1F' else 10.76])
    if label == '1F': L.y = lambda v: v if v < 5.3 else round(v + DY_1F, 3)
    wall, panel, fix, squat = L.wall, L.panel, L.fix, L.squat
    # ---- north block: 女廁 (north half) and 男廁 (south half), entered from the recess x41.14–42.1 / y6.79–8.41
    south = 8.49 if label == '1F' else 8.41   # 1F: the user's own recess wall (x41.15) and doors stand here
    wall(35.5, 7.6, 41.14, 7.6)
    if label != '1F': wall(41.08, 6.7, 41.08, 8.5)
    else: wall(41.15, 6.75, 41.15, 8.53, .08)
    wall(35.5, 10.78, 42.16, 10.78)
    wall(42.11, 5.1, 42.11, 6.79); wall(42.11, south, 42.11, 10.8)
    wall(41.44, 4.44, 42.16, 4.44, .22); wall(41.44, 10.61, 42.16, 10.61, .22)                     # columns
    wall(40.7, 4.86, 42.1, 4.86, .35)                                                              # 管道間 (closed shaft)
    wall(36.86, 4.45, 36.86, 5.68); wall(36.86, 9.55, 36.86, 10.75)                                # 1/2B brick beside the accessible stalls
    for x in (38.15, 39.41): panel(x, 4.5, x, 5.68); panel(x, 9.55, x, 10.72)
    panel(40.67, 5.2, 40.67, 5.68)
    for y, xs in ((5.655, (35.58, 35.84, 36.53, 37.16, 37.85, 38.4, 39.09, 39.67, 40.36, 40.69)), (9.58, (35.58, 35.84, 36.53, 37.16, 37.85, 38.41, 39.1, 39.43))):
        for a, b in zip(xs[::2], xs[1::2]): panel(a, y, b, y, front=True)
    panel(35.58, 6.8, 36.71, 6.8); panel(36.685, 6.8, 36.685, 6.87)                                # 清潔間 (its door is shut)
    for x in (37.06, 38.33, 39.61): squat([x, 4.82, x + .7, 5.12], 'x0', '女廁', x + 1.06, 4.52)
    for x in (37.06, 38.33): squat([x, 10.12, x + .7, 10.42], 'x0', '男廁', x + 1.06, 10.71)
    fix('seat', [35.95, 4.54, 36.43, 5.2], .78, 'y0', '女廁'); fix('seat', [35.95, 10.04, 36.43, 10.7], .78, 'y1', '男廁')
    for r in ([35.6, 4.86, 35.69, 5.46], [36.71, 4.86, 36.8, 5.46], [35.6, 9.76, 35.69, 10.36], [36.71, 9.76, 36.8, 10.36]): fix('grab', r, .75, 'x0' if r[0] < 36 else 'x1', '女廁' if r[1] < 7 else '男廁')
    vx = 38.63 if label in ('1F', '7F', '8F') else 37.7
    fix('vanity', [vx, 6.95, vx + 2.36, 7.54], .85, 'y1', '女廁', basins=[round(vx + .71, 2), round(vx + 1.67, 2)])
    fix('vanity', [39.45, 10.12, 41.42, 10.72], .85, 'y1', '男廁', basins=[39.99, 40.9])
    for x in (36.04, 36.87, 37.68, 38.49, 39.27): fix('urinal', [x - .19, 7.66, x + .19, 8.0], .95, 'y0', '男廁')
    for x in (36.5, 37.27, 38.09, 38.9, 39.67): panel(x, 7.66, x, 8.15, top=SCREEN_TOP)
    for x in (35.72, 36.34): fix('loop', [x - .03, 7.66, x + .03, 8.17], .9, 'y0', '男廁')
    fix('mop', [40.21, 7.66, 40.81, 8.17], .5, 'y0', '男廁')
    for a, b in ((36.34, 37.85), (37.93, 39.4), (39.47, 40.97)): L.window([a, 4.3], [b, 4.3], [0, -1], .2)
    for a, b in ((5.37, 6.74), (8.33, 9.5)): L.window([35.4, L.y(a)], [35.4, L.y(b)], [-1, 0], .2)
    for x, w in ((35.84, .69), (37.16, .69), (38.4, .69), (39.67, .69)): L.leaf([x, 5.655], [x + w, 5.655], [0, 1])
    for x in (35.84, 37.16, 38.41): L.leaf([x, 9.58], [x + .69, 9.58], [0, -1])
    L.leaf([36.685, 7.53], [36.685, 6.87], [1, 0], True)
    face = 41.23 if label == '1F' else 41.14
    if label != '1F': L.door([41.15, 6.79], [42.05, 6.79], '女廁'); L.door([41.15, 8.41], [42.05, 8.41], '男廁')   # 1F: the user's own doors
    # 522 / 816: these two sheets sit 10–28 cm further north, which would put the classroom door into the toilet's south wall.
    if label in ('5F', '8F'): L.add('door', a=[42.1, 10.88], b=[42.1, 11.7])
    # Signs hang on the recess walls that face the corridor / 乙梯 lobby, beside each entrance.
    L.sign([face, 7.2], [1, 0], 'f'); L.sign([face, 8.0], [1, 0], 'm'); L.sign([36.86, 5.7], [0, 1], 'a', .6); L.sign([36.86, 9.53], [0, -1], 'a', .6)
    L.recesses.append([41.09, L.y(6.79), 42.3, L.y(south)])   # entrance recesses keep the corridor's finish
    L.room([35.55, 4.46, 42.05, 7.54], [39, 6.3]); L.room([35.55, 7.66, 42.05, 10.72], [39, 8.8]); L.y = lambda v: v


def southeast(L):
    """男廁 (west) and 女廁 (east), entered from the recess x60.35–61.81 / y58.3–59.34 beside 乙梯."""
    L.zone([58.6, 58.2, 64.6, 64.1])
    wall, panel, fix, squat = L.wall, L.panel, L.fix, L.squat
    # ---- south-east block: 男廁 (west) and 女廁 (east), entered from the recess x60.35–61.81 / y58.3–59.34 beside 乙梯
    wall(58.72, 58.32, 58.72, 64.1); wall(58.66, 58.38, 60.35, 58.38); wall(61.81, 58.38, 64.7, 58.38)
    wall(60.23, 59.4, 61.93, 59.4); wall(61.87, 59.34, 61.87, 64.1); wall(58.66, 64.05, 64.7, 64.05)
    wall(58.66, 58.54, 59.17, 58.54, .22); wall(64.14, 58.54, 64.8, 58.54, .22)                    # columns
    wall(61.01, 59.77, 61.84, 59.77, .32)                                                          # 管道間 (closed shaft)
    wall(63.4, 62.72, 64.6, 62.72)
    for y in (61.375, 62.695): panel(58.78, y, 59.95, y)
    for a, b in ((61.35, 61.68), (62.36, 62.97), (63.68, 63.99)): panel(59.93, a, 59.93, b, front=True)
    for y in (60.11, 61.375): panel(63.41, y, 64.56, y)
    for a, b in ((60.085, 60.42), (61.08, 61.65), (62.36, 62.66)): panel(63.435, a, 63.435, b, front=True)
    panel(62.74, 62.755, 63.4, 62.755, front=True)
    for y in (61.65, 63.0): squat([59.08, y, 59.38, y + .7], 'y0', '男廁', 58.79)
    for y in (60.44, 61.68): squat([63.97, y, 64.27, y + .7], 'y0', '女廁', 64.55)
    fix('seat', [63.88, 63.1, 64.54, 63.58], .78, 'x1', '無障礙廁所')
    for r in ([63.59, 62.78, 64.19, 62.87], [63.59, 63.9, 64.19, 63.99]): fix('grab', r, .75, 'y0' if r[1] < 63 else 'y1', '無障礙廁所')
    fix('vanity', [58.78, 59.76, 59.38, 61.34], .85, 'x0', '男廁', basins=[60.12, 60.95])
    fix('vanity', [63.97, 58.77, 64.54, 60.07], .85, 'x1', '女廁', basins=[59.14, 59.75])
    for y in (61.84, 62.75, 63.6): fix('urinal', [61.47, y - .19, 61.81, y + .19], .95, 'x1', '男廁')
    for y in (61.34, 62.3, 63.17): panel(61.36, y, 61.81, y, top=SCREEN_TOP)
    for y in (61.53, 62.13): fix('loop', [61.3, y - .03, 61.81, y + .03], .9, 'x1', '男廁')
    fix('mop', [61.2, 60.33, 61.81, 61.05], .5, 'x1', '男廁')
    for a, b in ((59.0, 60.53), (60.6, 62.12), (62.2, 63.62)): L.window([64.79, a], [64.79, b], [1, 0], .2)
    for a, b in ((59.72, 61.25), (62.26, 63.85)): L.window([a, 64.35], [b, 64.35], [0, 1])
    for y, w in ((62.36, .68), (63.68, .71)): L.leaf([59.93, y], [59.93, y - w], [1, 0])
    for y, w in ((61.08, .66), (62.36, .71)): L.leaf([63.435, y], [63.435, y - w], [-1, 0])
    L.leaf([61.95, 62.755], [62.74, 62.755], [0, -1])
    L.door([60.29, 58.45], [60.29, 59.33], '男廁'); L.door([61.87, 58.45], [61.87, 59.33], '女廁')
    L.sign([61.42, 59.34], [0, -1], 'f'); L.sign([60.74, 59.34], [0, -1], 'm'); L.sign([63.07, 62.73], [0, -1], 'a', .7)
    L.recesses.append([60.29, 58.2, 61.87, 59.4])
    L.room([58.78, 58.44, 61.81, 63.99], [60.6, 62]); L.room([61.93, 58.44, 64.62, 63.99], [62.7, 60.6])


def ji_block(L):
    """1F toilets beside 己梯: 女廁 west (door in its north wall), 男廁 east (door in its west wall). The outer walls x21.45,
    x23.85, y48.1, y55.2 and both doors are the user's own editor strokes; only the pieces between them are added here."""
    wall, panel, fix, squat = L.wall, L.panel, L.fix, L.squat
    L.zone([21.4, 48.0, 23.9, 55.2], [21.4, 48.0, 23.9, 55.3], [21.4, 48.0, 23.9, 55.3]); L.zone([23.76, 46.12, 26.38, 55.2], [23.76, 46.12, 26.38, 55.3], [23.76, 46.12, 26.38, 55.3])
    wall(22.7, 48.1, 22.93, 48.1, .08); wall(23.85, 54.8, 23.85, 55.2, .08)   # nothing north of the 男廁 door: the user's x23.85 stroke would run on to it across the opening
    wall(23.77, 46.21, 26.36, 46.21, .07); wall(26.3, 46.15, 26.3, 55.28); wall(21.4, 55.2, 26.36, 55.2, .08); wall(21.4, 55.0, 21.69, 55.0, .12)
    fix('vanity', [21.53, 48.18, 22.12, 50.13], .85, 'x0', '女廁', basins=[48.6, 49.47]); fix('vanity', [25.64, 46.28, 26.24, 48.15], .85, 'x1', '男廁', basins=[46.7, 47.58])
    edges = (50.44, 51.12, 51.7, 52.39, 52.95, 53.65, 54.21, 54.9)
    for y in (50.17, 51.42, 52.68, 53.94): panel(21.53, y, 22.7, y)
    for a, b in ((50.145, edges[0]), *zip(edges[1::2], [*edges[2::2], 55.12])): panel(22.68, a, 22.68, b, front=True)
    for y in (51.42, 52.68, 53.94): panel(25.1, y, 26.24, y)
    for a, b in ((51.395, edges[2]), *zip(edges[3::2], [*edges[4::2], 55.12])): panel(25.12, a, 25.12, b, front=True)
    for i, y in enumerate((50.41, 51.67, 52.93, 54.19)):
        squat([21.82, y, 22.12, y + .7], 'y0', '女廁', 21.54); L.leaf([22.68, edges[2 * i + 1]], [22.68, edges[2 * i]], [1, 0])
        if i: squat([25.64, y, 25.94, y + .7], 'y0', '男廁', 26.23); L.leaf([25.12, edges[2 * i + 1]], [25.12, edges[2 * i]], [-1, 0])
    for y in (48.68, 49.52, 50.28, 51.04): fix('urinal', [25.9, y - .19, 26.24, y + .19], .95, 'x1', '男廁')
    for y in (48.18, 49.14, 49.9, 50.65): panel(25.79, y, 26.24, y, top=SCREEN_TOP)
    for y in (48.33, 49.01): fix('loop', [25.73, y - .03, 26.24, y + .03], .9, 'x1', '男廁')
    for a, b in ((22.0, 23.5), (24.25, 25.75)): L.window([a, 55.3], [b, 55.3], [0, 1], .2)
    L.sign([22.5, 48.02], [0, -1], 'f'); L.sign([23.75, 47.64], [-1, 0], 'm', .8)
    L.room([21.5, 48.18, 23.77, 55.12], [23.2, 52]); L.room([23.93, 46.28, 26.24, 55.12], [24.4, 50])


def b1_east(L):
    """B1 block south of 乙梯: a small vestibule (x59.12–60.32) with the 女廁 door on its east side and the 男廁 door in its south wall."""
    wall, panel, fix, squat = L.wall, L.panel, L.fix, L.squat
    L.zone([59.02, 58.3, 64.66, 64.18], [59.0, 58.25, 64.66, 64.34], [59.0, 58.25, 64.66, 64.34])
    wall(59.065, 58.25, 59.065, 64.2, .055); wall(60.33, 58.33, 64.7, 58.33); wall(60.385, 58.27, 60.385, 58.42); wall(60.385, 59.25, 60.385, 61.76); wall(59.02, 60.55, 59.16, 60.55); wall(60.02, 60.55, 60.4, 60.55); wall(60.33, 61.705, 64.7, 61.705, .055)
    wall(59.02, 64.25, 64.7, 64.25, .1); wall(64.14, 58.5, 64.7, 58.5, .23); wall(64.4, 63.92, 64.7, 63.92, .27)   # south wall, columns
    for x in (61.09, 62.26, 63.44): panel(x, 60.5, x, 61.65)
    for a, b in ((60.44, 60.5), (60.99, 61.34), (62.04, 62.55), (63.25, 63.73), (64.42, 64.65)): panel(a, 60.525, b, 60.525, front=True)
    for x, foot in ((61.27, 62.23), (62.46, 63.41), (63.7, 64.64)): squat([x, 60.96, x + .7, 61.26], 'x0', '女廁', foot, 61.64)
    fix('vanity', [61.68, 58.39, 63.48, 58.99], .85, 'y0', '女廁', basins=[62.2, 63.0]); fix('mop', [64.14, 58.77, 64.64, 59.38], .5, 'x1', '女廁')
    panel(63.5, 62.955, 64.65, 62.955)
    for a, b in ((61.76, 62.06), (62.77, 63.24), (63.94, 64.15)): panel(63.525, a, 63.525, b, front=True)
    for y in (61.94, 63.15): squat([63.89, y, 64.19, y + .7], 'y0', '男廁', 64.63 if y < 63 else 64.38)
    fix('vanity', [60.53, 61.76, 62.32, 62.37], .85, 'y0', '男廁', basins=[61.04, 61.85])
    for x in (59.51, 60.34, 61.14, 61.94): fix('urinal', [x - .19, 63.81, x + .19, 64.15], .95, 'y1', '男廁')
    for x in (59.92, 60.72, 61.52, 62.32): panel(x, 63.67, x, 64.15, top=SCREEN_TOP)
    for x in (59.21, 59.81): fix('loop', [x - .03, 63.64, x + .03, 64.15], .9, 'y1', '男廁')
    for a, b in ((62.04, 61.34), (63.25, 62.55), (64.42, 63.73)): L.leaf([a, 60.525], [b, 60.525], [0, -1])
    L.leaf([60.5, 60.525], [60.99, 60.525], [0, -1], True)                                         # 清潔間 (shut)
    L.leaf([63.525, 62.06], [63.525, 62.77], [-1, 0]); L.leaf([63.525, 63.94], [63.525, 63.24], [-1, 0])
    L.door([60.385, 58.42], [60.385, 59.25], '女廁'); L.door([59.16, 60.55], [60.02, 60.55], '男廁')
    L.sign([60.325, 59.6], [-1, 0], 'f'); L.sign([60.22, 60.49], [0, -1], 'm', .55)
    L.room([60.44, 58.39, 64.65, 61.65], [63.0, 59.8]); L.room([59.12, 60.61, 64.65, 64.15], [61, 63])
    L.recesses.append([59.12, 58.2, 60.33, 60.55])


def b1_west(L):
    """B1 block by the garage ramp: 女廁 north, 男廁 south, both doors in the east wall."""
    wall, panel, fix, squat = L.wall, L.panel, L.fix, L.squat
    L.zone([1.2, 15.4, 6.68, 20.7], [1.2, 15.4, 6.68, 20.7], [1.2, 15.4, 6.68, 20.7])
    wall(1.2, 15.5, 6.67, 15.5, .1); wall(1.315, 15.4, 1.315, 20.7, .115); wall(1.2, 20.645, 6.67, 20.645, .055); wall(6.605, 15.4, 6.605, 15.92, .065); wall(6.605, 16.76, 6.605, 18.4, .065); wall(6.605, 19.23, 6.605, 20.7, .065); wall(1.43, 18.3, 6.6, 18.3)
    for x, y in ((1.2, 15.65), (6.2, 15.65)): wall(x, y, x + .47, y, .25)                          # columns
    wall(1.2, 20.35, 1.67, 20.35, .35); wall(6.1, 20.35, 6.67, 20.35, .35)
    for x in (2.635, 3.9, 5.17): panel(x, 17.09, x, 18.24)
    for a, b in ((1.43, 1.69), (2.36, 2.94), (3.62, 4.19), (4.88, 5.195)): panel(a, 17.11, b, 17.11, front=True)
    for x, foot in ((1.66, 1.44), (2.92, 2.67), (4.19, 3.93)): squat([x, 17.57, x + .7, 17.87], 'x1', '女廁', foot, 18.23)
    fix('vanity', [2.93, 15.6, 4.73, 16.19], .85, 'y0', '女廁', basins=[3.37, 4.3]); fix('mop', [5.58, 17.73, 6.2, 18.24], .5, 'y1', '女廁')
    panel(1.43, 19.465, 2.65, 19.465)
    for a, b in ((18.36, 18.5), (19.17, 19.75), (20.45, 20.59)): panel(2.635, a, 2.635, b, front=True)
    for y in (18.53, 19.66): squat([1.9, y, 2.2, y + .7], 'y0', '男廁', 1.44)
    fix('vanity', [3.84, 18.36, 5.42, 18.95], .85, 'y0', '男廁', basins=[4.23, 5.04])
    for x in (4.24, 5.0, 5.74): fix('urinal', [x - .19, 20.25, x + .19, 20.59], .95, 'y1', '男廁')
    for x in (3.865, 4.62, 5.36): panel(x, 20.11, x, 20.59, top=SCREEN_TOP)
    for x in (5.47, 6.06): fix('loop', [x - .03, 20.08, x + .03, 20.59], .9, 'y1', '男廁')
    for a, b in ((1.69, 2.36), (2.94, 3.62), (4.19, 4.88)): L.leaf([a, 17.11], [b, 17.11], [0, -1])
    L.leaf([2.635, 18.5], [2.635, 19.17], [1, 0]); L.leaf([2.635, 20.45], [2.635, 19.75], [1, 0])
    L.door([6.605, 15.92], [6.605, 16.76], '女廁'); L.door([6.605, 18.4], [6.605, 19.23], '男廁')
    L.sign([6.67, 17.2], [1, 0], 'f'); L.sign([6.67, 19.55], [1, 0], 'm')
    L.room([1.43, 15.6, 6.54, 18.24], [4, 16.6]); L.room([1.43, 18.36, 6.54, 20.59], [4, 19.5])


@lru_cache(None)
def layout(label):
    L = Layout(label)
    if label == 'B1': b1_east(L); b1_west(L)
    else:
        north(L); southeast(L)
        if label == '1F': ji_block(L)
    _accessible(L)
    return L


def edits(label): return [dict(e) for e in layout(label).out]


def _accessible(L):
    """The sheets draw one urinal per 男廁 between two round-ended handrails: that one is the 無障礙小便斗 (user 2026-12-23)."""
    c = lambda e: ((e['rect'][0] + e['rect'][2]) / 2, (e['rect'][1] + e['rect'][3]) / 2)
    rails = [c(e) for e in L.out if e.get('wc') == 'loop']
    for e in L.out:
        if e.get('wc') == 'urinal' and sum(abs(c(e)[0] - q[0]) + abs(c(e)[1] - q[1]) < .55 for q in rails) == 2:
            r, f = e['rect'], e['face']; e['wc'] = 'urinal-a'; q, n = {'x0': ([r[0], c(e)[1]], [1, 0]), 'x1': ([r[2], c(e)[1]], [-1, 0]), 'y0': ([c(e)[0], r[1]], [0, 1]), 'y1': ([c(e)[0], r[3]], [0, -1])}[f]
            L.sign(q, n, 'a', .6)


def extras(label):
    """Stall doors [hinge, latch, outward normal], entrance signs [point, normal, text], paper boxes and bins."""
    L = layout(label); r3 = lambda p: [round(v, 3) for v in p]
    return {'doors': [{**d, 'a': r3(d['a']), 'b': r3(d['b'])} for d in L.doors], 'signs': [{**q, 'p': r3(q['p'])} for q in L.signs], 'fittings': [[k, r3(p), n] for k, p, n in L.fittings]}


def thin_frame(label, mid):
    """Door frames 14 cm deep: recess corners would read as thick walls. The user's own 己梯-side doors keep the wall they stand in."""
    return not (label == '1F' and 20 < mid[0] < 27)
