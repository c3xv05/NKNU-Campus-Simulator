"""Redraw the simulator's own floor plans from the game data; no source sheet is read or needed.

    python3 scripts/draw-simulator-plans.py          (needs Pillow)

Output
- buildings/<id>/plans/<floor>.svg: plans of the floors whose original sheets are not published by the
  school and are therefore kept out of the repository (docs/floor-plan-sources.md).
- the backdrops of the two editor pages that used to be pictures of those sheets:
  buildings/foresight/editor/standard-floor.png (plan.json units) and buildings/zhili/editor/{B1,1F}.png
  (bounds and scale of editor/meta.json). The other Zhili backdrops come from published sheets.

Rooms are labelled by number or general use only: no office names, no plant or telecom rooms.
"""
import json, math, re
from html import escape
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS = ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/System/Library/Fonts/PingFang.ttc',
         '/System/Library/Fonts/STHeiti Medium.ttc']
WALL, THIN, GLASS, DOOR, STAIR, TEXT = '#4d4a46', '#8b857c', '#7d97a5', '#a9745e', '#b5aea3', '#5b564f'
PRIVATE = re.compile('機房|電信|資訊|配電|機械|瓦斯|水塔|空調')
GENERAL = re.compile('走廊|門廳|梯廳|電梯|廁|梯$|挑空|停車場|車道|演講廳|階梯教室|座位|交誼|洗衣|K書')


def load(path): return json.loads((ROOT / path).read_text(encoding='utf8'))


def label(space):
    name = space.get('name') or ''
    if PRIVATE.search(name): return ''
    number = space.get('num') or (re.match(r'(?:SR)?[A-Z]?\d{2,3}(?:-\d)?(?![\dF])', name) or [''])[0]
    if number: return str(number)
    return re.sub(r'^(B1|\dF) ', '', name) if GENERAL.search(name) else ''


