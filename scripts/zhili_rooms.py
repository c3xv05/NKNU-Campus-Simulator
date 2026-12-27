"""Zhili 1F room furniture (user 2026-12-24: rooms were too sketchy; 112 is a north-south classroom with the blackboard on its SOUTH wall).

The floor plan draws no furniture in these rooms (only the seats of 108 and the lecture hall), so every layout here is a model
approximation from the room's name, fitted to the measured clear space, doors and windows. Drawing metres, y grows to the south.
Pieces are drawn by buildings/zhili/furniture.js. f = the side a piece faces; a seat faces where the sitter looks, a desk its sitter.
"""
STUDENT_SEAT = 'seatB'   # linked desk-chair modelled on the user's product photo (2026-12-24); seatA / seatC are unused alternatives
SIZE = {'seatA': (.6, .74), 'seatB': (.6, .95), 'seatC': (.58, .74), 'theatre': (.5, .48), 'podium': (1.1, .6, 1.0), 'projector': (.38, .34), 'clock': (.3, .04), 'desk': (1.3, .7), 'execdesk': (1.8, .85),
        'task': (.56, .56), 'exec': (.64, .6), 'chair': (.46, .5), 'cabinet': (.9, .45, 1.8), 'bookcase': (.9, .34, 1.9), 'archive': (.9, .5, 2.0), 'rack': (1.2, .5, 1.9), 'printer': (.62, .62, 1.1), 'plant': (.4, .4),
        'bins': (.96, .3), 'bed': (.9, 1.95), 'medicine': (.9, .4, 1.8), 'scale': (.36, .42), 'basin': (.7, .5), 'piano': (1.5, .6), 'stool': (.75, .34), 'stand': (.48, .4), 'server': (.6, .85, 2.0),
        'fridge': (.8, .75, 2.05), 'boxes': (1.0, .8), 'coffee': (1.1, .55), 'bench': (1.65, .5)}
WALL = {'board', 'whiteboard', 'bulletin', 'screen', 'roller', 'projector', 'clock', 'patch', 'curtain'}   # mounted pieces: no footprint on the floor


