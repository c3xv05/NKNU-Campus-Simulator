"""Put floor-plan originals back at the source/ paths the reading scripts expect (local only, git-ignored).

    python3 scripts/restore-floor-plans.py <folder>

<folder> holds the files downloaded from the user's private Drive folder, under any name; .zip and .rar archives
are unpacked (.rar needs unar). Sheets are recognised by SHA-256 (floor-plan-manifest.json), so names do not matter.
"""
import hashlib, json, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / 'scripts/floor-plan-manifest.json').read_text(encoding='utf8'))
found = set()
with tempfile.TemporaryDirectory() as tmp:
    folders = [Path(sys.argv[1])]
    for i, f in enumerate(p for p in sorted(folders[0].rglob('*')) if p.is_file()):
        with f.open('rb') as h: kind = h.read(4)
        if kind in (b'Rar!', b'PK\x03\x04'):
            out = Path(tmp) / str(i); out.mkdir(); folders.append(out)
            if kind != b'Rar!': zipfile.ZipFile(f).extractall(out); continue
            subprocess.run(['unar', '-q', '-o', str(out), str(f.resolve())], check=True)
    for f in (p for d in folders for p in d.rglob('*') if p.is_file() and not p.is_symlink()):
        key = hashlib.sha256(f.read_bytes()).hexdigest()
        for target in manifest.get(key, []):
            path = ROOT / target; path.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(f, path); found.add(target)
missing = [t for v in manifest.values() for t in v if t not in found]
print(f'restored {len(found)}'); print(*(f'not in folder: {t}' for t in missing), sep='\n')
