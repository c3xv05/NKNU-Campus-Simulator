"""Optional local rebuild window for the shared surface generators.

The committed sidewalk / asphalt / pedestrian-patch data are not byte-for-byte reproducible from the current inputs
(later local edits were applied without a full regeneration). When REBUILD_WINDOW="west,north,east,south" is set,
a generator keeps the committed geometry outside that box and only takes the freshly built geometry inside it, so a
local change (e.g. facilities/library-junction) cannot silently alter distant areas.
"""
import os
from shapely.geometry import box, Polygon
from shapely.ops import unary_union


def window():
    raw = os.environ.get('REBUILD_WINDOW')
    if not raw:
        return None
    if raw.lstrip().startswith('['):
        # A JSON ring [[x,z],...] (or a list of rings) for long diagonal edits, e.g. data/sidewalk-gaps.js bands.
        import json
        rings = json.loads(raw)
        rings = [rings] if isinstance(rings[0][0], (int, float)) else rings
        return unary_union([Polygon(r).buffer(0) for r in rings]).buffer(0)
    w, n, e, s = map(float, raw.split(','))
    return box(w, n, e, s)


def merge(new, old, win):
    """New geometry inside the window, committed geometry outside it."""
    if win is None:
        return new
    return unary_union([new.intersection(win), old.difference(win)]).buffer(0)


def inside(points, win):
    """True when a ring/triangle (list of [x, z]) touches the window."""
    return win is not None and Polygon(points).buffer(0).intersects(win)


def regions_shape(regions):
    return unary_union([Polygon(r[0], r[1:]) for r in regions]).buffer(0)
