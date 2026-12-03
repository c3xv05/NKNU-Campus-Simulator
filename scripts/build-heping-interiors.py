"""Compile walkable floor-plan interiors for the three Heping Campus buildings around the central roundabout:
  - 179221556 行政大樓 (B1–9F + R樓屋突, 1F–2F central open 穿堂, B1 & 2F–4F north/south skybridges)
  - 179221553 圖書館   (B1–5F, east/west/central stairs, B1 & 2F–4F south bridge to Admin)
  - 179221555 教育大樓 (B1–5F, east/west stairs, B1 & 2F–4F north bridge to Admin)

Outputs:
  campuses/heping/buildings/<id>/interior.json  (consumed by buildings/zhili/interior.js)

Run:
  python3 scripts/apply-heping-plans.py
  python3 scripts/build-heping-interiors.py
  python3 scripts/build-heping.py
"""
import json
import math
import sys
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles

sys.path.insert(0, str(Path(__file__).resolve().parent))
from furnish import Room, furnish_room, kind_of

ROOT = Path(__file__).resolve().parents[1]
HP_BLDG = ROOT / "campuses/heping/buildings"
PLAN_PAGE = "https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain"

FLOOR_H = 3.6
SLAB = 0.2
WALL_T = 0.22
EXT_T = 0.28
DOOR_W = 1.4
DOUBLE_DOOR_W = 2.4

PALETTE = {"outer": "#d7c6b0", "trim": "#bdbcb1"}
FINISH = {
    "wall": "#ece6d6",
    "skirting": "#2c2d30",
    "skirtingHeight": 0.1,
    "tile": 0.6,
    "ceilingHeight": 3.05,
    "ceilingPanel": 0.6,
}


def make_transform(cx, cz, deg):
    rad = math.radians(deg)
    a, b = math.cos(rad), math.sin(rad)
    return {
        "a": round(a, 8),
        "b": round(b, 8),
        "tx": round(cx, 6),
        "tz": round(cz, 6),
    }


def to_world(T, x, y):
    return [round(T["a"] * x - T["b"] * y + T["tx"], 4), round(T["b"] * x + T["a"] * y + T["tz"], 4)]


def to_drawing(T, wx, wz):
    dx, dz = wx - T["tx"], wz - T["tz"]
    return [T["a"] * dx + T["b"] * dz, -T["b"] * dx + T["a"] * dz]


def poly_to_regions(geom):
    if geom.is_empty:
        return []
    polys = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
    out = []
    for p in polys:
        if p.geom_type != "Polygon" or p.area < 0.05:
            continue
        outer = [[round(x, 3), round(y, 3)] for x, y in list(p.exterior.coords)[:-1]]
        holes = [[[round(x, 3), round(y, 3)] for x, y in list(r.coords)[:-1]] for r in p.interiors]
        out.append([outer, *holes])
    return out


def poly_to_world_tris(geom, T):
    if geom.is_empty:
        return []
    tris = []
    for t in constrained_delaunay_triangles(geom).geoms:
        if t.area < 1e-4:
            continue
        pts = list(t.exterior.coords)[:3]
        tris.append([to_world(T, x, y) for x, y in pts])
    return tris


def cut_segment_rects(axis, pos, t0, t1, thick, openings):
    """Split an axis-aligned wall segment along [t0, t1] by openings [(o0, o1), ...].
    axis='h': horizontal wall at y=pos spanning x in [t0, t1].
    axis='v': vertical wall at x=pos spanning y in [t0, t1].
    Returns (wall_rects, opening_rects).
    """
    ops = sorted([(max(t0, a), min(t1, b)) for a, b in openings if min(t1, b) > max(t0, a) + 0.05])
    merged = []
    for a, b in ops:
        if merged and a <= merged[-1][1] + 0.01:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    walls, op_rects = [], []
    cur = t0
    ht = thick / 2
    for a, b in merged:
        if a > cur + 0.04:
            r = [cur, pos - ht, a, pos + ht] if axis == "h" else [pos - ht, cur, pos + ht, a]
            walls.append([round(v, 3) for v in r])
        or_ = [a, pos - ht, b, pos + ht] if axis == "h" else [pos - ht, a, pos + ht, b]
        op_rects.append([round(v, 3) for v in or_])
        cur = b
    if t1 > cur + 0.04:
        r = [cur, pos - ht, t1, pos + ht] if axis == "h" else [pos - ht, cur, pos + ht, t1]
        walls.append([round(v, 3) for v in r])
    return walls, op_rects


def make_stair(sid, rect, entrance, floor_h=FLOOR_H, n_steps=20):
    """Build a standard two-flight turning stair inside rect=[x0,y0,x1,y1].
    entrance in {'E','W','N','S'} indicates which side opens to the corridor.
    """
    x0, y0, x1, y1 = rect
    w, d = x1 - x0, y1 - y0
    treads = []
    half = n_steps // 2
    step_h = floor_h / n_steps

    if entrance in ("E", "W"):
        # Runs along X, split along Y into two halves (upper & lower flights) with landing at far X end.
        ym = (y0 + y1) / 2
        land_w = min(1.3, w * 0.28)
        if entrance == "E":
            # Enter from east (x1) on south half -> walk west to landing at x0 -> turn north -> walk east to x1
            run_x0, run_x1 = x0 + land_w, x1
            run_len = run_x1 - run_x0
            dx = run_len / half
            for i in range(half):
                rx1 = run_x1 - i * dx
                rx0 = run_x1 - (i + 1) * dx
                treads.append({"rect": [round(rx0, 3), round(ym + 0.05, 3), round(rx1, 3), round(y1 - 0.05, 3)], "height": round((i + 1) * step_h, 3)})
            # Mid landing
            treads.append({"rect": [round(x0 + 0.05, 3), round(y0 + 0.05, 3), round(run_x0, 3), round(y1 - 0.05, 3)], "height": round(half * step_h, 3)})
            for i in range(half):
                rx0 = run_x0 + i * dx
                rx1 = run_x0 + (i + 1) * dx
                treads.append({"rect": [round(rx0, 3), round(y0 + 0.05, 3), round(rx1, 3), round(ym - 0.05, 3)], "height": round((half + i + 1) * step_h, 3)})
            divider = [round(run_x0, 3), round(ym - 0.05, 3), round(run_x1, 3), round(ym + 0.05, 3)]
            landing = [round(x0 + 0.05, 3), round(y0 + 0.05, 3), round(run_x0, 3), round(y1 - 0.05, 3)]
        else:
            run_x0, run_x1 = x0, x1 - land_w
            run_len = run_x1 - run_x0
            dx = run_len / half
            for i in range(half):
                rx0 = run_x0 + i * dx
                rx1 = run_x0 + (i + 1) * dx
                treads.append({"rect": [round(rx0, 3), round(y0 + 0.05, 3), round(rx1, 3), round(ym - 0.05, 3)], "height": round((i + 1) * step_h, 3)})
            treads.append({"rect": [round(run_x1, 3), round(y0 + 0.05, 3), round(x1 - 0.05, 3), round(y1 - 0.05, 3)], "height": round(half * step_h, 3)})
            for i in range(half):
                rx1 = run_x1 - i * dx
                rx0 = run_x1 - (i + 1) * dx
                treads.append({"rect": [round(rx0, 3), round(ym + 0.05, 3), round(rx1, 3), round(y1 - 0.05, 3)], "height": round((half + i + 1) * step_h, 3)})
            divider = [round(run_x0, 3), round(ym - 0.05, 3), round(run_x1, 3), round(ym + 0.05, 3)]
            landing = [round(run_x1, 3), round(y0 + 0.05, 3), round(x1 - 0.05, 3), round(y1 - 0.05, 3)]
    else:
        # Runs along Y, split along X into two halves with landing at far Y end.
        xm = (x0 + x1) / 2
        land_d = min(1.3, d * 0.28)
        if entrance == "S":
            run_y0, run_y1 = y0 + land_d, y1
            run_len = run_y1 - run_y0
            dy = run_len / half
            for i in range(half):
                ry1 = run_y1 - i * dy
                ry0 = run_y1 - (i + 1) * dy
                treads.append({"rect": [round(x0 + 0.05, 3), round(ry0, 3), round(xm - 0.05, 3), round(ry1, 3)], "height": round((i + 1) * step_h, 3)})
            treads.append({"rect": [round(x0 + 0.05, 3), round(y0 + 0.05, 3), round(x1 - 0.05, 3), round(run_y0, 3)], "height": round(half * step_h, 3)})
            for i in range(half):
                ry0 = run_y0 + i * dy
                ry1 = run_y0 + (i + 1) * dy
                treads.append({"rect": [round(xm + 0.05, 3), round(ry0, 3), round(x1 - 0.05, 3), round(ry1, 3)], "height": round((half + i + 1) * step_h, 3)})
            divider = [round(xm - 0.05, 3), round(run_y0, 3), round(xm + 0.05, 3), round(run_y1, 3)]
            landing = [round(x0 + 0.05, 3), round(y0 + 0.05, 3), round(x1 - 0.05, 3), round(run_y0, 3)]
        else:
            run_y0, run_y1 = y0, y1 - land_d
            run_len = run_y1 - run_y0
            dy = run_len / half
            for i in range(half):
                ry0 = run_y0 + i * dy
                ry1 = run_y0 + (i + 1) * dy
                treads.append({"rect": [round(xm + 0.05, 3), round(ry0, 3), round(x1 - 0.05, 3), round(ry1, 3)], "height": round((i + 1) * step_h, 3)})
            treads.append({"rect": [round(x0 + 0.05, 3), round(run_y1, 3), round(x1 - 0.05, 3), round(y1 - 0.05, 3)], "height": round(half * step_h, 3)})
            for i in range(half):
                ry1 = run_y1 - i * dy
                ry0 = run_y1 - (i + 1) * dy
                treads.append({"rect": [round(x0 + 0.05, 3), round(ry0, 3), round(xm - 0.05, 3), round(ry1, 3)], "height": round((half + i + 1) * step_h, 3)})
            divider = [round(xm - 0.05, 3), round(run_y0, 3), round(xm + 0.05, 3), round(run_y1, 3)]
            landing = [round(x0 + 0.05, 3), round(run_y1, 3), round(x1 - 0.05, 3), round(y1 - 0.05, 3)]

    return {
        "id": sid,
        "rect": [round(v, 3) for v in rect],
        "entrance": entrance,
        "treads": treads,
        "hole": [round(rect[0] + 0.05, 3), round(rect[1] + 0.05, 3), round(rect[2] - 0.05, 3), round(rect[3] - 0.05, 3)],
        "divider": divider,
        "run": [round(v, 3) for v in rect],
        "landing": landing,
    }


