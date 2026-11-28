#!/usr/bin/env python3
"""把 floorplan-editor.html 匯出的調整檔套用到 buildings/foresight/plan.json。

用法：
    python scripts/apply-plan-edits.py 調整檔.json            # 套用並寫回 plan.json
    python scripts/apply-plan-edits.py 調整檔.json --dry-run  # 只檢查、不寫入

套用後仍需執行 python scripts/build-building-catalog.py 重建室內，並跑 tests/jiyuan-*。
只更新既有項目的多邊形／門位置；不新增或刪除房間。
"""
import json
import math
import sys
from pathlib import Path

PLAN = Path(__file__).resolve().parent.parent / 'buildings' / 'foresight' / 'plan.json'
LIMIT = (0, 0, 1800, 1350)  # 原圖 180dpi 像素範圍


def fail(msg):
    sys.exit('錯誤：' + msg)


def tidy(v):
    v = round(float(v), 1)
    return int(v) if v == int(v) else v


def check_point(p, where):
    if not (isinstance(p, list) and len(p) == 2 and all(isinstance(v, (int, float)) and math.isfinite(v) for v in p)):
        fail(f'{where} 不是 [x, y]')
    if not (LIMIT[0] <= p[0] <= LIMIT[2] and LIMIT[1] <= p[1] <= LIMIT[3]):
        fail(f'{where} 超出圖面範圍：{p}')
    return [tidy(p[0]), tidy(p[1])]


def keep(old, new):
    """數值相同就保留原本的寫法（70.0 與 70 不算變更），避免無謂的 diff。"""
    if isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        return [keep(o, n) for o, n in zip(old, new)]
    return old if isinstance(old, (int, float)) and isinstance(new, (int, float)) and old == new else new


def check_polygon(poly, where):
    if not isinstance(poly, list) or len(poly) < 3:
        fail(f'{where} 至少需要 3 個角點')
    pts = [check_point(p, f'{where} 角點') for p in poly]
    area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))) / 2
    if area < 100:
        fail(f'{where} 面積過小（{area:.0f}），疑似誤操作')
    return pts


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry-run' in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    edits = json.loads(Path(args[0]).read_text(encoding='utf8'))
    if edits.get('format') != 'nknu-plan-edits' or edits.get('building') != 'foresight':
        fail('不是霽遠樓的調整檔')
    plan = json.loads(PLAN.read_text(encoding='utf8'))
    if edits.get('planBuilding') not in (None, plan['building']):
        fail('調整檔的建築 ID 與 plan.json 不符')
    changed, notes = [], []
    for e in edits.get('edits', []):
        kind, ident = e.get('kind'), str(e.get('id'))
        where = f'{kind}:{ident}'
        poly = check_polygon(e.get('polygon'), where)
        if kind == 'rooms':
            target = next((r for r in plan['rooms'] if str(r['number']) == ident), None)
            if target is None:
                fail(f'找不到房間 {ident}')
            target['polygon'] = keep(target['polygon'], poly)
            if 'door' in e:
                target['door'] = keep(target.get('door'), check_point(e['door'], where + ' 門'))
        elif kind == 'bathrooms':
            target = next((b for b in plan['bathrooms'] if b['id'] == ident), None)
            if target is None:
                fail(f'找不到浴室 {ident}')
            target['polygon'] = keep(target['polygon'], poly)
            if 'doors' in e:
                if len(e['doors']) != len(target.get('doors', [])):
                    fail(f'{where} 門數量不符')
                for d, at in zip(target['doors'], e['doors']):
                    d['at'] = keep(d['at'], check_point(at, where + ' 門'))
            notes.append(f'浴室 {ident}：設備 layout 沒有跟著移動，需要重跑 scripts/build-jiyuan-bath-layouts.py 並核對')
        elif kind == 'corridors':
            idx = int(ident)
            if not 0 <= idx < len(plan['corridors']):
                fail(f'找不到走廊 {ident}')
            plan['corridors'][idx] = keep(plan['corridors'][idx], poly)
        elif kind == 'publicSpaces':
            target = next((p for p in plan['publicSpaces'] if p['id'] == ident), None)
            if target is None:
                fail(f'找不到公共空間 {ident}')
            target['polygon'] = keep(target['polygon'], poly)
        else:
            fail(f'未知類型 {kind}')
        changed.append(where)
    print(f'已驗證 {len(changed)} 項：{", ".join(changed) or "（無）"}')
    for n in notes:
        print('注意：' + n)
    if not dry:
        PLAN.write_text(json.dumps(plan, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
        print('已寫回', PLAN)
        print('接著執行：python scripts/build-building-catalog.py，並跑 tests/jiyuan-interior-geometry.py、node tests/jiyuan-interior.mjs')


if __name__ == '__main__':
    main()
