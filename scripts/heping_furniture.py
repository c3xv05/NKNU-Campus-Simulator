"""Furniture and fixed seats of 綜合館（特教大樓＋愛閱館）and 活動中心 (user 2026-12-31: 家具和禮堂座椅).

furnish(building, Building, seats) -> (sets, blocks). The sheets draw no furniture and name almost no room, so the USE and the furniture of every room
are model approximations; only the raked rows, their aisles, the stage and the walls come from the sheets. Placement rules are those of
furnish_pieces.py (inside the room, clear of doors, stairs and windows, every door of a room reachable from every other one).
USES[building][storey] = [(use, u, v), ...]: a point inside the room, metres on the sheet. Rooms without an entry stay empty."""
import math
from shapely import affinity
from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union
import furnish_pieces as FP
from furnish_pieces import OPP, SIDES, WALL, footprint

FRONT = "y1 x1 y0 x0".split()


def tables(R, o):
    """Islands of tables with chairs over the whole room, benches and notice boards along the walls."""
    pu, pv = o.get("pitch", (4.2, 3.6)); w, d, k = 1.8, .9, 2; sx, sy = o.get("shift", (0, 0)); nx = max(1, int((R.x1 - R.x0 - 1.2) / pu)); ny = max(1, int((R.y1 - R.y0 - 1.0) / pv))
    for i in range(nx):
        for j in range(ny):
            x = (R.x0 + R.x1) / 2 + (i - (nx - 1) / 2) * pu + sx; y = (R.y0 + R.y1) / 2 + (j - (ny - 1) / 2) * pv + sy
            if not R.put("meeting", x, y, "y1", w, d, gap=.5): continue
            for q in range(k):
                for s in (-1, 1): R.put("chair", x + (q + .5) * w / k - w / 2, y + s * (d / 2 + .3), "y1" if s < 0 else "y0")
    edge(R, o)


def edge(R, o):
    for s in R.blank(): R.line("bulletin", s, 2, z=1.0, step=5, m=1)
    for s in R.blank()[:3]: R.line("bench", s, 9, step=5, m=.8)
    R.line("plant", R.bright(), 3, step=5, m=.4); any(R.line("bins", s, 1) for s in SIDES)


def assembly(R, o):
    """Rows of loose chairs in front of a lectern, wide aisles; the rest of the floor stays free."""
    fr = o.get("front") or R.front(); at, a, b, L = R.frame(fr); FP.teaching_wall(R, fr); n = min(o.get("n", 8), int((b - a - 3.6) / 1.24)); m = (a + b) / 2
    for r in range(min(o.get("rows", 14), int((L - 5) / 1.2))):
        for c in range(n):
            for s in (-1, 1): R.put("chair", *at(3.6 + r * 1.2, m + s * (.75 + (c + .5) * .62)), fr, gap=.01)
    edge(R, o)


def openhall(R, o): edge(R, o)


def dressing(R, o):
    """Dressing room behind the stage: a make-up counter with stools."""
    for s in R.blank():
        if R.line("counter", s, 1, w=1.4, h=.78):
            q = R.items[-1]; x, y = q["at"]; f = q["f"]; g = .6
            for k in (-.35, .35): R.put("stool", *((x + (g if f == "x1" else -g), y + k) if f[0] == "x" else (x + k, y + (g if f == "y1" else -g))), OPP[f], .4, .4)
            break
    any(R.line("lockers", s, 1) for s in R.blank())


def servers(R, o):
    for s in R.blank()[:2]: R.line("server", s, 5, step=.62)
    FP.desks(R, R.bright(), 2) or FP.desks(R, R.blank()[1], 1)


def sofas(R, o):
    """Waiting groups in a hall: sofas facing each other over a low table."""
    for x, y in o["at"]:
        R.put("coffee", x, y, "y1")
        for s in (-1, 1): R.put("sofa", x, y + s * 1.15, "y1" if s < 0 else "y0", 1.9)
    for p in o.get("plants", ()): R.put("plant", *p, "y1")
    edge(R, o)


KINDS = {"classroom": FP.classroom, "office": FP.office, "computers": FP.computers, "seminar": FP.TF.seminar, "meeting": FP.meeting, "reading": FP.reading, "storage": FP.storage, "lobby": FP.lobby, "commons": FP.commons,
         "club": FP.club, "admin": FP.admin, "tables": tables, "assembly": assembly, "openhall": openhall, "dressing": dressing, "servers": servers, "sofas": sofas}
