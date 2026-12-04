#!/usr/bin/env python3
"""Build a drive-route scene file from an OSRM route (routes/source/<id>-osrm.json).

Output routes/<id>/route.json: a smoothed centre line resampled every STEP metres in a
local frame (x east, z south, metres, origin = route start), with per-sample road kind
(urban / ramp / freeway), lanes per direction, speed limit, roadside environment, road
name, and a list of signs.  Lanes, limits, widths and environments are MODEL
APPROXIMATIONS keyed by road name (see routes/README.md); OSRM only gives the line.

Usage: python scripts/build-drive-route.py highway
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STEP = 4.0  # metres between output samples

# Road-name rules (model approximations, not surveyed): kind, lanes per direction, km/h.
RULES = {
    'highway': [
        ('', 'urban', 1, 30),            # campus access road (unnamed depart step)
        ('深中路', 'urban', 2, 60), ('深興路', 'urban', 2, 60), ('大仁路', 'urban', 2, 60),
        ('橫山路', 'urban', 2, 60), ('嘉保路', 'urban', 1, 50),
        ('燕巢交流道', 'ramp', 1, 50),
        ('高雄支線', 'freeway', 2, 100),
        ('鼎金系統交流道', 'ramp', 2, 60),
        ('中山高速公路', 'freeway', 3, 100),
        ('高雄交流道', 'ramp', 2, 50),
        ('中正一路', 'urban', 3, 60), ('輔仁路', 'urban', 1, 40),
        ('四維一路', 'urban', 2, 50), ('四維二路', 'urban', 2, 50), ('和平一路', 'urban', 2, 50),
        ('和平校區入口', 'urban', 1, 20),
    ],
}
# Model-display labels for refs.
REF_LABEL = {'10': '國道10號', '1': '國道1號', '22': '台22線'}
# Gantry texts before each exit / system interchange (model text, simplified).
EXIT_SIGNS = {
    'highway': [
        # (step name where the exit ramp starts, lines on the sign)
        ('鼎金系統交流道', ['鼎金系統', '國道1號 南下 高雄']),
        ('高雄交流道', ['高雄', '中正一路 出口']),
    ],
}
ARRIVAL_NAME = '和平校區入口'
ROUTE_TITLE = {'highway': '國道路線：燕巢 → 國10 → 國1 → 和平'}

R = 6371008.8


def project(lon, lat, lon0, lat0):
    x = math.radians(lon - lon0) * R * math.cos(math.radians(lat0))
    z = -math.radians(lat - lat0) * R
    return x, z


def rule_for(route_id, name):
    for key, kind, lanes, limit in RULES[route_id]:
        if key == name:
            return kind, lanes, limit
    return 'urban', 2, 50


def resample(points, attrs, step):
    """points: [(x,z)], attrs: per-point dict (attribute of the segment starting at it)."""
    out, out_attr = [points[0]], [attrs[0]]
    carry = 0.0
    for i in range(len(points) - 1):
        (ax, az), (bx, bz) = points[i], points[i + 1]
        seg = math.hypot(bx - ax, bz - az)
        if seg < 1e-9:
            continue
        d = step - carry
        while d <= seg:
            t = d / seg
            out.append((ax + (bx - ax) * t, az + (bz - az) * t))
            out_attr.append(attrs[i])
            d += step
        carry = seg - (d - step)
    if math.hypot(out[-1][0] - points[-1][0], out[-1][1] - points[-1][1]) > step * 0.3:
        out.append(points[-1]); out_attr.append(attrs[-1])
    return out, out_attr


def smooth(points, sigmas, step):
    """Variable-width Gaussian smoothing; endpoints are kept."""
    n = len(points)
    res = list(points)
    for i in range(1, n - 1):
        sg = sigmas[i]
        if sg <= 0:
            continue
        k = int(3 * sg / step)
        k = min(k, i, n - 1 - i)  # symmetric window keeps ends anchored
        if k <= 0:
            continue
        sx = sz = sw = 0.0
        for j in range(i - k, i + k + 1):
            w = math.exp(-0.5 * ((j - i) * step / sg) ** 2)
            sx += points[j][0] * w; sz += points[j][1] * w; sw += w
        res[i] = (sx / sw, sz / sw)
    return res


def blend(values, window):
    """Moving average (used to fade widths / sigmas between road kinds)."""
    n, out = len(values), []
    for i in range(n):
        a, b = max(0, i - window), min(n, i + window + 1)
        out.append(sum(values[a:b]) / (b - a))
    return out


def build(route_id):
    src = json.loads((ROOT / f'routes/source/{route_id}-osrm.json').read_text())
    route = src['routes'][0]
    steps = [s for leg in route['legs'] for s in leg['steps']]
    lon0, lat0 = steps[0]['geometry']['coordinates'][0]

    pts, attrs = [], []
    for si, st in enumerate(steps):
        coords = st['geometry']['coordinates']
        if len(coords) < 2:
            continue
        name = st.get('name', '')
        if not name and si > len(steps) // 2:
            name = ARRIVAL_NAME
        kind, lanes, limit = rule_for(route_id, name)
        a = dict(step=si, name=name, ref=st.get('ref') or '', kind=kind, lanes=lanes, limit=limit)
        for k, (lon, lat) in enumerate(coords):
            p = project(lon, lat, lon0, lat0)
            if pts and k == 0 and math.hypot(p[0] - pts[-1][0], p[1] - pts[-1][1]) < 0.01:
                attrs[-1] = a
                continue
            pts.append(p); attrs.append(a)

    fine, fine_attr = resample(pts, attrs, 1.0)
    sig_raw = [{'freeway': 45.0, 'ramp': 16.0, 'urban': 11.0}[a['kind']] for a in fine_attr]
    sig = blend(sig_raw, 30)
    sm = smooth(fine, sig, 1.0)
    sm = smooth(sm, [s * 0.5 for s in sig], 1.0)
    out, out_attr = resample(sm, fine_attr, STEP)

    n = len(out)
    lanes = blend([float(a['lanes']) for a in out_attr], 10)  # ~40 m width transitions
    freeway_w = blend([1.0 if a['kind'] == 'freeway' else 0.0 for a in out_attr], 12)

    # Roadside environment by latitude band (model approximation of land use).
    def env_at(i):
        x, z = out[i]
        lat = lat0 - math.degrees(z / R)
        if lat > 22.745:
            return 'rural'
        if lat > 22.690:
            return 'suburban'
        return 'urban'

    s = [i * STEP for i in range(n)]
    s[-1] = s[-2] + math.hypot(out[-1][0] - out[-2][0], out[-1][1] - out[-2][1])

    names, name_idx = [], {}
    def nid(a):
        key = (a['name'], a['ref'])
        if key not in name_idx:
            name_idx[key] = len(names)
            label = a['name'] or '校區聯絡道'
            names.append({'name': label, 'ref': REF_LABEL.get(a['ref'], a['ref']), 'kind': a['kind'], 'limit': a['limit']})
        return name_idx[key]

    envs = ['rural', 'suburban', 'urban']
    samples = {
        'x': [round(p[0], 2) for p in out],
        'z': [round(p[1], 2) for p in out],
        'lanes': [round(v, 2) for v in lanes],
        'freeway': [round(v, 3) for v in freeway_w],
        'name': [nid(a) for a in out_attr],
        'env': [envs.index(env_at(i)) for i in range(n)],
    }

    # Sections (first sample of each new road name) for HUD and street signs.
    sections = []
    for i, a in enumerate(out_attr):
        if not sections or sections[-1]['name'] != samples['name'][i]:
            sections.append({'s': round(s[i], 1), 'name': samples['name'][i]})

    signs = []
    for step_name, lines in EXIT_SIGNS.get(route_id, []):
        start = next((i for i, a in enumerate(out_attr) if a['name'] == step_name), None)
        if start is None:
            continue
        for before in (1500, 500):
            if s[start] - before > 0:
                signs.append({'s': round(s[start] - before, 1), 'kind': 'gantry', 'lines': lines, 'distance': f'{before/1000:g} km' if before >= 1000 else f'{before} m'})
        signs.append({'s': round(s[start], 1), 'kind': 'exit', 'lines': lines})
    for sec in sections[1:]:
        nm = names[sec['name']]
        if nm['kind'] == 'urban':
            signs.append({'s': sec['s'], 'kind': 'street', 'lines': [nm['name']]})
    signs.sort(key=lambda g: g['s'])

    result = {
        'version': 1,
        'id': route_id,
        'title': ROUTE_TITLE.get(route_id, route_id),
        'origin': [lon0, lat0],
        'frame': 'local tangent plane at origin; x east, z south, metres; flat y=0 (no elevation yet)',
        'step': STEP,
        'length': round(s[-1], 1),
        'source': 'routes/source/%s-osrm.json (OSRM, © OpenStreetMap contributors, ODbL 1.0)' % route_id,
        'approximation': 'Smoothed line, lanes, widths, limits and roadside environment are model approximations, not surveyed.',
        'names': names,
        'sections': sections,
        'signs': signs,
        'samples': samples,
    }
    out_dir = ROOT / 'routes' / route_id
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / 'route.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{route_id}: {n} samples, {s[-1]/1000:.2f} km, {len(names)} names, {len(signs)} signs')


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else 'highway')