def rooms_1f():
    out = []; room = ''
    def put(p, x, y, f='y1', w=None, d=None, h=None, z=0):
        s = SIZE.get(p, ())
        w = w or s[0]; d = d or s[1]; h = h or (s[2] if len(s) > 2 else None)
        out.append({'p': p, 'at': [round(x, 3), round(y, 3)], 'f': f, 'w': w, 'd': d, **({'h': h} if h else {}), **({'z': z} if z else {}), 'room': room})
    def line(p, pts, f, **k):
        for x, y in pts: put(p, x, y, f, **k)
    def pod(cx, cy, n, along='x'):
        """Back-to-back desks with a screen between them, n desks a side."""
        for i in range(n):
            o = (i - (n - 1) / 2) * 1.32
            for s, f, g in ((-1, 'y0', 'y1'), (1, 'y1', 'y0')) if along == 'x' else ((-1, 'x0', 'x1'), (1, 'x1', 'x0')):
                if along == 'x': put('desk', cx + o, cy + s * .37, f); put('task', cx + o - .1 * s, cy + s * 1.02, g)
                else: put('desk', cx + s * .37, cy + o, f); put('task', cx + s * 1.02, cy + o, g)
        put('panel', cx, cy, 'y1' if along == 'x' else 'x1', w=n * 1.32, d=.03, h=1.15)
    row = lambda a, n, step: [a + i * step for i in range(n)]

    room = '112 普通教室'                                           # clear 33.24-42.02 x 10.9-20.4; doors in the corridor wall at both ends
    put('board', 37.6, 20.35, 'y0', w=4.4, d=.08, h=1.25, z=.9); put('roller', 37.6, 20.27, 'y0', w=2.6, d=.1, z=2.75); put('podium', 34.5, 19.1, 'y0'); put('projector', 37.6, 17.4, 'y1', z=2.52)
    for x in row(34.3, 6, 1.3):   # single files: a linked desk-chair is entered from the side
        for y in row(12.4, 6, 1.1): put(STUDENT_SEAT, x, y, 'y1')
    put('bulletin', 38.4, 10.94, 'y1', w=3.6, d=.05, h=1.2, z=.95); put('clock', 37.6, 10.93, 'y1', z=2.5); put('bins', 36.0, 11.1, 'y1')

    room = '110 軟工系研討室'                                       # 33.14-42.02 x 20.58-26.04
    put('whiteboard', 37.4, 26.0, 'y0', w=3.0, d=.05, h=1.2, z=.9); put('roller', 37.4, 25.9, 'y0', w=2.2, d=.1, z=2.75); put('projector', 37.4, 23.4, 'y1', z=2.52)
    line('folding', [(36.5, 22.01), (38.3, 22.01)], 'y0', w=1.8, d=.5); put('folding', 35.3, 23.12, 'x0', w=1.8, d=.5); put('folding', 39.5, 23.12, 'x1', w=1.8, d=.5)
    line('chair', [(x, 21.5) for x in (36.05, 36.95, 37.85, 38.75)], 'y1'); line('chair', [(34.77, 22.7), (34.77, 23.55)], 'x1'); line('chair', [(40.03, 22.7), (40.03, 23.55)], 'x0')
    put('podium', 40.4, 25.2, 'y0', w=.7, d=.5); line('cabinet', [(33.42, 21.2), (33.42, 25.4)], 'x1', h=.85); put('plant', 41.7, 25.7)

    room = '113-2 事務組開標室'                                     # 44.66-53.06 x 10.96-15.4
    put('meeting', 49.0, 13.15, 'y1', w=4.2, d=1.25); line('chair', [(x, 12.2) for x in row(47.4, 5, .8)], 'y1'); line('chair', [(x, 14.1) for x in row(47.4, 5, .8)], 'y0'); put('chair', 46.55, 13.15, 'x1')
    put('whiteboard', 48.4, 15.36, 'y0', w=2.4, d=.05, h=1.2, z=.9); line('cabinet', [(51.6, 15.15), (52.55, 15.15)], 'y0'); put('plant', 52.75, 11.3); put('clock', 47.5, 10.99, 'y1', z=2.5)

    room = '113-1 總務處環安組'                                     # 44.66-53.06 x 15.56-20.46
    pod(49.2, 17.95, 2); line('cabinet', [(x, 15.82) for x in row(47.4, 4, .92)], 'y1'); line('cabinet', [(x, 20.21) for x in row(47.6, 3, .92)], 'y0', h=.85)
    put('whiteboard', 48.5, 20.42, 'y0', w=1.8, d=.05, h=1.1, z=1.1); put('printer', 52.65, 20.05, 'y0'); put('plant', 52.75, 16.3)

    room = '111 衛保組'                                             # 55.84-64.26 x 30.62-40.42
    line('bed', [(63.18, y) for y in (32.0, 34.2, 36.4)], 'x0'); line('curtain', [(63.1, y) for y in (33.1, 35.3, 37.5)], 'y1', w=2.1, d=.06, h=2.1)
    line('medicine', [(x, 30.85) for x in (59.75, 60.67, 61.59)], 'y1'); put('basin', 62.5, 30.9, 'y1'); put('scale', 57.5, 30.95, 'y1')
    put('desk', 58.3, 33.1, 'y0'); put('task', 58.3, 32.4, 'y1'); put('chair', 58.3, 33.8, 'y0'); put('bench', 56.15, 35.2, 'x1')
    pod(59.2, 37.4, 2); line('cabinet', [(x, 40.17) for x in row(58.4, 5, .92)], 'y0'); put('plant', 63.95, 40.05)

    room = '109 軍訓室'                                             # 55.84-64.26 x 40.62-50.22
    pod(59.5, 43.7, 3); pod(59.5, 47.3, 3); line('cabinet', [(x, 40.88) for x in row(58.0, 6, .92)], 'y1'); line('cabinet', [(x, 49.97) for x in row(58.0, 5, .92)], 'y0')
    put('sofa', 63.64, 45.4, 'x0', w=1.7, d=.8); put('coffee', 62.6, 45.4, 'x0', w=1.0, d=.5); put('printer', 63.7, 49.72, 'y0'); put('plant', 63.8, 41.05)

    room = '107 創新學習組資訊室'                                   # 55.84-64.26 x 50.46-55.16, cut corner at the south-west
    line('server', [(x, 50.95) for x in (60.7, 61.32, 61.94)], 'y1'); line('cabinet', [(58.6, 50.72), (59.52, 50.72)], 'y1')
    line('desk', [(x, 54.44) for x in (58.9, 60.24, 61.58)], 'y0'); line('task', [(x, 53.74) for x in (58.9, 60.24, 61.58)], 'y1'); put('rack', 63.98, 54.28, 'x0', w=1.0)

    room = '106-2 生輔組課外組'                                     # 44.66-53.22 x 40.62-46.52
    pod(48.5, 43.3, 3); line('cabinet', [(x, 40.88) for x in row(45.6, 6, .92)], 'y1'); put('sofa', 48.0, 46.08, 'y0', w=1.8, d=.8); put('bulletin', 48.2, 46.48, 'y0', w=3.0, d=.05, h=1.1, z=1.1)
    put('printer', 52.65, 46.1, 'y0'); line('cabinet', [(50.6, 46.27), (51.52, 46.27)], 'y0', h=.85); put('plant', 45.0, 41.7)

    room = '106-1 學生事務晤談室'                                   # 44.54-53.22 x 46.62-50.22
    put('sofa', 47.4, 47.05, 'y1', w=1.8, d=.8); put('sofa', 47.4, 49.78, 'y0', w=1.8, d=.8); put('coffee', 47.4, 48.42, 'y1')
    put('meeting', 50.9, 48.1, 'y1', w=1.0, d=.9); put('chair', 50.9, 47.35, 'y1'); put('chair', 50.9, 48.85, 'y0'); line('bookcase', [(44.75, 47.4), (44.75, 48.32)], 'x1', h=1.6); put('plant', 44.95, 49.75); put('plant', 52.85, 46.95)

    room = '104 電信室'                                             # 44.52-53.22 x 50.46-55.16
    line('server', [(x, 52.7) for x in row(46.9, 8, .62)], 'y1'); put('patch', 48.6, 50.51, 'y1', w=4.4, d=.08, h=1.5, z=.7); put('cabinet', 44.78, 51.3, 'x1'); put('desk', 52.8, 54.0, 'x0'); put('task', 52.1, 54.0, 'x1')

    room = '101 教務處燕巢教務組辦公室'                             # 26.42-36.16 x 57.8-66.46
    put('counter', 31.2, 60.1, 'y0', w=6.6, d=.6, h=1.05); line('task', [(x, 60.95) for x in (28.8, 30.5, 32.2, 33.9)], 'y0'); put('bench', 31.2, 58.12, 'y1'); pod(29.5, 63.7, 2); pod(33.1, 63.7, 2)
    line('cabinet', [(26.68, y) for y in row(61.9, 4, .92)], 'x1'); line('cabinet', [(35.9, y) for y in row(61.9, 3, .92)], 'x0'); line('cabinet', [(x, 66.2) for x in row(28.5, 6, .92)], 'y0', h=.85); put('printer', 35.8, 65.3, 'x0'); put('plant', 26.75, 66.1)

    room = '103 總務處辦公室'                                       # 44.66-53.16 x 57.8-66.4
    put('counter', 48.9, 60.1, 'y0', w=5.6, d=.6, h=1.05); line('task', [(x, 60.95) for x in (47.0, 48.7, 50.4)], 'y0'); put('bench', 48.9, 58.12, 'y1'); pod(47.55, 63.6, 2); pod(50.65, 63.6, 2)
    line('cabinet', [(44.9, y) for y in row(61.9, 4, .92)], 'x1'); line('cabinet', [(52.92, y) for y in row(61.9, 3, .92)], 'x0'); line('cabinet', [(x, 66.15) for x in (46.36, 47.28, 48.2, 49.65, 50.57, 51.49)], 'y0', h=.85); put('printer', 52.8, 65.3, 'x0')

    room = '105 事務組辦公室'                                       # 53.4-58.66 x 57.8-66.46
    pod(56.05, 61.9, 3, 'y'); line('cabinet', [(53.64, y) for y in row(60.0, 5, .92)], 'x1'); line('cabinet', [(x, 66.13) for x in row(54.7, 3, .92)], 'y0', h=.85); put('printer', 58.1, 65.85, 'x0'); put('plant', 53.7, 58.65)

    room = '102-1 教務長室'                                         # 26.42-31.36 x 46.3-55.16
    put('execdesk', 28.9, 48.55, 'y0'); put('exec', 28.9, 47.55, 'y1'); line('chair', [(28.4, 49.45), (29.4, 49.45)], 'y0'); line('bookcase', [(31.17, y) for y in (47.4, 48.32, 49.24)], 'x0')
    put('sofa', 30.93, 52.0, 'x0', w=1.8, d=.8); put('sofa', 29.75, 53.75, 'y0', w=.95, d=.8); put('coffee', 29.75, 52.0, 'x0'); line('cabinet', [(26.66, 50.6), (26.66, 51.52)], 'x1', h=.85); put('plant', 26.95, 46.75)

    room = '102-2 燕巢教務組資料室'                                 # 31.56-36.34 x 46.3-55.16
    for y in (47.6, 49.1, 50.6, 52.1): line('archive', [(x, y) for x in (32.05, 32.95, 33.85)], 'y1')
    line('cabinet', [(36.1, y) for y in row(47.4, 4, .92)], 'x0'); put('folding', 33.0, 54.0, 'y0', w=1.5, d=.6); put('chair', 33.0, 53.42, 'y1')

    room = '114 學務處器材室'                                       # 26.4-29.34 x 34.76-40.14
    line('rack', [(26.69, y) for y in (35.45, 36.68, 37.91)], 'x1'); line('rack', [(29.06, y) for y in (35.45, 36.68, 37.91)], 'x0'); put('boxes', 27.88, 35.25, 'y1')

    room = '117 演講廳控制室'                                       # 26.4-29.34 x 28.12-32.84; its windows look into the hall
    put('mixer', 27.1, 30.4, 'x1', w=3.2, d=.8); line('task', [(27.8, 29.6), (27.8, 31.2)], 'x0'); line('server', [(28.88, 28.48), (28.88, 29.1)], 'x0', h=1.7)

    room = '116 鋼琴練習教室'                                       # 26.4-29.34 x 20.82-26.24
    put('piano', 26.74, 23.4, 'x1'); put('stool', 27.45, 23.4, 'x1'); put('stand', 28.6, 22.6, 'x0'); put('bookcase', 28.85, 21.02, 'y1', h=.9); put('chair', 29.05, 24.3, 'x0')

    room = '營繕組儲藏室'                                           # 39.56-44.3 x 46.58-48.46
    put('rack', 41.4, 46.88, 'y1', h=1.05); put('rack', 43.0, 46.88, 'y1'); put('boxes', 41.75, 48.0, 'y0', w=.9, d=.7)

    room = '郵局'                                                   # 53.34-59.1 x 20.46-25.84
    put('counter', 57.05, 22.95, 'y1', w=3.9, d=.6, h=1.05); line('task', [(56.0, 22.1), (57.7, 22.1)], 'y1'); line('cabinet', [(x, 20.72) for x in row(55.0, 4, .92)], 'y1', h=.85)
    put('lockers', 53.6, 22.7, 'x1', w=2.4, d=.45, h=1.8); put('bench', 58.72, 24.7, 'x0')

    room = '演講廳空調機房'
    put('ahu', 4.2, 23.0, 'y0', w=2.2, d=1.2, h=1.9)

    room = '全家超商A區'                                            # 1.46-6.66 x 36.52-40.66 (118)
    line('rack', [(1.74, y) for y in (37.45, 38.53, 39.6)], 'x1', w=1.05); line('rack', [(3.1, 36.8), (4.33, 36.8)], 'y1'); put('boxes', 3.7, 40.1, 'y0')

    room = '全家超商B區'                                            # 8.64-16.1 x 40.36-50.08, street doors in the south front
    line('fridge', [(x, 40.78) for x in row(9.1, 7, .8)], 'y1'); line('gondola', [(x, 43.7) for x in (10.3, 12.1, 13.9)], 'x1', w=2.6, d=.9, h=1.45)
    put('checkout', 14.35, 47.7, 'x0', w=2.6, d=.6, h=.95); put('backbar', 15.82, 47.7, 'x0', w=2.6, d=.5, h=2.1)
    for y in (47.0, 48.7): put('meeting', 9.7, y, 'y1', w=.75, d=.7); put('chair', 9.05, y, 'x1'); put('chair', 10.35, y, 'x0')

    room = '全家超商C區'                                            # 16.3-23.7 x 40.36-43.62
    line('rack', [(x, 43.33) for x in row(17.3, 5, 1.24)], 'y0'); line('boxes', [(18.6, 41.0), (20.0, 41.0)], 'y1'); put('cabinet', 23.43, 42.0, 'x0')

    room = '108 視聽教室'                                           # seats as drawn, facing the east wall
    put('board', 52.72, 35.0, 'x0', w=6.0, d=.08, h=1.2, z=.9); put('roller', 52.6, 35.0, 'x0', w=5.0, d=.1, z=2.75); put('podium', 51.15, 35.1, 'x1', w=1.4, d=.6)
    cols = [(48.0, 0.0, 11), (46.9, 0.0, 11), (45.8, 0.0, 12)] + [(44.7 - i * 1.1, .12 * (i + 1), 13) for i in range(8)]
    for xc, hc, n in cols:
        ya, yb = (32.4, 38.0) if n <= 11 else (31.9, 38.5); pitch = (yb - ya) / n
        for j in range(n): put('theatre', xc + .13, ya + (j + .5) * pitch, 'x1', w=round(pitch - .03, 3), z=round(hc, 3))
    return out


