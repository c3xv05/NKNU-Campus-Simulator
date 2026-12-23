"""Zhili 2F–8F toilets (user 2026-12-23: both toilet blocks are the same on every floor from 2F to 8F).

Drawing metres, measured on floor-2F.pdf (3F–8F repeat it within a few cm; the 7F/8F north 女廁 vanity stands at the
east end). `edits(label)` returns builder overrides (same kinds as buildings/zhili/overrides.json), `extras(label)` the
stall doors, signs and tiled rooms drawn by buildings/zhili/toilets.js. Fixture `face` is the side its back/hood is on.
Finishes, partition/window heights and small fittings (bins, paper, soap) are model approximations.
"""
FLOORS = ('2F', '3F', '4F', '5F', '6F', '7F', '8F')
STALL_TOP, SCREEN_TOP, TILE_TOP, SILL, HEAD = 2.0, 1.25, 1.5, 1.6, 2.4
NORTH, SOUTHEAST = [35.55, 4.5, 42.2, 10.7], [58.6, 58.2, 64.6, 64.1]
STAIR_Y1 = 58.28   # 乙梯's south wall face on every sheet; the hall used to run on to y58.86, through the 女廁


def edits(label):
    out = []
    def add(kind, **k): out.append({'id': f'wc{label[0]}-{len(out) + 1:03d}', 'floor': label, 'kind': kind, 'source': 'scripts/zhili_toilets.py', **k})
    def wall(x0, y0, x1, y1, w=.06): add('wall', a=[x0, y0], b=[x1, y1], w=w)
    def panel(x0, y0, x1, y1, front=False, top=STALL_TOP, w=.025): add('wall', a=[x0, y0], b=[x1, y1], w=w, top=top, wc='screen' if top < STALL_TOP else 'stall', front=front)
    def fix(wc, rect, h, face, room, **k): add('fixture', rect=rect, h=h, wc=wc, face=face, room=room, **k)
    for r in (NORTH, SOUTHEAST): add('clear', rect=r); add('nodoor', rect=[r[0] - .1, r[1], r[2] - .05, r[3]]); add('noexit', rect=[r[0] - .1, r[1] - .3, r[2] + .2, r[3] + .2])
    # ---- north block: 女廁 (north half) and 男廁 (south half), entered from the recess x41.14–42.1 / y6.79–8.41
    wall(35.5, 7.6, 41.14, 7.6); wall(41.08, 6.7, 41.08, 8.5); wall(35.5, 10.78, 42.16, 10.78)
    wall(42.11, 5.1, 42.11, 6.79); wall(42.11, 8.41, 42.11, 10.8)
    wall(41.44, 4.44, 42.16, 4.44, .22); wall(41.44, 10.61, 42.16, 10.61, .22)                     # columns
    wall(40.7, 4.86, 42.1, 4.86, .35)                                                              # 管道間 (closed shaft)
    wall(36.86, 4.45, 36.86, 5.68); wall(36.86, 9.55, 36.86, 10.75)                                # 1/2B brick beside the accessible stalls
    for x in (38.15, 39.41): panel(x, 4.5, x, 5.68); panel(x, 9.55, x, 10.72)
    panel(40.67, 5.2, 40.67, 5.68)
    for y, xs in ((5.655, (35.58, 35.84, 36.53, 37.16, 37.85, 38.4, 39.09, 39.67, 40.36, 40.69)), (9.58, (35.58, 35.84, 36.53, 37.16, 37.85, 38.41, 39.1, 39.43))):
        for a, b in zip(xs[::2], xs[1::2]): panel(a, y, b, y, front=True)
    panel(35.58, 6.8, 36.71, 6.8); panel(36.685, 6.8, 36.685, 6.87)                                # 清潔間 (its door is shut)
    for x in (37.06, 38.33, 39.61): fix('squat', [x, 4.82, x + .7, 5.12], .2, 'x0', '女廁')
    for x in (37.06, 38.33): fix('squat', [x, 10.12, x + .7, 10.42], .2, 'x0', '男廁')
    fix('seat', [35.95, 4.54, 36.43, 5.2], .78, 'y0', '女廁'); fix('seat', [35.95, 10.04, 36.43, 10.7], .78, 'y1', '男廁')
    for r in ([35.6, 4.86, 35.69, 5.46], [36.71, 4.86, 36.8, 5.46], [35.6, 9.76, 35.69, 10.36], [36.71, 9.76, 36.8, 10.36]): fix('grab', r, .75, 'x0' if r[0] < 36 else 'x1', '女廁' if r[1] < 7 else '男廁')
    vx = 38.63 if label in ('7F', '8F') else 37.7
    fix('vanity', [vx, 6.95, vx + 2.36, 7.54], .85, 'y1', '女廁', basins=[round(vx + .71, 2), round(vx + 1.67, 2)])
    fix('vanity', [39.45, 10.12, 41.42, 10.72], .85, 'y1', '男廁', basins=[39.99, 40.9])
    for x in (36.04, 36.87, 37.68, 38.49, 39.27): fix('urinal', [x - .19, 7.66, x + .19, 8.0], .95, 'y0', '男廁')
    for x in (36.5, 37.27, 38.09, 38.9, 39.67): panel(x, 7.66, x, 8.15, top=SCREEN_TOP)
    for x in (35.72, 36.34): fix('loop', [x - .03, 7.66, x + .03, 8.17], .9, 'y0', '男廁')
    fix('mop', [40.21, 7.66, 40.81, 8.17], .5, 'y0', '男廁')
    for a, b in ((36.34, 37.85), (37.93, 39.4), (39.47, 40.97)): add('window', a=[a, 4.3], b=[b, 4.3], normal=[0, -1], sill=SILL, head=HEAD)
    for a, b in ((5.37, 6.74), (8.33, 9.5)): add('window', a=[35.4, a], b=[35.4, b], normal=[-1, 0], sill=SILL, head=HEAD)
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
    for y in (61.65, 63.0): fix('squat', [59.08, y, 59.38, y + .7], .2, 'y0', '男廁')
    for y in (60.44, 61.68): fix('squat', [63.97, y, 64.27, y + .7], .2, 'y0', '女廁')
    fix('seat', [63.88, 63.1, 64.54, 63.58], .78, 'x1', '無障礙廁所')
    for r in ([63.59, 62.78, 64.19, 62.87], [63.59, 63.9, 64.19, 63.99]): fix('grab', r, .75, 'y0' if r[1] < 63 else 'y1', '無障礙廁所')
    fix('vanity', [58.78, 59.76, 59.38, 61.34], .85, 'x0', '男廁', basins=[60.12, 60.95])
    fix('vanity', [63.97, 58.77, 64.54, 60.07], .85, 'x1', '女廁', basins=[59.14, 59.75])
    for y in (61.84, 62.75, 63.6): fix('urinal', [61.47, y - .19, 61.81, y + .19], .95, 'x1', '男廁')
    for y in (61.34, 62.3, 63.17): panel(61.36, y, 61.81, y, top=SCREEN_TOP)
    for y in (61.53, 62.13): fix('loop', [61.3, y - .03, 61.81, y + .03], .9, 'x1', '男廁')
    fix('mop', [61.2, 60.33, 61.81, 61.05], .5, 'x1', '男廁')
    for a, b in ((59.0, 60.53), (60.6, 62.12), (62.2, 63.62)): add('window', a=[64.79, a], b=[64.79, b], normal=[1, 0], sill=SILL, head=HEAD)
    for a, b in ((59.72, 61.25), (62.26, 63.85)): add('window', a=[a, 64.35], b=[b, 64.35], normal=[0, 1], sill=SILL, head=HEAD)
    # Entrances: the sheet's own swings, in the two sides of each recess.
    for a, b, name in (([41.15, 6.79], [42.05, 6.79], '女廁'), ([41.15, 8.41], [42.05, 8.41], '男廁'), ([60.29, 58.45], [60.29, 59.33], '男廁'), ([61.87, 58.45], [61.87, 59.33], '女廁')):
        add('door', a=a, b=b, label=name)
    return out


