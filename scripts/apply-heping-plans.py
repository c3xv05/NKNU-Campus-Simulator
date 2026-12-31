"""Align Heping Campus buildings (positions, footprints, stepped tiers & heights) to official NKNU floor plans and NLSC 2024 orthophoto.

Idempotent: preserves original OSM ring in `beforePlanRing` on first run.
Run:
    python3 scripts/apply-heping-plans.py
    python3 scripts/build-heping.py
"""
import json
import math
from pathlib import Path

from heping_dorms import dorm_specs
from heping_gate import gate_specs
from heping_outer import outer_specs

ROOT = Path(__file__).resolve().parents[1]
BLDG_DIR = ROOT / "campuses/heping/buildings"
PLAN_PAGE = "https://c.nknu.edu.tw/affair/Page.aspx?PN=117&SN=16&Kind=maintain"

# Campus grid default angle: +u points ~ENE (-20.2 deg), +v points ~SSE (+69.8 deg).
GRID_DEG = -20.2


def to_world(pts, cx, cz, deg=GRID_DEG):
    rad = math.radians(deg)
    ca, sa = math.cos(rad), math.sin(rad)
    return [
        [round(cx + u * ca - v * sa, 3), round(cz + u * sa + v * ca, 3)]
        for u, v in pts
    ]


def rect(u0, v0, u1, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def dump(data):
    """One key per line; long geometry lists stay on one line each."""
    return "{\n" + ",\n".join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in data.items()) + "\n}\n"


def update_building(bid, spec):
    path = BLDG_DIR / bid / "building.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        data = json.loads(path.read_text())
        if "beforePlanRing" not in data and "ring" in spec:
            data["beforePlanRing"] = data["ring"]
    else:
        data = {"id": bid, "osm": None, "color": "#d7c6b0"}

    for k, v in spec.items():
        data[k] = v
    for k in ("facade", "groundRings"):
        if k not in spec: data.pop(k, None)
    if "tiers" not in spec and "tiers" in data:
        del data["tiers"]
    path.write_text(dump(data))
    return data