USES = {
 "179221837": {
  "B1": [("computers", 29.1, 4.5), ("lobby", 25.5, 10.8), ("servers", 34.3, 11.2), ("computers", 31.7, 16.8), ("office", 23.1, 16.8)],
  "1F": [("classroom", 4.4, 5.3), ("storage", 10.4, 3.8), ("storage", 10.5, 6.5), ("storage", 1.7, 10.3), ("office", 2.3, 16.8), ("office", 6.3, 16.8), ("office", 14.4, 18.0), ("lobby", 9.8, 12.8), ("computers", 29.1, 4.6), ("lobby", 29.1, 10.8), ("office", 35.1, 10.8), ("office", 35.0, 16.8), ("tables", 29.0, 16.9, {"pitch": (3.0, 2.7)}), ("office", 23.1, 16.9)],
  "2F": [("office", 2.3, 4.1), ("office", 2.3, 17.4), ("office", 14.6, 16.2), ("office", 6.3, 4.0), ("office", 6.3, 17.5), ("office", 10.4, 3.9), ("seminar", 3.7, 10.2), ("lobby", 11.8, 13.0), ("computers", 29.9, 4.7), ("lobby", 26.1, 11.6), ("lobby", 33.2, 10.8), ("classroom", 23.1, 16.8), ("tables", 29.7, 17.8, {"pitch": (3.6, 2.8)}), ("office", 35.5, 17.8), ("storage", 38.2, 17.6)],
  "3F": [("tables", 8.4, 10.7, {"shift": (-1.05, 0)}), ("storage", 18.7, 2.5), ("reading", 29.9, 4.7), ("lobby", 27.2, 10.3), ("lobby", 34.2, 10.8), ("tables", 25.1, 16.8, {"pitch": (3.4, 2.8)}), ("classroom", 34.4, 16.8)],
  "4F": [("classroom", 5.6, 4.5), ("lobby", 8.4, 10.8), ("tables", 3.5, 16.9, {"pitch": (3.4, 2.8)}), ("office", 10.4, 16.9), ("office", 14.5, 16.9), ("reading", 29.9, 4.7), ("computers", 29.9, 16.8), ("lobby", 27.2, 10.3), ("lobby", 34.2, 10.8), ("storage", 18.7, 2.5)],
 },
 "179221838": {
  "B1": [("storage", 12.1, 2.5), ("storage", 11.2, 10.8), ("storage", 11.3, 16.2), ("storage", 9.0, 71.4)],
  "1F": [("admin", 10.8, 18.6), ("sofas", 31.1, 36.4, {"at": [(36.5, 22), (24.5, 21.5), (24.5, 28)], "plants": [(39, 13), (24, 13)]}), ("tables", 11.2, 52.5), ("assembly", 39.5, 47.5, {"front": "x0"}), ("tables", 42.3, 59.9), ("club", 45.8, 18.6), ("storage", 39.4, 39.8), ("office", 35.7, 39.5), ("storage", 47.3, 66.6), ("storage", 35.8, 64.1)],
  "2F": [("tables", 8.0, 13.9), ("tables", 46.7, 21.2), ("storage", 48.9, 12.1), ("sofas", 15.6, 23.8, {"at": [(25, 33.5), (31, 33.5), (28, 13.5), (35, 13.5)]}), ("dressing", 53.6, 48.4), ("dressing", 53.6, 50.9), ("dressing", 53.6, 53.5), ("dressing", 53.6, 56.0), ("dressing", 53.6, 58.5), ("dressing", 53.6, 61.0), ("storage", 46.6, 68.1)],
  "3F": [("openhall", 19.2, 39.6, {"rect": (7, 11, 45, 37)}), ("commons", 9.6, 55.8), ("office", 53.6, 59.8), ("office", 53.6, 54.8), ("office", 53.6, 49.8), ("storage", 9.1, 22.7), ("storage", 48.9, 12.1)],
  "4F": [("tables", 49.2, 14.0), ("commons", 4.1, 49.8), ("office", 53.6, 59.8), ("office", 53.6, 54.8), ("office", 53.6, 49.8), ("storage", 44.8, 65.6), ("lobby", 18.3, 21.1)],
  "5F": [("tables", 49.2, 14.0), ("tables", 8.9, 15.0), ("assembly", 27.8, 65.9), ("office", 41.5, 66.6), ("lobby", 18.3, 20.8)],
  "6F": [("tables", 31.8, 10.0), ("seminar", 19.7, 2.9), ("club", 44.5, 7.4), ("lobby", 18.4, 22.4), ("storage", 18.5, 16.2), ("assembly", 14.5, 68.0, {"rect": (7, 62, 22, 68.8)})],
  "7F": [("assembly", 30.7, 9.4, {"rect": (16, 0, 42.5, 9), "front": "x1"}), ("tables", 11.2, 20.1), ("tables", 14.5, 50.0, {"rect": (-2, 27, 23, 62)}), ("office", 18.8, 65.9), ("office", 19.4, 16.9), ("storage", 42.7, 8.6)],
  "8F": [("tables", 10.7, 15.7), ("openhall", 14.5, 50.0), ("lobby", 18.3, 22.8)],
  "9F": [("tables", 10.7, 14.0), ("lobby", 20.1, 22.1), ("tables", 14.9, 69.0, {"rect": (9, 64, 18, 69)})],
 },
}


