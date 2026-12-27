"""Rooms behind permanently closed doors (user 2026-12-27): not offered by 找教室, opaque windows, no furniture drawn.

Splices only flags into the committed interior.json files (idempotent; both interior builders call apply() last):
  spaces[].closed        room search leaves the room out
  windows[].opaque       the pane is frosted / solid instead of clear glass
  floors[].closedRooms   {name, ring}: the runtime draws no furniture inside (the furniture data stays, so a room can be reopened here)
  floors[].leafStyles    one style per doorLeaves entry: 'wood' or 'steel' (louvred plant-room door)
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
B01_EAST = [59.025, 55.31, 59.115, 57.6]   # B01's second pair of doors, on the 乙梯 side: shut with the room


def to_drawing(data, x, z):
    t = data['transform']; a, b = t['a'], t['b']; x -= t['tx']; z -= t['tz']; n = a * a + b * b
    return (a * x + b * z) / n, (a * z - b * x) / n


def room(floor, point):
    """The free area round a point, cut off by walls, windows and every door line."""
    solid = [box(*r[:4]) for k in ('walls', 'blockOnly', 'lintels', 'doorLeaves') for r in floor.get(k, [])]
    solid += [box(*s['rect']) for s in floor.get('sills', []) if not s.get('wc')] + [box(*s['rect']) for s in floor.get('heads', [])]
    solid += [LineString([w['a'], w['b']]).buffer(.06) for w in floor.get('windows', []) if w['a'] != w['b']]
    solid += [LineString(d['drawing']).buffer(.06, cap_style=2) for d in floor.get('doors', []) if d.get('drawing')]
    free = Polygon(floor['outline']).difference(unary_union(solid).buffer(.03, join_style=2))
    for p in getattr(free, 'geoms', [free]):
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


def apply_swallow(data):
    for floor in data['floors'] + data.get('upperFloors', []):
        whole = floor['label'] == 'B1'
        for s in floor['spaces']:
            if whole or s['name'].startswith(SWALLOW_STORES.get(floor['label'], '#')) or any(k in s['name'] for k in ('甲梯', '丙梯')): s['closed'] = True
        if whole: floor['closedRooms'] = [{'name': 'B1', 'ring': [list(p) for p in floor['outline']]}]
        floor['leafStyles'] = ['steel' if whole else 'wood'] * len(floor.get('doorLeaves') or [])
    return data


if __name__ == '__main__':
    for key, apply in (('zhili', apply_zhili), ('swallow-restaurant', apply_swallow)):
        path = ROOT / f'buildings/{key}/interior.json'; data = apply(json.loads(path.read_text()))
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
        for f in data['floors'] + data.get('upperFloors', []):
            for c in f.get('closedRooms', []): print(key, f['label'], c['name'], round(Polygon(c['ring']).area, 1), 'm2')
            if f.get('closedRooms'): print('  opaque windows', sum(1 for w in f['windows'] if w.get('opaque')), 'leaves', f['leafStyles'])
            print('  not in room search', [s['name'] for s in f['spaces'] if s.get('closed')]) if any(s.get('closed') for s in f['spaces']) else None