def ring_specs():
    """The three buildings round the roundabout, from their floor plans (scripts/build-heping-interiors.py). Heights: 1F floor .818 m
    above the ground, storeys 3.6 m (estimates). `groundRings` = what stands on the ground; the 1F-2F passages stay open."""
    place = json.loads((ROOT / "campuses/heping/source/plan-placement.json").read_text())
    L1, H = 0.818, 3.6
    lv = lambda n: round(L1 + H * n, 3)
    out = {}

    def tier(bid, y0, y1, pts):
        p = place[bid]
        return {"y0": y0, "y1": y1, "ring": to_world(pts, p["x"], p["z"], p["deg"]), "floorYs": [lv(i) for i in range(1, 10) if y0 + 1 < lv(i) < y1 - 1]}

    def spec(bid, name, levels, ring, tiers, ground, note):
        p = place[bid]
        out[bid] = {"name": name, "color": "#f1ede3", "levels": levels, "height": max(t["y1"] for t in tiers), "ring": to_world(ring, p["x"], p["z"], p["deg"]), "tiers": tiers,
                    "groundRings": [to_world(g, p["x"], p["z"], p["deg"]) for g in ground],
                    "confidence": note + "；平面取自校方各層平面圖線稿，位置依 NLSC 2024 正射影像與三棟空橋對齊；1F 高出地面 0.82m（圖面 5 階）；層高 3.6m、窗、底梁、女兒牆高度與白色外牆依校方完工照（總務處電子報 123、80 期）反算，約 ±0.1m", "planSource": PLAN_PAGE}

    adm = "179221556"
    n_wing = [(-9.6, -20.8), (9.6, -20.8), (9.6, -6.25), (-12.8, -6.25), (-12.8, -11.35), (-9.6, -11.35)]
    s_wing = [(u, -v) for u, v in reversed(n_wing)]
    body = [(-9.6, -20.8), (9.6, -20.8), (9.6, 20.8), (-9.6, 20.8), (-9.6, 11.35), (-12.8, 11.35), (-12.8, 6.25), (-9.6, 6.25), (-9.6, -6.25), (-12.8, -6.25), (-12.8, -11.35), (-9.6, -11.35)]
    n_link, s_link = rect(-1.3, -43.7, 1.3, -20.8), rect(-1.3, 20.8, 1.3, 42.8)
    spec(adm, "行政大樓", 10, body, [tier(adm, 0.0, lv(2), n_wing), tier(adm, 0.0, lv(2), s_wing), tier(adm, lv(2), lv(9), body), tier(adm, lv(9), 41.0, rect(-12.8, -20.8, 9.6, 20.8)),
         tier(adm, 0.0, round(lv(3) + 1.43, 3), n_link), tier(adm, 0.0, round(lv(3) + 1.43, 3), s_link)],
         [n_wing, s_wing, n_link, s_link], "B1–10F，1–2F 中央穿堂，B1–3F 兩側空橋、4F 為空橋露天屋頂")
    bumps = [(-33.75, -28.65), (-19.35, -14.25), (14.25, 19.35), (28.65, 33.75)]

    def comb(u0, u1):
        pts = [(u0, -6.4), (u1, -6.4)]
        for a, b in reversed(bumps):
            if a >= u0 - .01 and b <= u1 + .01:
                pts += [(b, 6.4), (b, 9.6), (a, 9.6), (a, 6.4)]
        pts = [p for i, p in enumerate([*pts[:2], *([(u1, 6.4)] if pts[2][0] < u1 - .1 else []), *pts[2:], *([(u0, 6.4)] if pts[-1][0] > u0 + .1 else [])])]
        clean = []
        for q in pts:                                             # drop corners that lie on the wing's own end
            if len(clean) > 1 and abs(clean[-1][0] - clean[-2][0]) < .01 and abs(q[0] - clean[-1][0]) < .01:
                clean.pop()
            clean.append(q)
        while abs(clean[-1][0] - clean[-2][0]) < .01 and abs(clean[0][0] - clean[-1][0]) < .01:
            clean.pop()
        return clean

    for bid, name, k in (("179221553", "圖書館", 1), ("179221555", "教育大樓", -1)):
        side = lambda pts: pts if k > 0 else [(u, -v) for u, v in reversed(pts)]
        west, east, full = side(comb(-41.6, -28.65)), side(comb(-19.35, 41.6)), side(comb(-41.6, 41.6))
        spec(bid, name, 5, full, [tier(bid, 0.0, lv(1), west), tier(bid, 0.0, lv(1), east), tier(bid, lv(1), lv(4), full), tier(bid, lv(4), 21.5, side(rect(-41.6, -6.4, 41.6, 9.6)))],
             [west, east], "B1–5F，1F 西段穿堂正對圓環步道")
    return out


def build_specs():
    specs = {}

    specs.update(ring_specs())

    specs.update(outer_specs())                                 # outer buildings (user 2026-12-25), scripts/heping_outer.py
    specs.update(dorm_specs())                                  # dormitories and staff houses (user 2026-12-31), scripts/heping_dorms.py

    specs.update(gate_specs())                                  # main gate (user 2026-12-31), scripts/heping_gate.py

    # 11. 給水池 (179222427): rename from OSM mislabel "研究生宿舍" per 和平配置圖.pdf (S)
    specs["179222427"] = {
        "name": "給水池",
        "confidence": "依校方和平配置圖修正名稱為「給水池」（原 OSM 誤標為研究生宿舍）；位置、輪廓與高度維持原 OSM 近似",
        "planSource": PLAN_PAGE,
    }

    return specs


def main():
    specs = build_specs()
    for bid, spec in specs.items():
        d = update_building(bid, spec)
        tiers_n = len(d.get("tiers", []))
        print(f"Updated {bid:20s} {d['name']:10s} L={d['levels']} H={d['height']:5.1f}m tiers={tiers_n}")


if __name__ == "__main__":
    main()
