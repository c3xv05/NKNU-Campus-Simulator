"""Base map for the drive's expanded map (user 2026-12-12: 地圖展開來後不要只有目前的路線，能展示出
更多的地圖，不然根本不知道現在在高雄的哪裡). Reads Overture Maps GeoParquet (anonymous S3, release
REL; transportation/base/divisions themes, derived from OpenStreetMap, ODbL 1.0) over BOX, keeps the
major roads (motorway .. tertiary), railways, rivers / water areas and the Kaohsiung district areas,
projects them into the common drive frame (scripts/build-drive-route.py FRAME_ORIGIN), simplifies
them (Douglas-Peucker) and writes routes/basemap.json. Only the 2D map uses it; nothing is built in 3D.
Needs pyarrow. Usage: python scripts/fetch-drive-basemap.py
"""
import json, math, struct, sys
from pathlib import Path

import pyarrow.fs as pafs
import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parents[1]
REL = 'overturemaps-us-west-2/release/2026-11-18.0/'
BOX = (120.24, 22.58, 120.46, 22.82)          # west, south, east, north
R = 6371008.8
FRAME_ORIGIN = (120.40432, 22.78178)          # = scripts/build-drive-route.py
ROAD_CLASSES = {'motorway': 4, 'trunk': 4, 'primary': 5, 'secondary': 6, 'tertiary': 8}
RAIL = {'standard_gauge', 'narrow_gauge', 'light_rail'}
WATER_AREA = {'ocean', 'sea', 'lake', 'reservoir', 'river', 'canal', 'basin', 'lagoon', 'bay', 'harbour', 'dock', 'moat'}
WATER_LINE = {'river', 'canal', 'stream', 'drain'}
RIVER_MIN_NAMED = 8000                        # m, named waterway kept on the map (keep_rivers)
s3 = pafs.S3FileSystem(anonymous=True, region='us-west-2')


def project(lon, lat):
    lon0, lat0 = FRAME_ORIGIN
    return (math.radians(lon - lon0) * R * math.cos(math.radians(lat0)), -math.radians(lat - lat0) * R)


def wkb(b):
    """Minimal WKB reader -> list of (kind, [rings or line]) in lon/lat."""
    out, pos = [], 0

    def geom():
        nonlocal pos
        bo = '<' if b[pos] == 1 else '>'; pos += 1
        t = struct.unpack_from(bo + 'I', b, pos)[0] % 1000; pos += 4
        def pts():
            nonlocal pos
            n = struct.unpack_from(bo + 'I', b, pos)[0]; pos += 4
            v = struct.unpack_from(bo + 'd' * 2 * n, b, pos); pos += 16 * n
            return list(zip(v[0::2], v[1::2]))
        if t == 2: out.append(('line', [pts()]))
        elif t == 3:
            n = struct.unpack_from(bo + 'I', b, pos)[0]; pos += 4
            out.append(('poly', [pts() for _ in range(n)]))
        elif t in (5, 6, 7):
            n = struct.unpack_from(bo + 'I', b, pos)[0]; pos += 4
            for _ in range(n): geom()
        elif t == 1: pos += 16
        else: raise ValueError(t)
    geom()
    return out


def simplify(p, tol):
    if len(p) < 3: return p
    if p[0] == p[-1] or math.hypot(p[0][0] - p[-1][0], p[0][1] - p[-1][1]) < 1e-6:   # closed ring: split at the farthest vertex
        q = p[:-1]
        if len(q) < 3: return q
        k = max(range(len(q)), key=lambda i: math.hypot(q[i][0] - q[0][0], q[i][1] - q[0][1]))
        return simplify(q[:k + 1], tol)[:-1] + simplify(q[k:] + [q[0]], tol)[:-1]
    keep = [False] * len(p); keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        a, c = stack.pop()
        (ax, az), (cx, cz) = p[a], p[c]; L = math.hypot(cx - ax, cz - az) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, c):
            d = abs((cx - ax) * (az - p[i][1]) - (ax - p[i][0]) * (cz - az)) / L
            if d > best: best, bi = d, i
        if best > tol: keep[bi] = True; stack += [(a, bi), (bi, c)]
    return [q for q, k in zip(p, keep) if k]