def add_windows_along(windows, sills, heads, axis, pos, t0, t1, normal, openings=(), sill_h=1.0, head_h=2.5, bay=3.2):
    """Generate clean window bays along an exterior wall, avoiding openings. Returns list of (w0, w1) cutouts."""
    ops = sorted([(a - 0.25, b + 0.25) for a, b in openings])
    cutouts = []
    cur = t0 + 0.5
    while cur + 1.4 < t1 - 0.5:
        w0, w1 = cur, min(cur + 2.0, t1 - 0.5)
        if not any(not (w1 <= a or w0 >= b) for a, b in ops):
            cutouts.append((w0, w1))
            if axis == "h":
                a_pt, b_pt = [round(w0, 3), round(pos, 3)], [round(w1, 3), round(pos, 3)]
                r = [round(w0, 3), round(pos - EXT_T / 2, 3), round(w1, 3), round(pos + EXT_T / 2, 3)]
            else:
                a_pt, b_pt = [round(pos, 3), round(w0, 3)], [round(pos, 3), round(w1, 3)]
                r = [round(pos - EXT_T / 2, 3), round(w0, 3), round(pos + EXT_T / 2, 3), round(w1, 3)]
            windows.append({"a": a_pt, "b": b_pt, "normal": list(normal), "sill": sill_h, "head": head_h})
            sills.append({"rect": r, "top": sill_h})
            heads.append({"rect": r, "bottom": head_h})
        cur += bay
    return cutouts


def make_door(T, name, axis, pos, d0, d1, out_dir, kind="room"):
    if axis == "h":
        line = [to_world(T, d0, pos), to_world(T, d1, pos)]
    else:
        line = [to_world(T, pos, d0), to_world(T, pos, d1)]
    return {
        "name": name,
        "label": name,
        "kind": kind,
        "to": "corridor",
        "line": line,
        "frame": [WALL_T, 0],
        "out": list(out_dir),
    }


def make_exit(T, axis, pos, d0, d1, out_dir, force_open=True):
    ht = EXT_T / 2
    if axis == "h":
        rect = [round(d0, 3), round(pos - ht, 3), round(d1, 3), round(pos + ht, 3)]
        mid = ((d0 + d1) / 2, pos)
        line = [to_world(T, d0, pos), to_world(T, d1, pos)]
    else:
        rect = [round(pos - ht, 3), round(d0, 3), round(pos + ht, 3), round(d1, 3)]
        mid = (pos, (d0 + d1) / 2)
        line = [to_world(T, pos, d0), to_world(T, pos, d1)]
    outside = to_world(T, mid[0] + out_dir[0] * 1.0, mid[1] + out_dir[1] * 1.0)
    inside = to_world(T, mid[0] - out_dir[0] * 1.0, mid[1] - out_dir[1] * 1.0)
    return {
        "manual": True,
        "forceOpen": force_open,
        "rect": [rect],
        "line": line,
        "outside": outside,
        "inside": inside,
    }


