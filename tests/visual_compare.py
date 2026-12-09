"""截圖視覺回歸比對（Pillow + NumPy，專案已在用，沒有新增依賴）。

用途：改地形、道路、鋪面後，比較「同一個視角」的新舊截圖，抓出縫隙、浮空、斷層造成的像素差。
在瀏覽器測試裡的用法：

    from visual_compare import check_screenshot
    check_screenshot(page.screenshot(), 'gate-ground')   # 第一次沒有基準圖：自動建立並回傳 'created'

基準圖放在 tests/visual-baselines/，差異圖放在 /tmp/nknu-visual-diff/。
基準圖必須和比對時使用同一套繪圖環境（同一台機器或同一個 CI 映像）產生；
雲端的軟體繪圖（SwiftShader）與 Mac 的 GPU 繪出來的像素不會相同，不要混用。
更新基準：NKNU_UPDATE_VISUAL=1 python tests/某測試.py

命令列：python tests/visual_compare.py 舊.png 新.png [--diff 差異.png]
"""
import io
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BASELINE_DIR = Path(__file__).resolve().parent / 'visual-baselines'
DIFF_DIR = Path('/tmp/nknu-visual-diff')


def _load(src):
    if isinstance(src, (bytes, bytearray)):
        img = Image.open(io.BytesIO(src))
    else:
        img = Image.open(src)
    return np.asarray(img.convert('RGB'), dtype=np.int16)


def compare(a, b, channel_tolerance=12, max_diff_ratio=0.0002, diff_path=None):
    """比較兩張圖。每個色版差超過 channel_tolerance 的像素算「不同」；
    不同像素占全圖比例超過 max_diff_ratio 就判定失敗。回傳統計字典。"""
    ia, ib = _load(a), _load(b)
    if ia.shape != ib.shape:
        return {'ok': False, 'reason': f'尺寸不同 {ia.shape} vs {ib.shape}', 'ratio': 1.0, 'pixels': 0}
    mask = (np.abs(ia - ib) > channel_tolerance).any(axis=2)
    pixels = int(mask.sum())
    ratio = pixels / mask.size
    if diff_path and pixels:
        out = (ib * .35 + 255 * .65).astype(np.uint8)  # 淡化的新圖當底，差異像素塗紅
        out[mask] = (214, 69, 65)
        Path(diff_path).parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(out).save(diff_path)
    return {'ok': ratio <= max_diff_ratio, 'ratio': ratio, 'pixels': pixels, 'reason': None}


def check_screenshot(png_bytes, name, **kw):
    """對照 tests/visual-baselines/<name>.png。失敗時丟 AssertionError 並寫出差異圖。"""
    BASELINE_DIR.mkdir(exist_ok=True)
    base = BASELINE_DIR / f'{name}.png'
    if os.environ.get('NKNU_UPDATE_VISUAL') or not base.exists():
        base.write_bytes(png_bytes)
        return 'created'
    diff = DIFF_DIR / f'{name}.png'
    r = compare(base, png_bytes, diff_path=diff, **kw)
    if not r['ok']:
        raise AssertionError(f"{name}: 與基準圖不同 {r['reason'] or ''} 比例 {r['ratio']:.4%}（{r['pixels']} px），差異圖 {diff}")
    return 'same'


if __name__ == '__main__':
    args = sys.argv[1:]
    diff = args[args.index('--diff') + 1] if '--diff' in args else None
    files = [x for x in args if not x.startswith('--') and x != diff]
    if len(files) != 2:
        sys.exit(__doc__)
    r = compare(files[0], files[1], diff_path=diff)
    print(r)
    sys.exit(0 if r['ok'] else 1)
