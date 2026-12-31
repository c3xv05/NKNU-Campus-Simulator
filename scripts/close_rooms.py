"""Rooms behind permanently closed doors (user 2026-12-27): not offered by 找教室, opaque windows, no furniture drawn.

Splices only flags into the committed interior.json files (idempotent; both interior builders call apply() last):
  spaces[].closed        room search leaves the room out
  windows[].opaque       the pane is frosted / solid instead of clear glass
  floors[].closedRooms   {name, ring}: the runtime draws no furniture inside (the furniture data stays, so a room can be reopened here)
  floors[].leafStyles    one style per doorLeaves entry: 'wood', 'steel' (louvred plant-room door) or 'shutter' (rolling shutter, down)
Run: python3 scripts/close_rooms.py
"""
import json
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
# name -> (a point inside the room in drawing metres or None = its search anchor, door style); None = nothing inside to hide (search only)
ZHILI = {
    'B1': {'B01 保管組倉庫': ((50, 58), 'steel'), 'B02 配電室': ((14, 57), 'steel'), 'B03 機械室': None, 'B04 儲藏室': None,
           'B06 機房': (None, 'steel'), 'B07 空調機房': (None, 'steel'), },
    '1F': {'104 電信室': (None, 'steel'), '113-1 總務處環安組': (None, 'wood'), '113-2 事務組開標室': (None, 'wood'), '114 學務處器材室': (None, 'wood'),
           '117 事務組演講廳': (None, 'wood'), '營繕組儲藏室': (None, 'wood'), '演講廳空調機房': ((2.2, 22), 'steel')},
    '2F': {'208 茶水間': (None, 'wood'), '214': (None, 'wood')},
}
# 歸燕食巢: the whole B1 lies behind closed doors; on the other floors the storerooms, and the halls of 甲梯 / 丙梯 behind their fire doors (search only).
SWALLOW_STORES = {'1F': '108', '2F': '207', '3F': '307', '4F': '407'}
# 高斯 (user 2026-12-30: ordinary players stay out of the places students do not belong in; the choice was left to the developer): plant and shelter
# rooms, stores, the workshop, research laboratories and the staff lounge. Course laboratories, classrooms, the reading room, the department office,
# the 系學會 and the professors' 研究室 (206, 6F, 7F; user: 教授研究室先不用關) stay open. Name = the room number, or the space's name where the sheet gives none.
GAUSS = {
    'B1': {'B1': 'shutter', 'B2': 'steel', 'B3': 'steel', 'B4': 'wood', 'B5': 'shutter', 'B6': 'steel', 'B7': 'wood', 'B8': 'steel', 'B9': 'steel', 'B11': 'wood', '器材室': 'wood', '儲藏間': 'wood'},
    '1F': {'102': 'wood', '儲藏間': 'wood'},
    '2F': {'205': 'wood', '儲藏間': 'wood'},
    '3F': {'302': 'wood', '303': 'wood', '306': 'wood', '氦氣回收室': 'steel', '儲藏間': 'wood'},
    '4F': {'401': 'wood', '儲藏間': 'wood'},
    '5F': {'504': 'wood', '507': 'wood', '儲藏室': 'wood', '儲藏間': 'wood'},
    '6F': {'601': 'wood', '619': 'wood', '儲藏間': 'wood'},
    '7F': {'701': 'wood', '719': 'wood', '儲藏間': 'wood'},
}
# 寰宇 (user 2026-12-30: 「檢視一下有哪些是比較不適合學生進入的地方」, the choice is the developer's): chemicals, gas, plant and stores,
# the projection booth, prep rooms (副室), measuring instruments and the professors' research laboratories. Lecture rooms, teaching
# laboratories, 專題研究室, the reading room, the department office, the student association and (user, same day) the professors' rooms stay open. The plate over a closed door shows the number only.
HUANYU_WOOD = {'2F': '202 206 213 214', '3F': '309 310 311 313', '4F': '401 402 403 404 405 406 407 408 409 410 413 414',
               '5F': '502 506 509 510 514 516 519', '6F': '602 606 609 610 614 616 619'}
HUANYU_STEEL = {'1F': '102 109 110 111 112 113 114 115 116', '2F': '210 216 217', '3F': '314 315', '4F': '415 416', '5F': '521 522', '6F': '621 622'}
B01_EAST = [59.025, 55.31, 59.115, 57.6]   # B01's second pair of doors, on the 乙梯 side: shut with the room