def furnish(bid, B, seats=()):
    sets, blocks, report = [], [], []; labels = list(dict.fromkeys(s["f"] for s in B.spaces)); T = {f: [] for f in labels}
    for label in labels:
        here = [s for s in B.spaces if s["f"] == label]; uses = USES.get(bid, {}).get(label, ()); doors = [d for d in here[0]["doors"]]; panes = [(a, b) for a, b, *_ in B.panes]
        mouths = [a["p"].buffer(.35).intersection(b["p"].buffer(.35)) for i, a in enumerate(here) for b in here[:i] if abs(a["l"] - b["l"]) < .5]; mouths = [m.difference(B.walls[label].buffer(.02)).buffer(-.1).buffer(1.0) for m in mouths]
        keep = [*mouths, B.stairfoot[label]] + [Point(u, v).buffer(.95) for n, f, u, v in B.names if f == label]; done = set()
        for i, (use, u, v, *opt) in enumerate(uses):
            s = min(here, key=lambda q: q["p"].distance(Point(u, v))); assert s["p"].distance(Point(u, v)) < .3, (bid, label, use, u, v); assert id(s) not in done, (label, use); done.add(id(s))
            name = "@" + use; FP.BY_NAME[:] = [(name, (KINDS[use], {"v": i, **(opt[0] if opt else {})}))]
            y = s["l"]; low = [g for g, h in B.M.lids if y - .3 < h < y + 2.3]; win = [(a, b) for a, b in panes]; q, _, rem = FP.furnish("heping", label, [(name, s["p"])], doors, win, s["H"] - .25, extra_keep=[*keep, *low])
            report += [(bid, label, use, u, v, *r[1:]) for r in rem]
            for k in q: T[label].append((y, k))
    for label, y, k in seats: T[label].append((y, k))
    for label in labels:
        if not T[label]: continue
        base = min(y for y, _ in T[label]); items = []
        for y, k in T[label]:
            z = round(y - base + k.get("z", 0) + .02, 3); items.append([k["p"], *k["at"], FRONT.index(k["f"]), round(k["w"], 3), round(k["d"], 3), round(k["h"], 3), z, round(k.get("a", 0), 2)])
        sets.append({"f": label, "y": round(base, 3), "items": items})
        solid = {}
        for y, k in T[label]:
            if k["p"] not in WALL: solid.setdefault((round(y, 3), min(1.7, max(.75, k["h"]))), []).append(footprint(k).buffer(.045, join_style=2))
        for (y, h), g in solid.items(): blocks += [(p, y, y + h) for p in getattr(unary_union(g), "geoms", [unary_union(g)])]
    for r in report: print("  furniture:", *r)
    return sets, blocks


def fixed(p, u, v, f="x1", a=0, w=.56): return {"p": p, "at": [round(u, 3), round(v, 3)], "f": f, "a": a, "w": w, "d": .5, "h": .95}


def seat_rows(area, label, y, u, v0, v1, aisles, w=.58, half=.55):
    """One row of theatre seats facing the stage (+u) between v0 and v1, broken by the aisles."""
    out = []; ends = [v0, *[q for a in aisles for q in (a - half, a + half)], v1]
    for a, b in zip(ends[::2], ends[1::2]):
        n = int((b - a) / w + 1e-6)
        for k in range(n):
            s = fixed("theatre", u, (a + b) / 2 + (k - (n - 1) / 2) * w, w=w - .01)
            if area.contains(footprint(s)): out.append((label, y, s))
    return out


def seat_arc(area, label, y, centre, r, aisles, w=.62):
    """Seats on an arc round the lecturer (centre), the audience west of it."""
    out = []; step = w / r; n = int(math.radians(75) / step)
    for k in range(-n, n + 1):
        t = k * step
        if any(abs(t - math.radians(g)) * r < .55 + w / 2 for g in aisles): continue
        s = fixed("theatreT", centre[0] - r * math.cos(t), centre[1] + r * math.sin(t), a=-math.degrees(t), w=w - .02)
        if area.contains(footprint(s)): out.append((label, y, s))
    return out