def flat(p):
    return [v for q in p for v in (round(q[0]), round(q[1]))]


def rows(theme, columns):
    """Row groups of a theme whose bbox statistics meet BOX."""
    W, S, E, N = BOX
    for info in s3.get_file_info(pafs.FileSelector(REL + theme)):
        if not info.path.endswith('.parquet'): continue
        f = pq.ParquetFile(s3.open_input_file(info.path)); md = f.metadata
        ix = {md.row_group(0).column(i).path_in_schema: i for i in range(md.num_columns)}
        hit = []
        for r in range(md.num_row_groups):
            g = md.row_group(r); st = lambda n: g.column(ix[n]).statistics
            if st('bbox.xmax').max >= W and st('bbox.xmin').min <= E and st('bbox.ymax').max >= S and st('bbox.ymin').min <= N: hit.append(r)
        if not hit: continue
        print(theme, info.path.split('/')[-1][:12], hit, file=sys.stderr)
        for row in f.read_row_groups(hit, columns=columns + ['bbox']).to_pylist():
            b = row['bbox']
            if b['xmax'] >= W and b['xmin'] <= E and b['ymax'] >= S and b['ymin'] <= N: yield row


def clip(ring, m=0.02):
    """Sutherland-Hodgman clip of a lon/lat ring to BOX (+ margin m degrees)."""
    W, S, E, N = BOX[0] - m, BOX[1] - m, BOX[2] + m, BOX[3] + m
    for inside, cut in ((lambda p: p[0] >= W, lambda a, b: (W, a[1] + (b[1] - a[1]) * (W - a[0]) / (b[0] - a[0]))),
                        (lambda p: p[0] <= E, lambda a, b: (E, a[1] + (b[1] - a[1]) * (E - a[0]) / (b[0] - a[0]))),
                        (lambda p: p[1] >= S, lambda a, b: (a[0] + (b[0] - a[0]) * (S - a[1]) / (b[1] - a[1]), S)),
                        (lambda p: p[1] <= N, lambda a, b: (a[0] + (b[0] - a[0]) * (N - a[1]) / (b[1] - a[1]), N))):
        out = []
        for i in range(len(ring)):
            a, b = ring[i - 1], ring[i]
            if inside(b):
                if not inside(a): out.append(cut(a, b))
                out.append(b)
            elif inside(a): out.append(cut(a, b))
        ring = out
        if not ring: break
    return ring


def length(p):
    return sum(math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) for i in range(1, len(p)))


def keep_rivers(lines):
    """User 2026-12-19: the map showed too many rivers. Keep only OSM rivers (pieces over 300 m) and
    the named waterways at least RIVER_MIN_NAMED long in all (荖濃溪, 曹公圳, 大遼排水 ...); the
    hundreds of small streams and drains are left out."""
    total = {}
    for cls, nm, line in lines:
        if nm: total[nm] = total.get(nm, 0) + length(line)
    return [flat(simplify(line, 8)) for cls, nm, line in lines
            if (cls == 'river' and length(line) > 300) or (nm and total[nm] >= RIVER_MIN_NAMED)]


def area(p):
    return abs(sum(p[i][0] * p[i - 1][1] - p[i - 1][0] * p[i][1] for i in range(len(p)))) / 2