def to_drawing(data, x, z):
    t = data['transform']; a, b = t['a'], t['b']; x -= t['tx']; z -= t['tz']; n = a * a + b * b
    return (a * x + b * z) / n, (a * z - b * x) / n


def room(floor, point, slit=0):
    """The free area round a point, cut off by walls, windows and every door line; gaps narrower than 2 x `slit` count as closed."""
    solid = [box(*r[:4]) for k in ('walls', 'blockOnly', 'lintels', 'doorLeaves') for r in floor.get(k, [])]
    solid += [box(*s['rect']) for s in floor.get('sills', []) if not s.get('wc')] + [box(*s['rect']) for s in floor.get('heads', [])]
    solid += [LineString([w['a'], w['b']]).buffer(.06) for w in floor.get('windows', []) if w['a'] != w['b']]
    solid += [box(*floor['ringDoors'][i]) for i in range(len(floor.get('ringDoors', [])))]
    solid += [LineString(d['drawing']).buffer(.06, cap_style=2) for d in floor.get('doors', []) if d.get('drawing')]
    free = Polygon(floor['outline']).difference(unary_union(solid).buffer(.03 + slit, join_style=2))
    for p in getattr(free, 'geoms', [free]):
        if slit: p = p.buffer(slit, join_style=2)
        if p.buffer(.05).contains(Point(point)): return p
    raise SystemExit(f'no room at {point}')


def apply_zhili(data):
    for floor in data['floors']:
        rooms = ZHILI.get(floor['label'])
        if not rooms: continue
        if floor['label'] == 'B1' and B01_EAST not in floor['doorLeaves']: floor['doorLeaves'].append(B01_EAST)
        shapes = []
        for name, entry in rooms.items():
            space = next((s for s in floor['spaces'] if s['name'] == name), None)
            if space: space['closed'] = True
            if entry is None: continue
            point, style = entry
            shapes.append((name, room(floor, point or to_drawing(data, *space['anchor'])), style))
        floor['closedRooms'] = [{'name': n, 'ring': [[round(x, 2), round(y, 2)] for x, y in p.exterior.simplify(.05).coords[:-1]]} for n, p, _ in shapes]
        for w in floor['windows']:
            mid = [(w['a'][i] + w['b'][i]) / 2 for i in (0, 1)]
            if any(p.buffer(.05).contains(Point(mid[0] + w['normal'][0] * s, mid[1] + w['normal'][1] * s)) for s in (.35, -.35) for _, p, _ in shapes): w['opaque'] = True
        floor['leafStyles'] = ['steel' if floor['label'] == 'B1' else min(shapes, key=lambda s: s[1].distance(box(*r)))[2] for r in floor['doorLeaves']]
    return data


def apply_huanyu(data):
    for floor in data['floors']:
        style = {n: s for table, s in ((HUANYU_WOOD, 'wood'), (HUANYU_STEEL, 'steel')) for n in table.get(floor['label'], '').split()}
        if not style: continue
        floor.setdefault('doorLeaves', []); styles = floor.setdefault('leafStyles', []); lines = []
        for d in floor['doors']:
            a, b = (to_drawing(data, *p) for p in d['line']); ax = 0 if abs(b[0] - a[0]) > abs(b[1] - a[1]) else 1; c = (a[1 - ax] + b[1 - ax]) / 2
            q = [0, 0, 0, 0]; q[ax], q[ax + 2] = sorted((a[ax], b[ax])); q[1 - ax], q[3 - ax] = c - .025, c + .025; q = [round(v, 3) for v in q]
            lines.append(box(q[0] - .08, q[1] - .08, q[2] + .08, q[3] + .08))
            if d['name'] not in style: continue
            d['closed'], d['label'] = True, d['name']
            if q not in floor['doorLeaves']: floor['doorLeaves'].append(q); styles.append(style[d['name']])
        solid = [box(*w[:4]) for k in ('walls', 'lintels') for w in floor[k]] + [box(*s['rect']) for k in ('sills', 'heads') for s in floor[k] if not s.get('wc')] + lines
        solid += [LineString([w['a'], w['b']]).buffer(.12, cap_style=3) for w in floor['windows']]
        free = Polygon(floor['outline']).difference(unary_union(solid).buffer(.03, join_style=2)); shapes = []
        for n in style:
            s = next(s for s in floor['spaces'] if s['num'] == n); s['closed'] = True; at = Point(to_drawing(data, *s['anchor']))
            shapes.append((s['name'], next(g for g in getattr(free, 'geoms', [free]) if g.buffer(.05).contains(at))))
        floor['closedRooms'] = [{'name': n, 'ring': [[round(x, 2), round(y, 2)] for x, y in g.exterior.simplify(.05).coords[:-1]]} for n, g in shapes]
        for w in floor['windows']:
            mid = [(w['a'][i] + w['b'][i]) / 2 for i in (0, 1)]
            if any(g.buffer(.05).contains(Point(mid[0] + w['normal'][0] * s, mid[1] + w['normal'][1] * s)) for s in (.35, -.35) for _, g in shapes): w['opaque'] = True
    return data