class Sheet:
    """Shapes in drawing units, written as SVG or drawn on a grey bitmap."""
    def __init__(self): self.items = []
    def poly(self, pts, fill=None, line=None, w=0.03): self.items.append(('p', [tuple(p[:2]) for p in pts], fill, line, w))
    def region(self, rings, fill): self.items.append(('r', [tuple(q[:2]) for ring in rings for q in ring + ring[:1]], fill, None, rings))
    def rect(self, r, fill=None, line=None, w=0.03): self.poly([(r[0], r[1]), (r[2], r[1]), (r[2], r[3]), (r[0], r[3])], fill, line, w)
    def seg(self, a, b, color, w): self.items.append(('l', [tuple(a[:2]), tuple(b[:2])], None, color, w))
    def text(self, at, s, size):
        if s: self.items.append(('t', [tuple(at)], s, TEXT, size))

    def svg(self, path, title, unit=1.0):
        pts = [p for i in self.items for p in i[1]]; m = 2 / unit
        x0, y0 = min(p[0] for p in pts) - m, min(p[1] for p in pts) - m * 2
        x1, y1 = max(p[0] for p in pts) + m, max(p[1] for p in pts) + m
        k = 16 * unit; f = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
        P = lambda p: f'{f((p[0] - x0) * k)},{f((p[1] - y0) * k)}'
        out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f((x1 - x0) * k)} {f((y1 - y0) * k)}" font-family="sans-serif">',
               f'<title>{escape(title)}</title><rect width="100%" height="100%" fill="#faf8f4"/>',
               f'<text x="16" y="28" font-size="18" fill="{TEXT}">{escape(title)}</text>']
        for kind, q, fill, line, w in self.items:
            if kind == 't':
                x, y = P(q[0]).split(',')
                out.append(f'<text x="{x}" y="{y}" font-size="{f(w * k)}" text-anchor="middle" dominant-baseline="middle" fill="{line}">{escape(fill)}</text>')
            elif kind == 'r':
                out.append(f'<path d="{"".join("M" + " ".join(map(P, ring)) + "Z" for ring in w)}" fill="{fill}" fill-rule="evenodd"/>')
            else:
                stroke = f' stroke="{line}" stroke-width="{max(w * k, .5):.2f}"' if line else ''
                out.append(f'<path d="M{" ".join(map(P, q))}{"Z" if kind == "p" else ""}" fill="{fill or "none"}"{stroke}/>')
        path.parent.mkdir(exist_ok=True); path.write_text('\n'.join(out) + '\n</svg>\n', encoding='utf8')
        print(path.relative_to(ROOT), path.stat().st_size // 1024, 'KB')

    def png(self, path, size, origin, k):
        S = 2; im = Image.new('L', (size[0] * S, size[1] * S), 255); d = ImageDraw.Draw(im)
        file = next(p for p in FONTS if Path(p).exists())
        for kind, q, fill, line, w in self.items:
            q = [((x - origin[0]) * k * S, (y - origin[1]) * k * S) for x, y in q]
            if kind == 't': d.text(q[0], fill, font=ImageFont.truetype(file, int(w * k * S)), fill=60, anchor='mm')
            elif kind == 'l': d.line(q, fill=line, width=max(2, round(w * k * S)))
            else:
                if fill: d.polygon(q, fill=fill)
                if line: d.line(q + q[:1], fill=line, width=max(2, round(w * k * S)))
        path.parent.mkdir(exist_ok=True); im.resize(size, Image.LANCZOS).save(path, optimize=True)
        print(path.relative_to(ROOT), path.stat().st_size // 1024, 'KB')


def rigid(t):
    """World x, z -> drawing metres for the transforms of the building interiors."""
    return lambda p: (t['a'] * (p[0] - t['tx']) + t['b'] * (p[1] - t['tz']), -t['b'] * (p[0] - t['tx']) + t['a'] * (p[1] - t['tz']))


def framed(data, floor, elevators=()):
    """致理 and 歸燕食巢: axis-aligned drawing rectangles."""
    s = Sheet(); local = rigid(data['transform'])
    s.poly(floor['outline'], '#ffffff', THIN, .04)
    for st in floor['stairs']:
        for t in st['treads']: s.rect(t['rect'], None, STAIR, .03)
    for f in floor['furniture']:
        if not PRIVATE.search(f.get('room') or '') and 'r' in f: s.rect(f['r'], None, '#d8d2c8', .02)
    for b in floor['sills']: s.rect(b['rect'], THIN)
    for r in floor['walls']: s.rect(r, WALL)
    for g in floor.get('diagWalls', []): s.seg(g['a'], g['b'], WALL, g['w'])
    for w in floor['windows']: s.seg(w['a'], w['b'], GLASS, .1)
    for d in floor['doors'] + floor['exits']: s.seg(local(d['line'][0]), local(d['line'][1]), DOOR, .08)
    for e in elevators:
        x0, y0, x1, y1 = e['shaft']; s.rect(e['shaft'], None, THIN, .05)
        s.seg((x0, y0), (x1, y1), THIN, .03); s.seg((x0, y1), (x1, y0), THIN, .03)
    for sp in floor['spaces']:
        if sp.get('anchor'): s.text(local(sp['anchor']), label(sp), .75)
    return s


def dormitory(data, group, title_floor):
    """燕窩: prisms cut 1.2 m above the floor."""
    s = Sheet(); local = rigid(data['transform']); cut = 1.2
    colour = {'glass': GLASS, 'wood': '#cdb9a5', 'tread': STAIR, 'rail': THIN, 'frame': THIN}
    for p in group['prisms']:
        lo, hi = p['y0'], p['y1']
        if p['m'] in ('ceiling', 'roof') or not (lo <= cut <= hi or p['m'] in ('tread', 'wood') and 0 <= lo < 2): continue
        rings = [[local(q) for q in ring] for ring in p['p']]
        if p['m'] in ('tread', 'wood'): s.poly(rings[0], None, colour[p['m']], .03)
        else: s.region(rings, colour.get(p['m'], WALL))
    for l in group['labels']:
        name = l['n'].replace('{f}', title_floor)
        s.text(local(l['at']), label({'name': name}), .75)
    return s


def jiyuan(plan, interior, index):
    """霽遠樓 in plan.json units; the drawn walls are the ones built in the game."""
    s = Sheet(); pl = plan['placement']; floor = interior['floors'][index]
    c, n = math.cos(pl['angle']), math.sin(pl['angle']); u = 1 / pl['scale']
    def local(p):
        x, z = (p[0] - pl['origin'][0]) * u, (p[1] - pl['origin'][1]) * u
        return (x * c + z * n) * pl.get('xSign', 1) + pl['sourceOrigin'][0], x * n - z * c + pl['sourceOrigin'][1]
    for r in floor['spaces']: s.poly([local(p) for p in r['ring']], '#ffffff', '#cfc9bf', 1)
    for st in floor['stairs']:
        for t in st['treads']:
            s.poly([local(p) for p in t['ring']], None, STAIR, 1)
    for a, b in floor['walls'] + floor['partitions']: s.seg(local(a), local(b), WALL, 3)
    for w in floor['windows'] + floor['innerWindows']: s.seg(local(w[0]), local(w[1]), GLASS, 2.4)
    for d in floor['doors']: s.seg(local(d['line'][0]), local(d['line'][1]), DOOR, 2)
    for p in floor['columns']:
        s.poly([local(q) for q in p], WALL)
    for r in floor['spaces']:
        if r['kind'] != 'bathroom': s.text(local(r['center']), label(r), 15)
    return s


def main():
    z, meta = load('buildings/zhili/interior.json'), load('buildings/zhili/editor/meta.json')
    k = meta['pxPerMetre']; x0, y0, x1, y1 = meta['bounds']
    for f in z['floors']:
        if f['label'] not in ('B1', '1F'): continue
        s = framed(z, f, z['elevators'])
        s.svg(ROOT / f'buildings/zhili/plans/{f["label"]}.svg', f'致理大樓 {f["label"]}　模擬器重繪示意圖（非學校原圖）')
        s.png(ROOT / f'buildings/zhili/editor/{f["label"]}.png', ((x1 - x0) * k, (y1 - y0) * k), (x0, y0), k)
    r = load('buildings/swallow-restaurant/interior.json')
    for f in r['floors']:
        if f['label'] in ('B1', '1F', '2F'):
            framed(r, f).svg(ROOT / f'buildings/swallow-restaurant/plans/{f["label"]}.svg', f'歸燕食巢 {f["label"]}　模擬器重繪示意圖（非學校原圖）')
    d = load('buildings/swallow-dorm/interior.json')
    for key, name, num in (('B1', 'B1', 'B'), ('1F', '1F', '1'), ('typ', '2F-6F', '2'), ('7F', '7F', '7')):
        g = next(g for g in d['groups'] if g['key'] == key)
        dormitory(d, g, num).svg(ROOT / f'buildings/swallow-dorm/plans/{name}.svg', f'燕窩 {name}　模擬器重繪示意圖（非學校原圖）')
    plan, inside = load('buildings/foresight/plan.json'), load('buildings/foresight/interior.json')
    unit = plan['placement']['scale']
    for i, name in ((0, '1F'), (1, '2F-5F')):
        s = jiyuan(plan, inside, i)
        s.svg(ROOT / f'buildings/foresight/plans/{name}.svg', f'霽遠樓 {name}　模擬器重繪示意圖（非學校原圖）', unit)
    s.png(ROOT / 'buildings/foresight/editor/standard-floor.png', (1800, 1350), (0, 0), 1)
    y = load('buildings/yongxu/building.json')['geometry']['drawingPlacement']; s = Sheet(); m = y['metresPerPixel']
    s.poly([(a * m, b * m) for a, b in y['pixelOutline']], '#ffffff', WALL, .25)
    s.svg(ROOT / 'buildings/yongxu/plans/outline.svg', '詠絮樓外框　模擬器重繪示意圖（非學校原圖）')


if __name__ == '__main__': main()
