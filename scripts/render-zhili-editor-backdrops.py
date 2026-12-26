"""Render each Zhili floor sheet into the plan.json drawing-metre frame for the web editor.

Output: buildings/zhili/editor/<floor>.png (K px per metre, x right, y down, origin at BOUNDS[0:2]) and
buildings/zhili/editor/meta.json. Re-run only if the source PDFs or page offsets change.
"""
import importlib.util, json
from pathlib import Path
import cv2, numpy as np, fitz
root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('ex', root / 'scripts/extract-zhili-walls.py'); ex = importlib.util.module_from_spec(spec); spec.loader.exec_module(ex)
plan = json.loads((root / 'buildings/zhili/plan.json').read_text(encoding='utf8'))
xs = [p[0] for f in plan['floors'] for ring in f['footprint'] for p in ring]; ys = [p[1] for f in plan['floors'] for ring in f['footprint'] for p in ring]
X0, Y0 = int(min(xs)) - 6, int(min(ys)) - 6; X1, Y1 = int(max(xs)) + 7, int(max(ys)) + 7
K, Z = 24, 3.0
out = root / 'buildings/zhili/editor'; out.mkdir(exist_ok=True)
W, H = (X1 - X0) * K, (Y1 - Y0) * K
for lab in ex.FLOORS:
    if lab in ('B1', '1F'): continue  # unpublished sheets: redrawn by draw-simulator-plans.py, never rendered
    page, tf = ex.page_of(lab)
    pm = page.get_pixmap(matrix=fitz.Matrix(Z, Z), colorspace=fitz.csGRAY)
    src = np.frombuffer(pm.samples, np.uint8).reshape(pm.h, pm.w)
    o = np.array(tf(fitz.Point(0, 0))); ex_ = np.array(tf(fitz.Point(1, 0))) - o; ey = np.array(tf(fitz.Point(0, 1))) - o
    A = np.array([[ex_[0], ey[0]], [ex_[1], ey[1]]])           # metres per PDF point
    M = np.hstack([K * A / Z, (K * (o - np.array([X0, Y0])))[:, None]])
    dst = cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_AREA, borderValue=255)
    cv2.imwrite(str(out / f'{lab}.png'), dst, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    print(lab, dst.shape, (out / f'{lab}.png').stat().st_size // 1024, 'KB')
(out / 'meta.json').write_text(json.dumps({'bounds': [X0, Y0, X1, Y1], 'pxPerMetre': K, 'floors': ex.FLOORS}), encoding='utf8')