def apply_swallow(data):
    for floor in data['floors'] + data.get('upperFloors', []):
        whole = floor['label'] == 'B1'
        for s in floor['spaces']:
            if whole or s['name'].startswith(SWALLOW_STORES.get(floor['label'], '#')) or any(k in s['name'] for k in ('甲梯', '丙梯')): s['closed'] = True
        if whole: floor['closedRooms'] = [{'name': 'B1', 'ring': [list(p) for p in floor['outline']]}]
        floor['leafStyles'] = ['steel' if whole else 'wood'] * len(floor.get('doorLeaves') or [])
    return data


def apply_gauss(data):
    """Closed doors, and what the plate over each door says (`sign`): number and name, the number alone on a closed room, nothing without a number."""
    for floor in data['floors']:
        rooms, leaves, styles, every = GAUSS[floor['label']], [], [], []
        for s in floor['spaces']: s.pop('closed', None)
        for w in floor['windows']: w.pop('opaque', None)
        for d in floor['doors']:
            (x0, y0), (x1, y1) = (to_drawing(data, *p) for p in d['line']); flat = abs(x1 - x0) > abs(y1 - y0)
            h = .045; leaf = [min(x0, x1), (y0 + y1) / 2 - h, max(x0, x1), (y0 + y1) / 2 + h] if flat else [(x0 + x1) / 2 - h, min(y0, y1), (x0 + x1) / 2 + h, max(y0, y1)]
            leaf = [round(v, 3) for v in leaf]; every.append(leaf); shut = d['name'] in rooms; d.pop('sign', None); numbered = d['name'][-1:].isdigit()
            if shut: leaves.append(leaf); styles.append(rooms[d['name']])
            if shut or numbered: d['sign'] = {'code': d['name'] if numbered else '', **({} if shut else {'name': d['label'].removeprefix(d['name']).strip()})}
        names = {d['name'] for d in floor['doors']}; assert set(rooms) <= names, (floor['label'], set(rooms) - names)
        floor['doorLeaves'], floor['leafStyles'], floor['closedRooms'] = leaves, styles, []
        shapes = []; probe = {**floor, 'ringDoors': every}
        for s in floor['spaces']:
            if (s['num'] or s['name']) not in rooms: continue
            s['closed'] = True; p = room(probe, to_drawing(data, *s['anchor']), .2)
            if not any(p.equals(q) for q in shapes): shapes.append(p); floor['closedRooms'].append({'name': s['num'] or s['name'], 'ring': [[round(x, 2), round(y, 2)] for x, y in p.exterior.simplify(.05).coords[:-1]]})
        for w in floor['windows']:
            mid = [(w['a'][i] + w['b'][i]) / 2 for i in (0, 1)]
            if any(p.buffer(.05).contains(Point(mid[0] + w['normal'][0] * t, mid[1] + w['normal'][1] * t)) for t in (.35, -.35) for p in shapes): w['opaque'] = True
    return data


if __name__ == '__main__':
    for key, apply in (('zhili', apply_zhili), ('gauss', apply_gauss), ('swallow-restaurant', apply_swallow), ('huanyu', apply_huanyu)):
        path = ROOT / f'buildings/{key}/interior.json'; data = apply(json.loads(path.read_text()))
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
        for f in data['floors'] + data.get('upperFloors', []):
            for c in f.get('closedRooms', []): print(key, f['label'], c['name'], round(Polygon(c['ring']).area, 1), 'm2')
            if f.get('closedRooms'): print('  opaque windows', sum(1 for w in f['windows'] if w.get('opaque')), 'leaves', f.get('leafStyles'))
            print('  not in room search', [s['name'] for s in f['spaces'] if s.get('closed')]) if any(s.get('closed') for s in f['spaces']) else None