def compile_floor_rooms(T, fkey, flabel, level, outline_poly, rooms, stairs, exits, extra_walls=(), extra_open_areas=(), open_slab_cuts=(), windows_spec=(), floor_h=FLOOR_H):
    """Compile a floor from clean room definitions [(name, rtype, [x0,y0,x1,y1], [(door_side, dpos, dw), ...]), ...]."""
    walls = list(extra_walls)
    lintels = []
    sills = []
    heads = []
    windows = []
    doors = []
    spaces = []
    door_centers = []

    # Build partition walls for each room
    # Rooms are bounded inside the building; we generate each room's 4 walls minus its door openings,
    # deduplicated by exterior perimeter where appropriate.
    for name, rtype, r, rdoors in rooms:
        x0, y0, x1, y1 = r
        spaces.append({
            "name": name,
            "num": None,
            "type": rtype,
            "anchor": to_world(T, (x0 + x1) / 2, (y0 + y1) / 2),
        })
        side_ops = {"N": [], "S": [], "W": [], "E": []}
        for side, dpos, dw in rdoors:
            side_ops[side].append((dpos - dw / 2, dpos + dw / 2))
            if side == "N":
                doors.append(make_door(T, name, "h", y0, dpos - dw / 2, dpos + dw / 2, [0, -1], "toilet" if rtype == "toilet" else "room"))
                door_centers.append((dpos, y0))
            elif side == "S":
                doors.append(make_door(T, name, "h", y1, dpos - dw / 2, dpos + dw / 2, [0, 1], "toilet" if rtype == "toilet" else "room"))
                door_centers.append((dpos, y1))
            elif side == "W":
                doors.append(make_door(T, name, "v", x0, dpos - dw / 2, dpos + dw / 2, [-1, 0], "toilet" if rtype == "toilet" else "room"))
                door_centers.append((x0, dpos))
            elif side == "E":
                doors.append(make_door(T, name, "v", x1, dpos - dw / 2, dpos + dw / 2, [1, 0], "toilet" if rtype == "toilet" else "room"))
                door_centers.append((x1, dpos))

        # Interior partition walls on sides that are NOT exterior walls (or all 4 sides if room is inside)
        for side, axis, pos, t0, t1 in [
            ("N", "h", y0, x0, x1),
            ("S", "h", y1, x0, x1),
            ("W", "v", x0, y0, y1),
            ("E", "v", x1, y0, y1),
        ]:
            # Only emit wall if it's an interior wall (midpoint inside outline eroded by 0.35m) OR has a door
            mx, my = ((t0 + t1) / 2, pos) if axis == "h" else (pos, (t0 + t1) / 2)
            if outline_poly.buffer(-0.35).contains(box(mx - 0.05, my - 0.05, mx + 0.05, my + 0.05)):
                ws, ops = cut_segment_rects(axis, pos, t0, t1, WALL_T, side_ops[side])
                walls.extend(ws)
                lintels.extend(ops)

    # Exterior perimeter windows (and cut matching wall segments so glass is see-through!)
    win_cuts_by_line = []
    for wspec in windows_spec:
        cuts = add_windows_along(windows, sills, heads, *wspec)
        if cuts:
            win_cuts_by_line.append((wspec[0], wspec[1], cuts))
    if win_cuts_by_line:
        new_walls = []
        for wr in walls:
            x0, y0, x1, y1 = wr
            pieces = [wr]
            for axis, pos, cuts in win_cuts_by_line:
                next_pieces = []
                for px0, py0, px1, py1 in pieces:
                    if axis == "h" and abs((py0 + py1) / 2 - pos) < 0.25 and (py1 - py0) <= 0.4:
                        sub, _ = cut_segment_rects("h", (py0 + py1) / 2, px0, px1, py1 - py0, cuts)
                        next_pieces.extend(sub)
                    elif axis == "v" and abs((px0 + px1) / 2 - pos) < 0.25 and (px1 - px0) <= 0.4:
                        sub, _ = cut_segment_rects("v", (px0 + px1) / 2, py0, py1, px1 - px0, cuts)
                        next_pieces.extend(sub)
                    else:
                        next_pieces.append([px0, py0, px1, py1])
                pieces = next_pieces
            new_walls.extend(pieces)
        walls = new_walls

    # Slab geometry (outline minus stair holes from floor below & open cuts like Admin 2F 穿堂)
    slab_poly = outline_poly
    for cut in open_slab_cuts:
        slab_poly = slab_poly.difference(cut)
    slab_poly = slab_poly.buffer(0)

    # Ceiling covers the slab except stair holes going UP
    ceil_poly = slab_poly
    for st in stairs:
        h = st["hole"]
        ceil_poly = ceil_poly.difference(box(h[0], h[1], h[2], h[3]))
    ceil_poly = ceil_poly.buffer(0)

    # Generate furniture using scripts/furnish.py Room + furnish_room, keeping >=1.3m door clearance!
    furniture, furn_blocks = [], []
    stair_polys = [box(*st["rect"]).buffer(0.6) for st in stairs]
    for name, rtype, r, rdoors in rooms:
        if rtype in ("corridor", "stair", "toilet", "shaft"):
            continue
        x0, y0, x1, y1 = r[0] + 0.35, r[1] + 0.35, r[2] - 0.35, r[3] - 0.35
        if x1 - x0 < 2.2 or y1 - y0 < 2.2:
            continue
        kind = kind_of(name) or {"office": "office", "conference": "conference", "classroom": "classroom", "library": "library", "hall": "lecture", "storage": "storage"}.get(rtype, "office")
        front = "N" if (x1 - x0) >= (y1 - y0) else "W"
        R = Room(x0, y0, x1, y1)
        try:
            furnish_room(kind, R, front, set())
        except Exception:
            continue
        for item in R.items:
            ir = item["r"]
            cx_i, cy_i = (ir[0] + ir[2]) / 2, (ir[1] + ir[3]) / 2
            if any(math.hypot(cx_i - dx, cy_i - dy) < 1.35 for dx, dy in door_centers):
                continue
            ib = box(*ir)
            if any(ib.intersects(sp) for sp in stair_polys):
                continue
            y_lo = max(0.0, float(item["y"][0]))
            y_hi = min(floor_h - SLAB - 0.05, float(item["y"][1]))
            if y_hi <= y_lo + 0.02:
                continue
            furniture.append({"r": ir, "y": [round(y_lo, 3), round(y_hi, 3)], "m": item["m"]})
            if ir in R.blocks:
                furn_blocks.append(ir)

    outer_ring = [[round(x, 3), round(y, 3)] for x, y in list(outline_poly.exterior.coords)[:-1]]
    return {
        "key": fkey,
        "label": flabel,
        "level": round(level, 3),
        "outline": outer_ring,
        "walls": walls,
        "lintels": lintels,
        "sills": sills,
        "heads": heads,
        "windows": windows,
        "doors": doors,
        "exits": exits,
        "stairs": stairs,
        "furniture": furniture,
        "furnitureBlocks": furn_blocks,
        "spaces": spaces,
        "slab": poly_to_regions(slab_poly),
        "slabTriangles": poly_to_world_tris(slab_poly, T),
        "ceilingTriangles": poly_to_world_tris(ceil_poly, T),
        "openAreas": [list(a) for a in extra_open_areas],
    }


def build_exterior_walls(axis_segs, openings_by_seg):
    """Build exterior wall segments minus openings (doors/exits/bridges)."""
    walls, lintels = [], []
    for idx, (axis, pos, t0, t1) in enumerate(axis_segs):
        ws, ops = cut_segment_rects(axis, pos, t0, t1, EXT_T, openings_by_seg.get(idx, []))
        walls.extend(ws)
        lintels.extend(ops)
    return walls, lintels