def main():
    roads = {k: [] for k in ROAD_CLASSES}; rail = []; names = []
    for r in rows('theme=transportation/type=segment/', ['subtype', 'class', 'names', 'geometry']):
        for kind, parts in wkb(r['geometry']):
            line = [project(*q) for q in parts[0]]
            if r['subtype'] == 'road' and r['class'] in ROAD_CLASSES:
                roads[r['class']].append(flat(simplify(line, ROAD_CLASSES[r['class']])))
                nm = (r.get('names') or {}).get('primary')
                if nm and r['class'] in ('motorway', 'trunk', 'primary') and len(line) > 1:
                    L = sum(math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) for i in range(1, len(line)))
                    if L > 120:
                        m = line[len(line) // 2]; a = line[max(0, len(line) // 2 - 1)]; c = line[min(len(line) - 1, len(line) // 2 + 1)]
                        names.append([nm, round(m[0]), round(m[1]), round(math.atan2(c[1] - a[1], c[0] - a[0]), 2), r['class'], round(L)])
            elif r['subtype'] == 'rail' and r['class'] in RAIL:
                rail.append(flat(simplify(line, 6)))
    water, lines = [], []
    for r in rows('theme=base/type=water/', ['subtype', 'class', 'names', 'geometry']):
        for kind, parts in wkb(r['geometry']):
            if kind == 'poly' and (r['subtype'] in WATER_AREA or r['class'] in WATER_AREA):
                ring = [project(*q) for q in parts[0]]
                if area(ring) > 6000: water.append(flat(simplify(ring, 8)))
            elif kind == 'line' and r['class'] in WATER_LINE:
                line = [project(*q) for q in parts[0]]
                lines.append((r['class'], (r.get('names') or {}).get('primary'), line))
    rivers = keep_rivers(lines)
    districts, land = [], []
    for r in rows('theme=divisions/type=division_area/', ['subtype', 'class', 'names', 'region', 'country', 'geometry']):
        nm = (r.get('names') or {}).get('primary') or ''
        if r['subtype'] == 'region' and r['class'] == 'land' and r['region'] in ('TW-KHH', 'TW-PIF'):
            # land of Kaohsiung and Pingtung (the map's background is sea), clipped to the map box
            for kind, parts in wkb(r['geometry']):
                if kind != 'poly': continue
                ring = [project(*q) for q in clip(parts[0])]
                if len(ring) > 2 and area(ring) > 20000: land.append(flat(simplify(ring, 12)))
            continue
        if r['subtype'] != 'locality' or r['class'] != 'land' or not nm.endswith('區') or r['region'] != 'TW-KHH': continue
        # only the parts near the map (旗津區 also holds 東沙／南沙, hundreds of km away)
        rings = [[project(*q) for q in parts[0]] for kind, parts in wkb(r['geometry']) if kind == 'poly' and len(clip(parts[0], 0.05)) > 2]
        if not rings: continue
        big = max(rings, key=area)
        cx = sum(q[0] for q in big) / len(big); cz = sum(q[1] for q in big) / len(big)
        districts.append({'name': nm, 'at': [round(cx), round(cz)], 'rings': [flat(simplify(g, 15)) for g in rings if area(g) > 20000]})
    # one label per road name, keeping its longest pieces (the map picks among them by zoom)
    names.sort(key=lambda n: -n[5])
    per = {}
    names = [n for n in names if per.setdefault(n[0], []).append(n) or len(per[n[0]]) <= 10]
    doc = {'version': 1, 'frame': {'origin': FRAME_ORIGIN, 'note': 'x east, z south, metres; flat [x,z,x,z,...] lists'},
           'box': BOX, 'source': f'Overture Maps Foundation {REL.split("/")[-2]} (transportation, base, divisions; derived from OpenStreetMap), (c) OpenStreetMap contributors, ODbL 1.0',
           'land': land, 'roads': roads, 'rail': rail, 'water': water, 'rivers': rivers, 'districts': districts, 'names': names[:2500]}
    (ROOT / 'routes/basemap.json').write_text(json.dumps(doc, ensure_ascii=False, separators=(',', ':')))
    print({k: len(v) for k, v in roads.items()}, 'rail', len(rail), 'water', len(water), 'rivers', len(rivers), 'districts', len(districts), 'land', len(land), sum(len(l) for l in land) // 2, file=sys.stderr)


if __name__ == '__main__':
    main()
