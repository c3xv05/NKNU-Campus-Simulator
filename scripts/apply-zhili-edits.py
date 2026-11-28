#!/usr/bin/env python3
"""把 zhili-editor.html 匯出的調整檔併入 buildings/zhili/overrides.json。

用法：
    python scripts/apply-zhili-edits.py 調整檔.json --dry-run   # 只驗證
    python scripts/apply-zhili-edits.py 調整檔.json             # 寫回 overrides.json

之後執行 python scripts/build-building-catalog.py 重建室內，並跑 node tests/zhili-interior.mjs。
只處理 wall／door／open／clear／nodoor／noexit；設備（fixture）與窗（window）不經此工具。
"""
import json
import math
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / 'buildings' / 'zhili' / 'overrides.json'
SEG = {'wall', 'door', 'open'}
RECT = {'clear', 'nodoor', 'noexit'}
FLOORS = {'B1', '1F', '2F'}
BOUNDS = (-10, -10, 90, 90)  # 圖面公尺，約略容許範圍


def fail(msg):
    sys.exit('錯誤：' + msg)


def num(v, where):
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v):
        fail(f'{where} 不是數字')
    if not BOUNDS[0] <= v <= BOUNDS[2]:
        fail(f'{where} 超出範圍：{v}')
    return round(float(v), 3)


def pt(p, where):
    if not (isinstance(p, list) and len(p) == 2):
        fail(f'{where} 不是 [x, y]')
    return [num(p[0], where), num(p[1], where)]


def clean(e):
    if not isinstance(e, dict):
        fail('編輯項目格式錯誤')
    kind, floor, ident = e.get('kind'), e.get('floor'), e.get('id')
    if kind not in SEG | RECT:
        fail(f'不支援的類型 {kind}')
    if floor not in FLOORS:
        fail(f'不支援的樓層 {floor}')
    if not isinstance(ident, str) or not ident:
        fail('缺少 id')
    out = {'id': ident, 'floor': floor, 'kind': kind}
    if kind in SEG:
        a, b = pt(e.get('a'), ident + ' a'), pt(e.get('b'), ident + ' b')
        if math.dist(a, b) < 0.1:
            fail(f'{ident} 長度過短')
        out.update(a=a, b=b)
    else:
        r = e.get('rect')
        if not (isinstance(r, list) and len(r) == 4):
            fail(f'{ident} rect 格式錯誤')
        r = [num(v, ident + ' rect') for v in r]
        if r[2] - r[0] < 0.1 or r[3] - r[1] < 0.1:
            fail(f'{ident} 範圍過小')
        out['rect'] = r
    return out


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1:
        sys.exit(__doc__)
    data = json.loads(Path(args[0]).read_text(encoding='utf8'))
    if data.get('format') != 'nknu-zhili-edits' or data.get('building') != 'zhili':
        fail('不是致理的調整檔')
    raw = PATH.read_text(encoding='utf8')
    ov = json.loads(raw)
    index = {}
    for i, e in enumerate(ov['edits']):
        index.setdefault(e['id'], []).append(i)
    stats = {'add': 0, 'update': 0, 'delete': 0}
    for op in data.get('ops', []):
        kind = op.get('op')
        if kind == 'delete':
            ids = index.get(op.get('id'))
            if not ids:
                fail(f"找不到要刪除的 {op.get('id')}")
            if len(ids) > 1:
                fail(f"id {op['id']} 在 overrides.json 中重複，無法判斷要刪哪一筆，請改用手動處理")
            if ov['edits'][ids[0]]['kind'] not in SEG | RECT:
                fail(f"{op['id']} 不是可由此工具刪除的類型")
            ov['edits'][ids[0]] = None
            del index[op['id']]
        elif kind in ('add', 'update'):
            e = clean(op.get('edit'))
            ids = index.get(e['id'])
            if kind == 'add':
                if ids:
                    fail(f"{e['id']} 已存在")
                ov['edits'].append(e)
                index[e['id']] = [len(ov['edits']) - 1]
            else:
                if not ids:
                    fail(f"找不到要修改的 {e['id']}")
                if len(ids) > 1:
                    # 既有資料有重複 id：內容與其中一筆相同就視為沒有變更，否則無法判斷
                    same = any(all(ov['edits'][i].get(k) == v for k, v in e.items()) for i in ids)
                    if same:
                        print(f"略過 {e['id']}：id 重複，且內容與既有其中一筆相同（無實質變更）")
                        continue
                    fail(f"id {e['id']} 在 overrides.json 中重複，無法判斷要改哪一筆")
                old = ov['edits'][ids[0]]
                if old['kind'] != e['kind'] or old['floor'] != e['floor']:
                    fail(f"{e['id']} 不可變更類型或樓層")
                # 保留 note／source／w／top／closed 等未在編輯頁改動的欄位
                merged = dict(old)
                merged.update({k: v for k, v in e.items() if k in ('a', 'b', 'rect')})
                ov['edits'][ids[0]] = merged
        else:
            fail(f'未知操作 {kind}')
        stats[kind] += 1
    ov['edits'] = [e for e in ov['edits'] if e is not None]
    print(f"已驗證：新增 {stats['add']}、修改 {stats['update']}、刪除 {stats['delete']}")
    if '--dry-run' not in sys.argv:
        PATH.write_text(json.dumps(ov, indent=1, ensure_ascii=False), encoding='utf8')
        print('已寫回', PATH)
        print('接著執行：python scripts/build-building-catalog.py，並跑 node tests/zhili-interior.mjs')


if __name__ == '__main__':
    main()
