"""Align Heping Campus buildings (positions, footprints, stepped tiers & heights) to official NKNU floor plans and NLSC 2024 orthophoto.

Idempotent: preserves original OSM ring in `beforePlanRing` on first run.
Run:
    python3 scripts/apply-heping-plans.py
    python3 scripts/build-heping.py
"""
import json
import math
from pathlib import Path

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


def circle_arc(cu, cv, r, deg0, deg1, steps=8):
    return [
        (
            cu + r * math.cos(math.radians(deg0 + (deg1 - deg0) * i / steps)),
            cv + r * math.sin(math.radians(deg0 + (deg1 - deg0) * i / steps)),
        )
        for i in range(steps + 1)
    ]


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
    if "tiers" not in spec and "tiers" in data:
        del data["tiers"]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return data


def build_specs():
    specs = {}

    # 1. 行政大樓 (179221556): 10F (10 * 3.6 = 36.0m, 10F wider to west) + R樓屋突 (+3.6m -> 39.6m)
    # Exact CAD dims: 41.30m (N-S) x 18.12m (E-W), plus two 3.59m stair/toilet projections on west side (10F full 21.71m).
    admin_cx, admin_cz, admin_deg = -47.8, -45.5, -20.0
    admin_ring_local = [
        (-9.06, -20.65),
        (9.06, -20.65),
        (9.06, 20.65),
        (-9.06, 20.65),
        (-9.06, 11.30),
        (-12.65, 11.30),
        (-12.65, 4.90),
        (-9.06, 4.90),
        (-9.06, -4.90),
        (-12.65, -4.90),
        (-12.65, -11.30),
        (-9.06, -11.30),
    ]
    admin_10f_local = rect(-12.65, -20.65, 9.06, 20.65)
    admin_pent_n = rect(-5.0, -11.3, 4.5, -6.3)
    admin_pent_s = rect(-5.0, 6.3, 4.5, 11.3)
    specs["179221556"] = {
        "name": "行政大樓",
        "levels": 10,
        "height": 39.6,
        "ring": to_world(admin_ring_local, admin_cx, admin_cz, admin_deg),
        "tiers": [
            {
                "y0": 0.0,
                "y1": 32.4,
                "ring": to_world(admin_ring_local, admin_cx, admin_cz, admin_deg),
                "floorYs": [round(3.6 * i, 2) for i in range(1, 9)],
            },
            {
                "y0": 32.4,
                "y1": 36.0,
                "ring": to_world(admin_10f_local, admin_cx, admin_cz, admin_deg),
                "floorYs": [],
            },
            {
                "y0": 36.0,
                "y1": 39.6,
                "ring": to_world(admin_pent_n, admin_cx, admin_cz, admin_deg),
                "floorYs": [],
            },
            {
                "y0": 36.0,
                "y1": 39.6,
                "ring": to_world(admin_pent_s, admin_cx, admin_cz, admin_deg),
                "floorYs": [],
            },
        ],
        "confidence": "依校方行政大樓 1F–10F（含 109–112 學年新版 2F/5F/6F/7F/9F/10F）與 R 樓平面圖外框與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 2. 圖書館 (179221553): 5F (5 * 3.6 = 18.0m)
    # Exact CAD dims: 83.2m (E-W) x 15.4m (N-S) + south stair/restroom bump-outs (3.6m deep).
    lib_cx, lib_cz, lib_deg = -86.2, -82.8, -20.0
    lib_local = [
        (-41.6, -7.7),
        (41.6, -7.7),
        (41.6, 7.7),
        (33.8, 7.7),
        (33.8, 11.3),
        (28.5, 11.3),
        (28.5, 7.7),
        (18.0, 7.7),
        (18.0, 11.3),
        (12.5, 11.3),
        (12.5, 7.7),
        (-13.5, 7.7),
        (-13.5, 11.3),
        (-19.0, 11.3),
        (-19.0, 7.7),
        (-28.5, 7.7),
        (-28.5, 11.3),
        (-33.8, 11.3),
        (-33.8, 7.7),
        (-41.6, 7.7),
    ]
    specs["179221553"] = {
        "name": "圖書館",
        "levels": 5,
        "height": 18.0,
        "ring": to_world(lib_local, lib_cx, lib_cz, lib_deg),
        "confidence": "依校方圖書館 1F–5F 平面圖外框（83.2×15.4m 含南側突出）與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 3. 教育大樓 (179221555): 5F (5 * 3.6 = 18.0m)
    # CAD S=1:250 (A3->A4): ~83.2m (E-W) x 15.4m (N-S) + north (-v, facing Admin) restroom bump-outs.
    edu_cx, edu_cz, edu_deg = -54.5, 8.2, -20.0
    edu_local = [
        (-41.6, -7.7),
        (-32.5, -7.7),
        (-32.5, -11.2),
        (-27.0, -11.2),
        (-27.0, -7.7),
        (-20.5, -7.7),
        (-20.5, -11.2),
        (-15.0, -11.2),
        (-15.0, -7.7),
        (7.5, -7.7),
        (7.5, -11.2),
        (13.0, -11.2),
        (13.0, -7.7),
        (25.5, -7.7),
        (25.5, -11.2),
        (31.5, -11.2),
        (31.5, -7.7),
        (41.6, -7.7),
        (41.6, 7.7),
        (-41.6, 7.7),
    ]
    specs["179221555"] = {
        "name": "教育大樓",
        "levels": 5,
        "height": 18.0,
        "ring": to_world(edu_local, edu_cx, edu_cz, edu_deg),
        "confidence": "依校方教育大樓 1F–5F 平面圖外框（83.2×15.4m 含北側廁所突出）與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 4. 文學大樓 (179221946): 5F (5 * 3.6 = 18.0m)
    # Exact CAD dims: 101.4m (E-W) with octagonal wings at east/west ends and south angled projections.
    lit_cx, lit_cz, lit_deg = -95.8, -116.8, -20.6
    lit_local = [
        (-50.7, -3.2),
        (-46.5, -7.8),
        (-39.5, -7.8),
        (-35.5, -6.5),
        (35.5, -6.5),
        (39.5, -7.8),
        (46.5, -7.8),
        (50.7, -3.2),
        (50.7, 7.8),
        (46.5, 12.2),
        (39.5, 12.2),
        (35.5, 7.0),
        (25.0, 7.0),
        (19.5, 13.5),
        (7.5, 13.5),
        (7.5, 7.0),
        (-7.5, 7.0),
        (-7.5, 13.5),
        (-19.5, 13.5),
        (-25.0, 7.0),
        (-35.5, 7.0),
        (-39.5, 12.2),
        (-46.5, 12.2),
        (-50.7, 7.8),
    ]
    specs["179221946"] = {
        "name": "文學大樓",
        "levels": 5,
        "height": 18.0,
        "ring": to_world(lit_local, lit_cx, lit_cz, lit_deg),
        "confidence": "依校方文學大樓 1F–5F 平面圖外框（101.4m 含兩側八角翼與南側凸出）與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 5. 愛閱館 (179221841) & 特教大樓 (179221837): 4F each (4 * 3.6 = 14.4m)
    comp_cx, comp_cz, comp_deg = -53.8, 42.2, -21.0
    specs["179221841"] = {
        "name": "愛閱館",
        "levels": 4,
        "height": 14.4,
        "ring": to_world(rect(-19.2, -9.5, 19.2, 0.0), comp_cx, comp_cz, comp_deg),
        "confidence": "依校方綜合館（電算中心及特教大樓）1F–4F 平面圖（37×18m）與 2024 正射影像定位，保留愛閱館名稱；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }
    specs["179221837"] = {
        "name": "特教大樓",
        "levels": 4,
        "height": 14.4,
        "ring": to_world(rect(-19.2, 0.0, 19.2, 9.5), comp_cx, comp_cz, comp_deg),
        "confidence": "依校方綜合館（電算中心及特教大樓）1F–4F 平面圖（37×18m）與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 6. 綜合大樓 / 理學大樓 (340553026): 4F stepped (4 * 3.6 = 14.4m)
    sci_cx, sci_cz, sci_deg = 96.5, -198.0, -20.5
    sci_u_local = [
        (-21.0, -47.0),
        (23.5, -47.0),
        (23.5, 47.0),
        (-21.0, 47.0),
        (-21.0, 31.0),
        (-7.5, 31.0),
        (-7.5, 22.0),
        (-2.5, 17.0),
        (10.0, 17.0),
        (10.0, -17.0),
        (-2.5, -17.0),
        (-7.5, -22.0),
        (-7.5, -31.0),
        (-21.0, -31.0),
    ]
    sci_12_local = [
        (-21.0, -47.0),
        (23.5, -47.0),
        (23.5, 47.0),
        (-21.0, 47.0),
        (-21.0, 31.0),
        (-7.5, 31.0),
        (-7.5, 22.0),
        (-2.5, 17.0),
        (-15.5, 17.0),
        (-28.0, 0.0),
        (-15.5, -17.0),
        (-2.5, -17.0),
        (-7.5, -22.0),
        (-7.5, -31.0),
        (-21.0, -31.0),
    ]
    sci_hole_n = rect(-6.0, -34.0, 10.5, -19.5)
    sci_hole_s = rect(-6.0, 19.5, 10.5, 34.0)
    specs["340553026"] = {
        "name": "綜合大樓",
        "levels": 4,
        "height": 14.4,
        "ring": to_world(sci_12_local, sci_cx, sci_cz, sci_deg),
        "tiers": [
            {
                "y0": 0.0,
                "y1": 7.2,
                "ring": to_world(sci_12_local, sci_cx, sci_cz, sci_deg),
                "holes": [
                    to_world(sci_hole_n, sci_cx, sci_cz, sci_deg),
                    to_world(sci_hole_s, sci_cx, sci_cz, sci_deg),
                ],
                "floorYs": [3.6],
            },
            {
                "y0": 7.2,
                "y1": 14.4,
                "ring": to_world(sci_u_local, sci_cx, sci_cz, sci_deg),
                "holes": [
                    to_world(sci_hole_n, sci_cx, sci_cz, sci_deg),
                    to_world(sci_hole_s, sci_cx, sci_cz, sci_deg),
                ],
                "floorYs": [10.8],
            },
        ],
        "confidence": "依校方理學（綜合）大樓 1F/2F/4F 平面圖（1–2F 含宏遠廳菱形區塊，3–4F 為 U 形退縮）與 2024 正射影像定位；層高 3.6m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 7. 藝術大樓 (art-building, NEW): 4F stepped (4 * 3.6 = 14.4m)
    # 1F–3F (0..10.8m): 48m (E-W) x 56m (N-S) courtyard ring with open central courtyard hole.
    # 4F (10.8..14.4m): West wing only (~12m x 52m along 和平一路).
    art_cx, art_cz, art_deg = -40.2, 187.5, -20.5
    art_outer = rect(-23.5, -28.0, 23.5, 28.0)
    art_hole = rect(-11.5, -16.0, 12.5, 16.0)
    art_4f = rect(-23.5, -26.0, -11.5, 26.0)
    specs["art-building"] = {
        "name": "藝術大樓",
        "levels": 4,
        "height": 14.4,
        "ring": to_world(art_outer, art_cx, art_cz, art_deg),
        "tiers": [
            {
                "y0": 0.0,
                "y1": 10.8,
                "ring": to_world(art_outer, art_cx, art_cz, art_deg),
                "holes": [to_world(art_hole, art_cx, art_cz, art_deg)],
                "floorYs": [3.6, 7.2],
            },
            {
                "y0": 10.8,
                "y1": 14.4,
                "ring": to_world(art_4f, art_cx, art_cz, art_deg),
                "floorYs": [],
            },
        ],
        "confidence": "OSM 缺失建物；依校方藝術大樓（工教大樓）1F–4F 平面圖（1–3F 回字中庭、4F 西翼）與 2024 正射影像補建；層高 3.6m 及外觀為模型近似",
        "source": PLAN_PAGE,
        "planSource": PLAN_PAGE,
    }

    # 8. 活動中心 (179221838): 9F stepped (total 35.9m)
    act_cx, act_cz, act_deg = -60.8, 113.2, -21.0
    act_t1 = [
        (-25.5, -36.5),
        (24.0, -36.5),
        (24.0, 36.0),
        (14.5, 36.0),
        (14.5, 31.5),
        (-13.5, 31.5),
        (-13.5, 36.5),
        (-24.5, 36.5),
        (-24.5, -14.0),
        (-27.5, -18.0),
        (-27.5, -32.0),
    ]
    act_t2 = [
        (-24.5, -35.5),
        (22.5, -35.5),
        (22.5, 25.5),
        (-21.0, 25.5),
        (-21.0, -12.0),
        (-24.5, -16.0),
    ]
    act_t3 = [
        (-24.0, -35.5),
        (21.5, -35.5),
        (21.5, 8.0),
        (5.5, 8.0),
        (5.5, -21.0),
        (-24.0, -21.0),
    ]
    act_t4 = (
        circle_arc(-17.8, -28.8, 7.2, 90, 270, steps=10)
        + [(21.5, -36.0), (21.5, -22.5), (-17.8, -21.6)]
    )
    specs["179221838"] = {
        "name": "活動中心",
        "levels": 9,
        "height": 35.9,
        "ring": to_world(act_t1, act_cx, act_cz, act_deg),
        "tiers": [
            {
                "y0": 0.0,
                "y1": 13.5,
                "ring": to_world(act_t1, act_cx, act_cz, act_deg),
                "floorYs": [4.5, 9.0],
            },
            {
                "y0": 13.5,
                "y1": 21.5,
                "ring": to_world(act_t2, act_cx, act_cz, act_deg),
                "floorYs": [17.5],
            },
            {
                "y0": 21.5,
                "y1": 28.7,
                "ring": to_world(act_t3, act_cx, act_cz, act_deg),
                "floorYs": [25.1],
            },
            {
                "y0": 28.7,
                "y1": 35.9,
                "ring": to_world(act_t4, act_cx, act_cz, act_deg),
                "floorYs": [32.3],
            },
        ],
        "confidence": "依校方活動中心 1F–9F 平面圖分層退縮量體（1–3F 基座 4.5m/層、4–5F 4.0m/層、6–9F 3.6m/層含西北圓形塔樓）與 2024 正射影像定位；層高及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 9. 體育館 (179163373): 3F tall arena (3 * 5.0 = 15.0m)
    gym_cx, gym_cz, gym_deg = 100.8, 29.2, -19.6
    r_tw = 4.6
    gym_local = (
        circle_arc(-28.0, -23.0, r_tw, 135, 315, steps=6)
        + circle_arc(28.0, -23.0, r_tw, 225, 405, steps=6)
        + circle_arc(28.0, 23.0, r_tw, 315, 495, steps=6)
        + circle_arc(-28.0, 23.0, r_tw, 45, 225, steps=6)
    )
    specs["179163373"] = {
        "name": "體育館",
        "levels": 3,
        "height": 15.0,
        "ring": to_world(gym_local, gym_cx, gym_cz, gym_deg),
        "confidence": "依校方體育館 1F–3F 平面圖外框（59.6×47.6m 含四角圓形梯塔）與 2024 正射影像定位；挑高層高 5.0m 及外觀為模型近似",
        "planSource": PLAN_PAGE,
    }

    # 10. 游泳池更衣室 (swimming-pool-house, NEW): 1F (4.0m)
    # Fits on the beige changing-room strip east of the pool (179163710) and west of dorm (179221687).
    pool_cx, pool_cz, pool_deg = 125.6, 114.6, -19.2
    specs["swimming-pool-house"] = {
        "name": "游泳池更衣室",
        "levels": 1,
        "height": 4.0,
        "ring": to_world(rect(-4.6, -24.8, 4.6, 24.8), pool_cx, pool_cz, pool_deg),
        "confidence": "OSM 缺失建物；依校方游泳池 1F 平面圖（更衣室棟約 9.5×50m）與 2024 正射影像補建於泳池東側；高度 4.0m 及外觀為模型近似",
        "source": PLAN_PAGE,
        "planSource": PLAN_PAGE,
    }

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
