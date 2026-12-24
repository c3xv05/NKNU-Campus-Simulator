"""Shared reading of the 科技大樓 (工教大樓) floor-plan PDFs (buildings/technology/source/).

Frame: drawing metres on the ROOF sheet, x = page_x * S, y = page_y * S (y points down the sheet). The world placement
supersedes the hand-traced outline of scripts/place-drawn-buildings.py, which was up to 4 m off the sheets.
"""
import json, math
from pathlib import Path
import numpy as np
import pymupdf as fitz

ROOT = Path(__file__).resolve().parents[1]
B = ROOT / 'buildings/technology'
S = 25.4 / 72 * .3 * math.sqrt(2)      # 1:300 sheets drawn on A3, printed on A4 (column bay 7.0 m)
THETA = math.radians(70)
# World placement (NLSC 2023 orthophoto): the 1F sheet laid on the driveway, retaining walls and tiled paths at ground level; the roofs
# in that photo lean about 9 m to the east, so they only fix the rotation and the scale. PIVOT = middle of the skylight.
PIVOT, AT = (39.53, 36.93), (-19.3, -482.0)
_c, _s = math.cos(THETA), math.sin(THETA)
T = (AT[0] - (_c * PIVOT[0] - _s * PIVOT[1]), AT[1] - (_s * PIVOT[0] + _c * PIVOT[1]))
# (scale, dx, dy) onto the roof sheet, measured by line-raster correlation (+-3 cm). 1F was plotted 4.7 % smaller than the others.
SHEET = {'roof': (1., 0., 0.), '5F': (1., -2.400, -0.686), '4F': (1., -0.882, -1.127), '3F': (1., -1.176, -1.127), '2F': (1., -1.176, -1.127), '1F': (1.047, -4.555, -1.127)}


def to_world(p): return [round(_c * p[0] - _s * p[1] + T[0], 3), round(_s * p[0] + _c * p[1] + T[1], 3)]
def transform(): return {'a': _c, 'b': _s, 'tx': T[0], 'tz': T[1]}


def segments(fl):
    """All drawn lines of a sheet as [x0, y0, x1, y1] in drawing metres (page frame removed)."""
    page = fitz.open(B / f'source/{fl}.pdf')[0]; k, dx, dy = SHEET[fl]; out = []
    for d in page.get_drawings():
        for it in d['items']:
            if it[0] == 'l': pts = [it[1], it[2]]
            elif it[0] == 'qu': q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            else: r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            for a, b in zip(pts, pts[1:]): out.append((a.x * S * k + dx, a.y * S * k + dy, b.x * S * k + dx, b.y * S * k + dy))
    s = np.array(out); L = np.hypot(s[:, 2] - s[:, 0], s[:, 3] - s[:, 1])
    return s[(L > 1e-4) & (L < 110)]