# ==============================================================================
# 1. 行政大樓 (179221556): B1–9F + R樓屋突 + North/South Connecting Skybridges
# ==============================================================================
def build_admin():
    cx, cz, deg = -47.8, -45.5, -20.0
    T = make_transform(cx, cz, deg)

    # Exact bridge lengths to Library (north) and Education (south):
    # Library south wall (v=+7.7 in Lib frame) -> in Admin frame y = -40.76
    # Education north wall (v=-7.7 in Edu frame) -> in Admin frame y = +40.47
    lib_T = make_transform(-86.2, -82.8, -20.0)
    edu_T = make_transform(-54.5, 8.2, -20.0)
    # Compute exact y where Admin x=0 meets Library v=+7.7 and Education v=-7.7
    lib_south_w = to_world(lib_T, 0, 7.7)
    edu_north_w = to_world(edu_T, 0, -7.7)
    NORTH_BRIDGE_Y = round(to_drawing(T, *lib_south_w)[1], 3)  # ~ -40.75
    SOUTH_BRIDGE_Y = round(to_drawing(T, *edu_north_w)[1], 3)  # ~ +40.47
    BW = 1.6  # bridge half-width (3.2m wide skybridge)

    main_box = box(-9.06, -20.65, 9.06, 20.65)
    wc_n = box(-12.65, -11.30, -9.06, -4.90)
    wc_s = box(-12.65, 4.90, -9.06, 11.30)
    base_outline = unary_union([main_box, wc_n, wc_s]).buffer(0)
    top10_outline = box(-12.65, -20.65, 9.06, 20.65)
    n_bridge_box = box(-BW, NORTH_BRIDGE_Y, BW, -20.65)
    s_bridge_box = box(-BW, 20.65, BW, SOUTH_BRIDGE_Y)
    full_outline = unary_union([base_outline, top10_outline, n_bridge_box, s_bridge_box]).buffer(0)

    # Room specs per floor (updated with newer 109–112 學年 2F/5F/6F/7F/9F/10F plans!):
    FLOOR_ROOMS = {
        "B1": [
            ("清潔工休息室", "office", [-9.06, -20.65, -1.42, -11.30], [("E", -13.0, 1.4)]),
            ("空調機房", "storage", [1.42, -20.65, 9.06, -11.30], [("W", -13.0, 1.4)]),
            ("防空避難室", "hall", [-9.06, -6.40, -1.42, 6.40], [("E", -3.0, 1.8), ("E", 3.0, 1.8)]),
            ("司機休息室", "office", [1.42, -6.40, 9.06, 0.0], [("W", -4.5, 1.4)]),
            ("木工休息室", "office", [1.42, 0.0, 9.06, 6.40], [("W", 4.5, 1.4)]),
            ("抽水機房", "storage", [4.40, 6.40, 9.06, 11.30], [("S", 6.5, 1.2)]),
            ("保管組庫房", "storage", [-9.06, 11.30, -1.42, 20.65], [("E", 13.0, 1.4)]),
            ("變電站", "storage", [1.42, 11.30, 9.06, 20.65], [("W", 13.0, 1.4)]),
        ],
        "1F": [
            ("文書組", "office", [-9.06, -20.65, -1.42, -15.80], [("E", -18.2, 1.4)]),
            ("文書主任室", "office", [-9.06, -15.80, -1.42, -11.30], [("E", -13.5, 1.4)]),
            ("事務組", "office", [1.42, -20.65, 9.06, -15.80], [("W", -18.2, 1.4)]),
            ("事務主任室", "office", [1.42, -15.80, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("教官室（西）", "office", [-9.06, 11.30, -1.42, 20.65], [("E", 15.5, 1.6)]),
            ("教官室（東）", "office", [1.42, 11.30, 9.06, 20.65], [("W", 15.5, 1.6)]),
        ],
        "2F": [
            ("0201 保管組辦公室", "office", [-9.06, -20.65, -1.42, -14.60], [("E", -16.0, 1.4)]),
            ("0203 事務組總機房", "office", [-9.06, -14.60, -1.42, -11.30], [("E", -13.0, 1.2)]),
            ("0202 保管組辦公室資料室", "storage", [1.42, -20.65, 9.06, -16.00], [("W", -17.5, 1.4)]),
            ("0204 出納組辦公室", "office", [1.42, -16.00, 9.06, -11.30], [("W", -13.0, 1.4)]),
            ("軍訓教官值勤室", "office", [4.40, 6.40, 9.06, 11.30], [("S", 6.5, 1.2)]),
            ("文書組檔案工作室", "storage", [-9.06, 11.30, -1.42, 14.40], [("E", 12.8, 1.2)]),
            ("0206 和平教務組教師休息室", "office", [-9.06, 14.40, -1.42, 20.65], [("E", 16.5, 1.4)]),
            ("0205 生輔組辦公室(二)", "office", [1.42, 11.30, 9.06, 17.60], [("W", 13.5, 1.4)]),
            ("生輔組學生宿舍服務中心", "office", [1.42, 17.60, 9.06, 20.65], [("W", 19.0, 1.2)]),
        ],
        "3F": [
            ("會計室", "office", [-9.06, -20.65, -1.42, -11.30], [("E", -13.5, 1.4), ("E", -18.5, 1.4)]),
            ("會計主任室", "office", [1.42, -20.65, 9.06, -15.80], [("W", -18.2, 1.4)]),
            ("會計檔案室", "storage", [1.42, -15.80, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("營繕組", "office", [-9.06, -6.40, -1.42, 0.0], [("E", -4.5, 1.4)]),
            ("總務檔案室", "storage", [-9.06, 0.0, -1.42, 6.40], [("E", 4.5, 1.4)]),
            ("總務長室", "office", [1.42, -6.40, 9.06, 0.0], [("W", -3.2, 1.4)]),
            ("學務長室", "office", [1.42, 0.0, 9.06, 6.40], [("W", 3.2, 1.4)]),
            ("人事室", "office", [-9.06, 11.30, -1.42, 20.65], [("E", 15.5, 1.6)]),
            ("人事檔案室", "storage", [1.42, 11.30, 9.06, 15.80], [("W", 13.5, 1.4)]),
            ("人事主任室", "office", [1.42, 15.80, 9.06, 20.65], [("W", 18.2, 1.4)]),
        ],
        "4F": [
            ("研教組", "office", [-9.06, -20.65, -1.42, -11.30], [("E", -13.5, 1.4)]),
            ("教務長室", "office", [1.42, -20.65, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("註冊組", "office", [-9.06, -6.40, -1.42, 6.40], [("E", -4.5, 1.4), ("E", 4.5, 1.4)]),
            ("課務組", "office", [1.42, -6.40, 9.06, 6.40], [("W", -4.5, 1.4), ("W", 4.5, 1.4)]),
            ("印刷室", "office", [4.40, -11.30, 9.06, -6.40], [("S", 6.5, 1.2)]),
            ("教務資料室", "storage", [-9.06, 11.30, -1.42, 20.65], [("E", 13.5, 1.4)]),
            ("出版組", "office", [1.42, 11.30, 9.06, 20.65], [("W", 13.5, 1.4)]),
        ],
        "5F": [
            ("0502 副校長室", "office", [-9.06, -20.65, -1.42, -11.30], [("E", -13.5, 1.4)]),
            ("0501 資料室", "storage", [1.42, -20.65, 9.06, -17.40], [("W", -19.0, 1.2)]),
            ("0501 副校長室", "office", [1.42, -17.40, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("0504 簡報室", "conference", [-9.06, -6.40, -1.42, 6.40], [("E", -4.5, 1.6), ("E", 4.5, 1.6)]),
            ("0503 校長室", "office", [1.42, -6.40, 9.06, 6.40], [("W", -4.5, 1.6), ("W", 4.5, 1.6)]),
            ("0506 校史室", "conference", [-9.06, 11.30, -1.42, 20.65], [("E", 13.5, 1.4)]),
            ("0505 秘書室", "office", [1.42, 11.30, 9.06, 16.00], [("W", 13.5, 1.4)]),
            ("主任秘書室", "office", [1.42, 16.00, 9.06, 20.65], [("W", 18.2, 1.4)]),
        ],
        "6F": [
            ("教發中心主任辦公室", "office", [-9.06, -20.65, -1.42, -17.50], [("E", -19.0, 1.2)]),
            ("0601 教發中心辦公室", "office", [-9.06, -17.50, -1.42, -11.30], [("E", -13.5, 1.4)]),
            ("教發中心教師增能空間", "office", [1.42, -20.65, 9.06, -18.00], [("W", -19.2, 1.2)]),
            ("0602 教發中心會議室", "conference", [1.42, -18.00, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("0603 事務組第三會議室", "conference", [-9.06, -6.40, 9.06, 6.40], [("N", 0.0, 2.2), ("S", 0.0, 2.2)]),
            ("0604 事務組第四會議室", "conference", [-9.06, 11.30, -1.42, 20.65], [("E", 13.5, 1.6)]),
            ("0605 事務組第五會議室", "conference", [1.42, 11.30, 9.06, 20.65], [("W", 13.5, 1.6)]),
        ],
        "7F": [
            ("0704 師就處檢定與實習組", "office", [-9.06, -20.65, -1.42, -11.30], [("E", -13.5, 1.4)]),
            ("0701 師就處地方教育輔導組", "office", [1.42, -20.65, 9.06, -15.80], [("W", -18.0, 1.4)]),
            ("師就處教育書房", "library", [1.42, -15.80, 9.06, -11.30], [("W", -13.5, 1.4)]),
            ("0703 師就處課程組辦公室", "office", [-9.06, -6.40, -1.42, 6.40], [("E", -4.5, 1.4), ("E", 4.5, 1.4)]),
            ("0702 師就處課程組專業教室", "classroom", [1.42, -6.40, 9.06, 6.40], [("W", -4.5, 1.4), ("W", 4.5, 1.4)]),
            ("0705B 原住民族知識體系研究中心", "office", [-9.06, 11.30, -1.42, 17.40], [("E", 13.5, 1.4)]),
            ("0705A 原民中心研究室", "office", [-9.06, 17.40, -1.42, 20.65], [("E", 19.0, 1.2)]),
            ("0706 師就處課程組專業教室", "classroom", [1.42, 11.30, 9.06, 20.65], [("W", 13.5, 1.4)]),
        ],
        "8F": [
            ("801 研究室", "office", [-9.06, -20.65, -1.42, -15.80], [("E", -18.2, 1.2)]),
            ("802 研究室", "office", [-9.06, -15.80, -1.42, -11.30], [("E", -13.5, 1.2)]),
            ("803 研究室", "office", [1.42, -20.65, 9.06, -15.80], [("W", -18.2, 1.2)]),
            ("804 研究室", "office", [1.42, -15.80, 9.06, -11.30], [("W", -13.5, 1.2)]),
            ("805 會議室", "conference", [-9.06, -6.40, -1.42, 6.40], [("E", -4.5, 1.4), ("E", 4.5, 1.4)]),
            ("806 研究室", "office", [1.42, -6.40, 9.06, 0.0], [("W", -3.2, 1.2)]),
            ("807 研究室", "office", [1.42, 0.0, 9.06, 6.40], [("W", 3.2, 1.2)]),
            ("808 研究室", "office", [-9.06, 11.30, -1.42, 15.80], [("E", 13.5, 1.2)]),
            ("809 研究室", "office", [-9.06, 15.80, -1.42, 20.65], [("E", 18.2, 1.2)]),
            ("810 研究室", "office", [1.42, 11.30, 9.06, 15.80], [("W", 13.5, 1.2)]),
            ("811 研究室", "office", [1.42, 15.80, 9.06, 20.65], [("W", 18.2, 1.2)]),
        ],
        "9F": [
            ("0902 事務組招待所", "office", [-9.06, -20.65, -1.42, -16.00], [("E", -18.2, 1.2)]),
            ("0904 事務組招待所", "office", [-9.06, -16.00, -1.42, -11.30], [("E", -13.5, 1.2)]),
            ("0901 事務組招待所", "office", [1.42, -20.65, 9.06, -16.00], [("W", -18.2, 1.2)]),
            ("0903 事務組招待所", "office", [1.42, -16.00, 9.06, -11.30], [("W", -13.5, 1.2)]),
            ("0908 和平教務組專業教室", "classroom", [-9.06, -6.40, -1.42, 6.40], [("E", -4.5, 1.6), ("E", 4.5, 1.6)]),
            ("0907 事務組招待所", "office", [1.42, -6.40, 9.06, 0.0], [("W", -3.2, 1.2)]),
            ("0911 事務組招待所", "office", [1.42, 0.0, 9.06, 6.40], [("W", 3.2, 1.2)]),
            ("0914 事務組招待所", "office", [-9.06, 11.30, -1.42, 16.00], [("E", 13.5, 1.2)]),
            ("0916 事務組招待所", "office", [-9.06, 16.00, -1.42, 20.65], [("E", 18.2, 1.2)]),
            ("0915 事務組招待所", "office", [1.42, 11.30, 9.06, 16.00], [("W", 13.5, 1.2)]),
            ("0917 事務組招待所", "office", [1.42, 16.00, 9.06, 20.65], [("W", 18.2, 1.2)]),
        ],
        "10F": [
            ("01002 國際處辦公室", "office", [-12.65, -20.65, -1.42, -11.30], [("E", -14.5, 1.6)]),
            ("01001 國際處處長室、會議室", "conference", [1.42, -20.65, 9.06, -11.30], [("W", -14.5, 1.6)]),
            ("01003 事務組國際會議廳", "hall", [-12.65, -6.40, 9.06, 6.40], [("N", 0.0, 2.4), ("S", 0.0, 2.4)]),
            ("01004 事務組接待室", "conference", [-12.65, 11.30, 9.06, 20.65], [("N", 0.0, 2.4)]),
        ],
    }

    ORDER = [("B1", -FLOOR_H), ("1F", 0.0), ("2F", FLOOR_H), ("3F", 2 * FLOOR_H),
             ("4F", 3 * FLOOR_H), ("5F", 4 * FLOOR_H), ("6F", 5 * FLOOR_H),
             ("7F", 6 * FLOOR_H), ("8F", 7 * FLOOR_H), ("9F", 8 * FLOOR_H), ("10F", 9 * FLOOR_H)]

    floors_out = []
    for idx, (fkey, level) in enumerate(ORDER):
        has_bridges = fkey in ("B1", "2F", "3F", "4F")
        is_breezeway = fkey in ("1F", "2F")
        is_10f = fkey == "10F"
        fl_outline = top10_outline if is_10f else (full_outline if has_bridges else base_outline)

        # Stairs go up from every floor except 10F (top floor)
        stairs = []
        if not is_10f:
            stairs.append(make_stair("north-stair", [-8.80, -11.10, -1.60, -6.60], "E"))
            stairs.append(make_stair("south-stair", [-8.80, 6.60, -1.60, 11.10], "E"))

        # Slab holes: stairs from floor below + 2F central 穿堂 void
        slab_cuts = []
        if idx > 0:
            slab_cuts.append(box(-8.75, -11.05, -1.65, -6.65))
            slab_cuts.append(box(-8.75, 6.65, -1.65, 11.05))
        if fkey == "2F":
            slab_cuts.append(box(-9.06, -6.30, 9.06, 6.30))

        # Exterior wall segments
        if is_10f:
            ext_segs = [
                ("h", -20.65, -12.65, 9.06),  # 0: North end
                ("h", 20.65, -12.65, 9.06),   # 1: South end
                ("v", 9.06, -20.65, 20.65),   # 2: East full
                ("v", -12.65, -20.65, 20.65), # 3: West full (wider 10F!)
            ]
        else:
            ext_segs = [
                ("h", -20.65, -9.06, 9.06),   # 0: North end
                ("h", 20.65, -9.06, 9.06),    # 1: South end
                ("v", 9.06, -20.65, -6.40),   # 2: East north half
                ("v", 9.06, 6.40, 20.65),     # 3: East south half
                ("v", -9.06, -20.65, -11.30), # 4: West north
                ("v", -9.06, 11.30, 20.65),   # 5: West south
                ("h", -11.30, -12.65, -9.06), # 6
                ("v", -12.65, -11.30, -4.90), # 7
                ("h", -4.90, -12.65, -9.06),  # 8
                ("h", 4.90, -12.65, -9.06),   # 9
                ("v", -12.65, 4.90, 11.30),   # 10
                ("h", 11.30, -12.65, -9.06),  # 11
            ]
            if not is_breezeway:
                ext_segs.append(("v", 9.06, -6.40, 6.40))   # 12: East center
                ext_segs.append(("v", -9.06, -4.90, 4.90))  # 13: West center
            else:
                ext_segs.append(("h", -6.40, -9.06, 9.06))  # 12: North side of breezeway
                ext_segs.append(("h", 6.40, -9.06, 9.06))   # 13: South side of breezeway

        ops = {}
        exits = []
        if fkey in ("B1", "1F", "2F", "3F", "4F"):
            ops[0] = [(-1.3, 1.3)]
            ops[1] = [(-1.3, 1.3)]
            if fkey == "1F":
                exits.append(make_exit(T, "h", -20.65, -1.3, 1.3, [0, -1], force_open=True))
                exits.append(make_exit(T, "h", 20.65, -1.3, 1.3, [0, 1], force_open=True))
                ops[12] = [(-1.3, 1.3)]
                ops[13] = [(-1.3, 1.3)]
                exits.append(make_exit(T, "h", -6.40, -1.3, 1.3, [0, 1], force_open=True))
                exits.append(make_exit(T, "h", 6.40, -1.3, 1.3, [0, -1], force_open=True))
                exits.append(make_exit(T, "v", -9.06, -6.0, 6.0, [-1, 0], force_open=True))
                exits.append(make_exit(T, "v", 9.06, -6.0, 6.0, [1, 0], force_open=True))
            if has_bridges:
                ext_segs.append(("v", -BW, NORTH_BRIDGE_Y, -20.65))
                ext_segs.append(("v", BW, NORTH_BRIDGE_Y, -20.65))
                ext_segs.append(("v", -BW, 20.65, SOUTH_BRIDGE_Y))
                ext_segs.append(("v", BW, 20.65, SOUTH_BRIDGE_Y))
                exits.append(make_exit(T, "h", NORTH_BRIDGE_Y, -1.3, 1.3, [0, -1], force_open=True))
                exits.append(make_exit(T, "h", SOUTH_BRIDGE_Y, -1.3, 1.3, [0, 1], force_open=True))

        extra_walls, ext_lintels = build_exterior_walls(ext_segs, ops)

        # Solid elevator shafts & stair north/south walls
        extra_walls.extend([
            [1.42, -11.30, 4.40, -6.40],
            [1.42, 6.40, 4.40, 11.30],
            [-9.06, -11.40, -1.42, -11.20],
            [-9.06, -6.50, -1.42, -6.30],
            [-9.06, 6.30, -1.42, 6.50],
            [-9.06, 11.20, -1.42, 11.40],
        ])

        if is_10f:
            win_specs = [
                ("v", 9.06, -20.65, 20.65, [1, 0]),
                ("v", -12.65, -20.65, 20.65, [-1, 0]),
            ]
        else:
            win_specs = [
                ("v", 9.06, -20.65, -6.40, [1, 0]),
                ("v", 9.06, 6.40, 20.65, [1, 0]),
                ("v", -9.06, -20.65, -11.30, [-1, 0]),
                ("v", -9.06, 11.30, 20.65, [-1, 0]),
            ]
            if not is_breezeway:
                win_specs.append(("v", 9.06, -6.40, 6.40, [1, 0]))
                win_specs.append(("v", -9.06, -4.90, 4.90, [-1, 0]))
            if has_bridges and fkey != "B1":
                win_specs.append(("v", -BW, NORTH_BRIDGE_Y + 0.5, -21.0, [-1, 0], (), 1.0, 2.5, 2.8))
                win_specs.append(("v", BW, NORTH_BRIDGE_Y + 0.5, -21.0, [1, 0], (), 1.0, 2.5, 2.8))
                win_specs.append(("v", -BW, 21.0, SOUTH_BRIDGE_Y - 0.5, [-1, 0], (), 1.0, 2.5, 2.8))
                win_specs.append(("v", BW, 21.0, SOUTH_BRIDGE_Y - 0.5, [1, 0], (), 1.0, 2.5, 2.8))

        rooms = list(FLOOR_ROOMS[fkey])
        open_areas = [[-9.06, -6.30, 9.06, 6.30]] if fkey == "2F" else []
        fl_obj = compile_floor_rooms(
            T, fkey, fkey, level, fl_outline, rooms, stairs, exits,
            extra_walls=extra_walls, extra_open_areas=open_areas,
            open_slab_cuts=slab_cuts, windows_spec=win_specs,
        )
        fl_obj["lintels"].extend(ext_lintels)
        fl_obj["spaces"].append({"name": f"行政大樓 {fkey} 走廊", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, -14.0)})
        if fkey == "1F":
            fl_obj["spaces"].append({"name": "行政大樓穿堂", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, 0.0)})
        if has_bridges:
            fl_obj["spaces"].append({"name": f"北空橋（往圖書館 {fkey}）", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, (NORTH_BRIDGE_Y - 20.65) / 2)})
            fl_obj["spaces"].append({"name": f"南空橋（往教育大樓 {fkey}）", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, (SOUTH_BRIDGE_Y + 20.65) / 2)})
        floors_out.append(fl_obj)

    # Site boxes: R樓雙屋突 (36.0..39.6m above 10F) + 1F skybridge support columns (0..3.6m)
    site_boxes = [
        {"r": [-5.0, -11.3, 4.5, -6.3], "y": [36.0, 39.6], "mat": "outer", "block": False},
        {"r": [-5.0, 6.3, 4.5, 11.3], "y": [36.0, 39.6], "mat": "outer", "block": False},
    ]
    for cy in (-25.0, -31.0, -37.0, 25.0, 31.0, 37.0):
        for cx_col in (-1.4, 1.4):
            site_boxes.append({"r": [cx_col - 0.25, cy - 0.25, cx_col + 0.25, cy + 0.25], "y": [0.0, 3.6], "mat": "trim", "block": True})

    out = {
        "version": 1,
        "building": 179221556,
        "key": "heping-admin",
        "signText": "行政大樓",
        "floorHeight": FLOOR_H,
        "slab": SLAB,
        "transform": T,
        "palette": PALETTE,
        "finish": FINISH,
        "outline": [[round(x, 3), round(y, 3)] for x, y in list(full_outline.exterior.coords)[:-1]],
        "source": PLAN_PAGE,
        "floors": floors_out,
        "facade": [],
        "roofTriangles": poly_to_world_tris(top10_outline, T),
        "roofLevel": 10 * FLOOR_H,
        "site": {"boxes": site_boxes},
    }
    dest = HP_BLDG / "179221556/interior.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Built 行政大樓 interior: {len(floors_out)} floors (B1–10F), bridges N={NORTH_BRIDGE_Y} S={SOUTH_BRIDGE_Y}")


# ==============================================================================
# 2. 圖書館 (179221553): B1–5F, East/West/Central stairs, south bridge to Admin
# ==============================================================================
def build_library():
    cx, cz, deg = -86.2, -82.8, -20.0
    T = make_transform(cx, cz, deg)
    adm_T = make_transform(-47.8, -45.5, -20.0)
    # Exact x in Library frame where Admin's North Bridge (x=0) arrives at Library south wall (y=+7.7)
    bridge_x = round(to_drawing(T, *to_world(adm_T, 0.0, -20.65))[0], 3)  # ~ +23.0

    main_box = box(-41.6, -7.7, 41.6, 7.7)
    bumps = [
        box(28.5, 7.7, 33.8, 11.3),
        box(12.5, 7.7, 18.0, 11.3),
        box(-19.0, 7.7, -13.5, 11.3),
        box(-33.8, 7.7, -28.5, 11.3),
    ]
    outline_poly = unary_union([main_box, *bumps]).buffer(0)

    # Stairs:
    # West stair: [-33.8, -7.5, -28.5, -1.5] (entrance S -> corridor)
    # East stair: [28.5, -7.5, 33.8, -1.5]   (entrance S -> corridor)
    # Central main stair (1F–5F): [-4.0, -7.5, 4.0, -1.5] (entrance S -> open hall)
    ORDER = [("B1", -FLOOR_H), ("1F", 0.0), ("2F", FLOOR_H), ("3F", 2 * FLOOR_H), ("4F", 3 * FLOOR_H), ("5F", 4 * FLOOR_H)]
    FLOOR_ROOMS = {
        "B1": [
            ("地下室西書庫", "library", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.8)]),
            ("地下室中央書庫", "library", [-28.5, -7.7, 0.0, 1.5], [("S", -14.0, 2.2)]),
            ("地下室閱覽典藏室", "library", [0.0, -7.7, 28.5, 1.5], [("S", 14.0, 2.2)]),
            ("地下室東機房", "storage", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
        "1F": [
            ("圖書館辦公室", "office", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.6)]),
            ("期刊閱報區", "library", [-28.5, -7.7, -4.5, 1.5], [("S", -16.0, 2.6)]),
            ("流通服務大廳", "library", [4.5, -7.7, 21.5, 1.5], [("S", 13.0, 2.6)]),
            ("一樓參考室", "library", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
        "2F": [
            ("二樓行政辦公室", "office", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.6)]),
            ("二樓西開架書庫", "library", [-28.5, -7.7, -4.5, 1.5], [("S", -16.0, 2.6)]),
            ("二樓東閱覽區", "library", [4.5, -7.7, 28.5, 1.5], [("S", 16.0, 2.6)]),
            ("二樓特藏室", "library", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
        "3F": [
            ("三樓研討室（西）", "conference", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.6)]),
            ("三樓西開架書庫", "library", [-28.5, -7.7, -4.5, 1.5], [("S", -16.0, 2.6)]),
            ("三樓東開架書庫", "library", [4.5, -7.7, 28.5, 1.5], [("S", 16.0, 2.6)]),
            ("三樓研討室（東）", "conference", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
        "4F": [
            ("四樓研討室（西）", "conference", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.6)]),
            ("四樓西開架書庫", "library", [-28.5, -7.7, -4.5, 1.5], [("S", -16.0, 2.6)]),
            ("四樓東開架書庫", "library", [4.5, -7.7, 28.5, 1.5], [("S", 16.0, 2.6)]),
            ("四樓視聽閱覽室", "library", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
        "5F": [
            ("五樓西研究區", "library", [-41.6, -7.7, -33.8, 7.7], [("E", 3.5, 1.6)]),
            ("五樓西閱覽大廳", "library", [-28.5, -7.7, -4.5, 1.5], [("S", -16.0, 2.6)]),
            ("五樓東閱覽大廳", "library", [4.5, -7.7, 28.5, 1.5], [("S", 16.0, 2.6)]),
            ("五樓研究小間區", "office", [33.8, -7.7, 41.6, 7.7], [("W", 3.5, 1.6)]),
        ],
    }

    floors_out = []
    for idx, (fkey, level) in enumerate(ORDER):
        stairs = []
        if fkey != "5F":
            stairs.append(make_stair("lib-west-stair", [-33.6, -7.4, -28.7, -1.8], "S"))
            stairs.append(make_stair("lib-east-stair", [28.7, -7.4, 33.6, -1.8], "S"))
            if fkey != "B1":
                stairs.append(make_stair("lib-center-stair", [-3.8, -7.4, 3.8, -1.8], "S"))

        slab_cuts = []
        if idx > 0:
            slab_cuts.append(box(-33.55, -7.35, -28.75, -1.85))
            slab_cuts.append(box(28.75, -7.35, 33.55, -1.85))
            if idx > 1:
                slab_cuts.append(box(-3.75, -7.35, 3.75, -1.85))

        ext_segs = [
            ("h", -7.7, -41.6, 41.6),   # 0: North facade
            ("h", 7.7, -41.6, 41.6),    # 1: South facade (faces roundabout & Admin!)
            ("v", -41.6, -7.7, 7.7),    # 2: West end
            ("v", 41.6, -7.7, 7.7),     # 3: East end
        ]
        south_ops = []
        exits = []
        if fkey == "1F":
            # Main south entrance facing roundabout + east entrance to Admin breezeway
            south_ops.extend([(-2.5, 2.5), (bridge_x - 1.3, bridge_x + 1.3)])
            exits.append(make_exit(T, "h", 7.7, -2.5, 2.5, [0, 1], force_open=True))
            exits.append(make_exit(T, "h", 7.7, bridge_x - 1.3, bridge_x + 1.3, [0, 1], force_open=True))
        elif fkey in ("B1", "2F", "3F", "4F"):
            # Bridge connection to Admin Building!
            south_ops.append((bridge_x - 1.3, bridge_x + 1.3))
            exits.append(make_exit(T, "h", 7.7, bridge_x - 1.3, bridge_x + 1.3, [0, 1], force_open=True))

        extra_walls, ext_lintels = build_exterior_walls(ext_segs, {1: south_ops})
        # Close south bump-outs as solid service/restroom volumes
        for bx0, bx1 in [(-33.8, -28.5), (-19.0, -13.5), (12.5, 18.0), (28.5, 33.8)]:
            extra_walls.append([bx0, 7.7, bx1, 11.3])
        # Stairwell side walls
        extra_walls.extend([
            [-33.8, -7.7, -33.6, -1.8], [-28.7, -7.7, -28.5, -1.8],
            [28.5, -7.7, 28.7, -1.8], [33.6, -7.7, 33.8, -1.8],
        ])

        win_specs = [
            ("h", -7.7, -41.6, 41.6, [0, -1]),
            ("h", 7.7, -41.6, 41.6, [0, 1], south_ops + [(-34, -28), (-19.5, -13), (12, 18.5), (28, 34)]),
            ("v", -41.6, -7.7, 7.7, [-1, 0]),
            ("v", 41.6, -7.7, 7.7, [1, 0]),
        ]
        fl_obj = compile_floor_rooms(
            T, fkey, fkey, level, outline_poly, FLOOR_ROOMS[fkey], stairs, exits,
            extra_walls=extra_walls, open_slab_cuts=slab_cuts, windows_spec=win_specs,
        )
        fl_obj["lintels"].extend(ext_lintels)
        fl_obj["spaces"].append({"name": f"圖書館 {fkey} 走廊", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, 4.5)})
        floors_out.append(fl_obj)

    out = {
        "version": 1,
        "building": 179221553,
        "key": "heping-library",
        "signText": "圖書館",
        "floorHeight": FLOOR_H,
        "slab": SLAB,
        "transform": T,
        "palette": PALETTE,
        "finish": FINISH,
        "outline": [[round(x, 3), round(y, 3)] for x, y in list(outline_poly.exterior.coords)[:-1]],
        "source": PLAN_PAGE,
        "floors": floors_out,
        "facade": [],
        "roofTriangles": poly_to_world_tris(outline_poly, T),
        "roofLevel": 5 * FLOOR_H,
        "site": {},
    }
    dest = HP_BLDG / "179221553/interior.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Built 圖書館 interior: {len(floors_out)} floors, bridge_x={bridge_x}")


# ==============================================================================
# 3. 教育大樓 (179221555): B1–5F, East/West stairs, north bridge to Admin
# ==============================================================================
def build_education():
    cx, cz, deg = -54.5, 8.2, -20.0
    T = make_transform(cx, cz, deg)
    adm_T = make_transform(-47.8, -45.5, -20.0)
    bridge_x = round(to_drawing(T, *to_world(adm_T, 0.0, 20.65))[0], 3)  # ~ +24.66

    main_box = box(-41.6, -7.7, 41.6, 7.7)
    bumps = [
        box(-32.5, -11.2, -27.0, -7.7),
        box(-20.5, -11.2, -15.0, -7.7),
        box(7.5, -11.2, 13.0, -7.7),
        box(25.5, -11.2, 31.5, -7.7),
    ]
    outline_poly = unary_union([main_box, *bumps]).buffer(0)

    # Corridor along north side: y in [-7.7, -4.4] (between north wall and south classrooms)
    # Stairs in west & east stair bays on south side (matching edu_12F.pdf):
    # West stair: [-32.5, 1.5, -27.0, 7.4] (entrance N -> corridor)
    # East stair: [25.5, 1.5, 31.5, 7.4]   (entrance N -> corridor)
    ORDER = [("B1", -FLOOR_H), ("1F", 0.0), ("2F", FLOOR_H), ("3F", 2 * FLOOR_H), ("4F", 3 * FLOOR_H), ("5F", 4 * FLOOR_H)]
    FLOOR_ROOMS = {
        "B1": [
            ("教育 B01 教室", "classroom", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.6)]),
            ("教育 B02 教室", "classroom", [-27.0, -4.4, -13.0, 7.7], [("N", -20.0, 1.6)]),
            ("教育 B03 研討室", "classroom", [-13.0, -4.4, 0.0, 7.7], [("N", -6.5, 1.6)]),
            ("教育 B04 教室", "classroom", [0.0, -4.4, 13.0, 7.7], [("N", 6.5, 1.6)]),
            ("教育 B05 儲藏室", "storage", [13.0, -4.4, 25.5, 7.7], [("N", 19.0, 1.6)]),
            ("教育 B06 機房", "storage", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.6)]),
        ],
        "1F": [
            ("1101 系辦公室", "office", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.6)]),
            ("1102 教室", "classroom", [-27.0, -4.4, -13.0, 7.7], [("N", -20.0, 1.6)]),
            ("1103 視聽教室", "classroom", [-13.0, -4.4, 0.0, 7.7], [("N", -6.5, 1.6)]),
            ("1104 教室", "classroom", [0.0, -4.4, 13.0, 7.7], [("N", 6.5, 1.6)]),
            ("1105 演講廳", "hall", [13.0, -4.4, 25.5, 7.7], [("N", 19.0, 2.0)]),
            ("1106 辦公室", "office", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.6)]),
        ],
        "2F": [
            ("1201 研究室", "office", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.4)]),
            ("1202 教室", "classroom", [-27.0, -4.4, -15.0, 7.7], [("N", -21.0, 1.6)]),
            ("1203 教授研究室（西）", "office", [-15.0, -4.4, -5.0, 7.7], [("N", -10.0, 1.4)]),
            ("1204 教授研究室（中）", "office", [-5.0, -4.4, 5.0, 7.7], [("N", 0.0, 1.4)]),
            ("1205 教授研究室（東）", "office", [5.0, -4.4, 15.0, 7.7], [("N", 10.0, 1.4)]),
            ("1206 會議室", "conference", [15.0, -4.4, 25.5, 7.7], [("N", 20.0, 1.6)]),
            ("1207 辦公室", "office", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.4)]),
        ],
        "3F": [
            ("1301 教室", "classroom", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.6)]),
            ("1302 教室", "classroom", [-27.0, -4.4, -13.0, 7.7], [("N", -20.0, 1.6)]),
            ("1303 教室", "classroom", [-13.0, -4.4, 0.0, 7.7], [("N", -6.5, 1.6)]),
            ("1304 教室", "classroom", [0.0, -4.4, 13.0, 7.7], [("N", 6.5, 1.6)]),
            ("1305 教室", "classroom", [13.0, -4.4, 25.5, 7.7], [("N", 19.0, 1.6)]),
            ("1306 研討室", "conference", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.6)]),
        ],
        "4F": [
            ("1401 教室", "classroom", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.6)]),
            ("1402 教室", "classroom", [-27.0, -4.4, -13.0, 7.7], [("N", -20.0, 1.6)]),
            ("1403 教室", "classroom", [-13.0, -4.4, 0.0, 7.7], [("N", -6.5, 1.6)]),
            ("1404 教室", "classroom", [0.0, -4.4, 13.0, 7.7], [("N", 6.5, 1.6)]),
            ("1405 教室", "classroom", [13.0, -4.4, 25.5, 7.7], [("N", 19.0, 1.6)]),
            ("1406 研討室", "conference", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.6)]),
        ],
        "5F": [
            ("1501 教室", "classroom", [-41.6, -4.4, -32.5, 7.7], [("N", -37.0, 1.6)]),
            ("1502 教室", "classroom", [-27.0, -4.4, -13.0, 7.7], [("N", -20.0, 1.6)]),
            ("1503 教室", "classroom", [-13.0, -4.4, 0.0, 7.7], [("N", -6.5, 1.6)]),
            ("1504 教室", "classroom", [0.0, -4.4, 13.0, 7.7], [("N", 6.5, 1.6)]),
            ("1505 研討室", "conference", [13.0, -4.4, 25.5, 7.7], [("N", 19.0, 1.6)]),
            ("1506 視聽教室", "classroom", [31.5, -4.4, 41.6, 7.7], [("N", 36.5, 1.6)]),
        ],
    }

    floors_out = []
    for idx, (fkey, level) in enumerate(ORDER):
        stairs = []
        if fkey != "5F":
            stairs.append(make_stair("edu-west-stair", [-32.3, -4.2, -27.2, 2.0], "N"))
            stairs.append(make_stair("edu-east-stair", [25.7, -4.2, 31.3, 2.0], "N"))

        slab_cuts = []
        if idx > 0:
            slab_cuts.append(box(-32.25, -4.15, -27.25, 1.95))
            slab_cuts.append(box(25.75, -4.15, 31.25, 1.95))

        ext_segs = [
            ("h", -7.7, -41.6, 41.6),   # 0: North facade (faces roundabout & Admin!)
            ("h", 7.7, -41.6, 41.6),    # 1: South facade
            ("v", -41.6, -7.7, 7.7),    # 2: West end
            ("v", 41.6, -7.7, 7.7),     # 3: East end
        ]
        north_ops = []
        exits = []
        if fkey == "1F":
            north_ops.extend([(-2.5, 2.5), (bridge_x - 1.3, bridge_x + 1.3)])
            exits.append(make_exit(T, "h", -7.7, -2.5, 2.5, [0, -1], force_open=True))
            exits.append(make_exit(T, "h", -7.7, bridge_x - 1.3, bridge_x + 1.3, [0, -1], force_open=True))
        elif fkey in ("B1", "2F", "3F", "4F"):
            north_ops.append((bridge_x - 1.3, bridge_x + 1.3))
            exits.append(make_exit(T, "h", -7.7, bridge_x - 1.3, bridge_x + 1.3, [0, -1], force_open=True))

        extra_walls, ext_lintels = build_exterior_walls(ext_segs, {0: north_ops})
        for bx0, bx1 in [(-32.5, -27.0), (-20.5, -15.0), (7.5, 13.0), (25.5, 31.5)]:
            extra_walls.append([bx0, -11.2, bx1, -7.7])
        # Stairwell side walls
        extra_walls.extend([
            [-32.5, -4.4, -32.3, 7.7], [-27.2, -4.4, -27.0, 7.7],
            [25.5, -4.4, 25.7, 7.7], [31.3, -4.4, 31.5, 7.7],
        ])

        win_specs = [
            ("h", -7.7, -41.6, 41.6, [0, -1], north_ops + [(-33, -26.5), (-21, -14.5), (7, 13.5), (25, 32)]),
            ("h", 7.7, -41.6, 41.6, [0, 1]),
            ("v", -41.6, -7.7, 7.7, [-1, 0]),
            ("v", 41.6, -7.7, 7.7, [1, 0]),
        ]
        fl_obj = compile_floor_rooms(
            T, fkey, fkey, level, outline_poly, FLOOR_ROOMS[fkey], stairs, exits,
            extra_walls=extra_walls, open_slab_cuts=slab_cuts, windows_spec=win_specs,
        )
        fl_obj["lintels"].extend(ext_lintels)
        fl_obj["spaces"].append({"name": f"教育大樓 {fkey} 走廊", "num": None, "type": "corridor", "anchor": to_world(T, 0.0, -6.0)})
        floors_out.append(fl_obj)

    out = {
        "version": 1,
        "building": 179221555,
        "key": "heping-education",
        "signText": "教育大樓",
        "floorHeight": FLOOR_H,
        "slab": SLAB,
        "transform": T,
        "palette": PALETTE,
        "finish": FINISH,
        "outline": [[round(x, 3), round(y, 3)] for x, y in list(outline_poly.exterior.coords)[:-1]],
        "source": PLAN_PAGE,
        "floors": floors_out,
        "facade": [],
        "roofTriangles": poly_to_world_tris(outline_poly, T),
        "roofLevel": 5 * FLOOR_H,
        "site": {},
    }
    dest = HP_BLDG / "179221555/interior.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Built 教育大樓 interior: {len(floors_out)} floors, bridge_x={bridge_x}")


def main():
    build_admin()
    build_library()
    build_education()


if __name__ == "__main__":
    main()