def extras(label):
    """Stall doors [hinge, latch, outward normal], entrance signs [point, normal, text] and tiled rooms (free-floor seeds)."""
    d = [{'a': [x, 5.655], 'b': [x + w, 5.655], 'out': [0, 1]} for x, w in ((35.84, .69), (37.16, .69), (38.4, .69), (39.67, .69))]
    d += [{'a': [x, 9.58], 'b': [x + .69, 9.58], 'out': [0, -1]} for x in (35.84, 37.16, 38.41)]
    d += [{'a': [59.93, y], 'b': [59.93, y - w], 'out': [1, 0]} for y, w in ((62.36, .68), (63.68, .71))]
    d += [{'a': [63.435, y], 'b': [63.435, y - w], 'out': [-1, 0]} for y, w in ((61.08, .66), (62.36, .71))]
    d += [{'a': [61.95, 62.755], 'b': [62.74, 62.755], 'out': [0, -1]}, {'a': [36.685, 7.53], 'b': [36.685, 6.87], 'out': [1, 0], 'locked': True}]
    # Signs hang on the recess walls that face the corridor / 乙梯 lobby, beside each entrance.
    signs = [{'p': [41.14, 7.2], 'n': [1, 0], 't': 'f'}, {'p': [41.14, 8.0], 'n': [1, 0], 't': 'm'},
             {'p': [61.42, 59.34], 'n': [0, -1], 't': 'f'}, {'p': [60.74, 59.34], 'n': [0, -1], 't': 'm'},
             {'p': [63.07, 62.73], 'n': [0, -1], 't': 'a', 's': .7}, {'p': [36.86, 5.7], 'n': [0, 1], 't': 'a', 's': .6}, {'p': [36.86, 9.53], 'n': [0, -1], 't': 'a', 's': .6}]
    return {'doors': d, 'signs': signs}


RECESSES = [[41.09, 6.79, 42.3, 8.41], [60.29, 58.2, 61.87, 59.4]]   # entrance recesses keep the corridor's finish
ROOMS = [([35.55, 4.46, 42.05, 7.54], [39, 6.3]), ([35.55, 7.66, 42.05, 10.72], [39, 8.8]), ([58.78, 58.44, 61.81, 63.99], [60.6, 62]), ([61.93, 58.44, 64.62, 63.99], [62.7, 60.6])]