STAGE_803 = .15   # estimated platform height (the sheet draws its outline only)
def rooms_8f(risers, rise):
    """803 階梯教室 (user 2026-12-24): lectern and the nine rows of 13 seats as drawn, facing the west platform; a seat stands on the tier its row is drawn on."""
    seat = lambda x, y: {'p': 'theatre', 'at': [round(x, 3), round(y, 3)], 'f': 'x0', 'w': .42, 'd': .48, 'z': round(rise * sum(x > r for r in risers), 3), 'room': '803 階梯教室'}
    out = [{'p': 'podium', 'at': [25.015, 62.05], 'f': 'x1', 'w': 1.38, 'd': .51, 'h': 1.0, 'z': STAGE_803, 'room': '803 階梯教室'}]
    for x in (27.34, 28.24, 29.26, 30.25, 31.26, 32.25, 33.24, 34.26, 35.25):   # front edge of each drawn row; the backrest stays clear of the next riser
        out += [seat(x + .175, 59.24 + .4517 * j) for j in range(13)]
    for q in out:
        if not q.get('z'): q.pop('z', None)
    return out

def footprint(it):
    w, d = (it['w'], it['d']) if it['f'][0] == 'y' else (it['d'], it['w']); x, y = it['at']
    return [round(x - w / 2, 3), round(y - d / 2, 3), round(x + w / 2, 3), round(y + d / 2, 3)]


def blocks(items): return [footprint(it) for it in items if it['p'] not in WALL]
