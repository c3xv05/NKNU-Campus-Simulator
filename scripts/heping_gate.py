"""Main gate of the Heping campus (user's street views of 2014-05 and 2024-04, 2026-12-31). Imported by apply-heping-plans.py.

Plan: NLSC 2024 orthophoto in the building grid (U, V absolute, metres). Heights: the photos, scaled by the plan width of the roof beam (25.8 m) and
checked with the guard standing beside the pillar: about +-0.4 m. Depth of the recesses, the coffers, the small rooms and the plants: approximations.
The advertising banner of 2014 on the inside of the north pillar is left out."""
from shapely.geometry import box
from heping_outer import DARK, GREY, WHITE, Outer

CONC, SHADE, RED, GOLD, STEEL = "#d9d3c6", "#c6bfb1", "#7a3b30", "#a98538", "#aeb4b6"
U0, U1 = -122.2, -118.6                                    # street side, campus side
ROOF = (-72.6, -46.8); NORTH, SOUTH = (-68.4, -66.3), (-52.5, -50.4)
CLEAR, SILL, HEAD, TOP = 7.6, 8.7, 10.7, 13.7              # under the lower beam, bottom and top of the recess with the lettering, roof beam


def gate_specs():
    o = Outer("main-gate", 0, 0); mid = (NORTH[1] + SOUTH[0]) / 2
    for v0, v1 in (NORTH, SOUTH):
        p = box(U0, v0, U1, v1); o.tier(p, 0, HEAD, CONC); o.stand(p)
    o.tier(box(U0, ROOF[0], U1, ROOF[1]), HEAD, TOP, CONC)
    span = lambda a, b: box(a, NORTH[1], b, SOUTH[0])
    o.part(span(U0, U0 + .3), CLEAR, SILL, CONC); o.part(span(U1 - .3, U1), CLEAR, SILL, CONC); o.part(span(U0 + .3, U1 - .3), CLEAR + .55, SILL, CONC)
    n = 7                                                   # coffered underside
    for i in range(1, n):
        v = NORTH[1] + (SOUTH[0] - NORTH[1]) * i / n; o.part(box(U0 + .3, v - .1, U1 - .3, v + .1), CLEAR + .05, CLEAR + .55, CONC)
    o.part(span((U0 + U1) / 2 - .1, (U0 + U1) / 2 + .1), CLEAR + .05, CLEAR + .55, CONC)
    o.part(span(U0 + 1.1, U1 - 1.1), SILL, HEAD, SHADE)                                       # back wall of both recesses
    # lettering: the school's name to the street, 誠敬宏遠 (written right to left) to the campus
    o.sign("國立高雄師範大學", U0 + .95, mid, -1, 0, SILL + .95, 1.45, RED, gap=1.13)
    o.sign("NATIONAL KAOHSIUNG NORMAL UNIVERSITY", U0, mid, -1, 0, (CLEAR + SILL) / 2, .5, GOLD, gap=.72)
    o.sign("遠宏敬誠", U1 - 1, mid, 1, 0, SILL + 1, 1.75, "#f4f2ec", gap=1.85)
    for i, c in enumerate("愛智慧"): o.sign(c, U1, (SOUTH[0] + SOUTH[1]) / 2, 1, 0, 4.9 - i * .75 - (.25 if i else 0), .62, "#8b877d")
    o.sign("·", U1, (SOUTH[0] + SOUTH[1]) / 2, 1, 0, 4.42, .5, "#8b877d")
    # guard windows in the faces towards the lane, folded steel gates beside the pillars
    for v, s in ((NORTH[1], 1), (SOUTH[0], -1)):
        o.pane((-121.3, v), (-119.6, v), 1., 2.4, box(U0, min(v, v - s), U1, max(v, v - s)))
        o.part(box(U1 + .15, min(v, v + s * .9), U1 + 1.5, max(v, v + s * .9)), 0, .12, GREY); fold = box(U1 + .15, min(v + s * .1, v + s * .8), U1 + 1.5, max(v + s * .1, v + s * .8)); o.stand(fold)
        for i in range(9): o.part(box(U1 + .2 + i * .15, min(v + s * .1, v + s * .8), U1 + .285 + i * .15, max(v + s * .1, v + s * .8)), .12, 1.45, STEEL)
    # low rooms behind the pillars: guard room (north), store at the end of the car shed (south)
    g = box(-121.6, -72.4, U1, NORTH[0]); o.tier(g, 0, 2.9, WHITE); o.stand(g); o.pane((U1, -71.9), (U1, -69.6), 1., 2.3, g)
    s = box(-121.6, -48., U1 + .1, -43.8); o.tier(s, 0, 2.75, CONC); o.stand(s)
    d = o.spec("和平校區大門", 1, box(U0, ROOF[0], U1, ROOF[1]), "平面依 NLSC 2024 正射影像；外形、字與高度依使用者提供的街景（2014 年 5 月、2024 年 4 月），以梁長 25.8m 與門柱旁警衛身高換算，約 ±0.4m；凹槽深度、格子梁、兩側小屋與花木為估計", CONC)
    d["ring"] = o.ring(box(U0, ROOF[0], U1, ROOF[1]).exterior); d["minor"] = True; d["planSource"] = "https://maps.nlsc.gov.tw/"
    return {"main-gate": d}
