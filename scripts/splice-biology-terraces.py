"""Re-derive only the Bio terraces and splice them into data/campus.json (2026-12-06).

Runs build-building-access.py and build-campus-corridors.py on the current campus.json, then keeps from their output
only bioConnection.stairs and the 'biology-s01-apron' transition and restores everything else. The full rebuild chain
is not a fixed point of the committed data (other transitions/courtyard triangles drift), so only the terrace zone is
spliced back. Run after changing the terrace constants in scripts/biology_drawing.py.
"""
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
path = root / 'data/campus.json'
original = path.read_text()
try:
    for script in ['build-building-access.py', 'build-campus-corridors.py']:
        subprocess.run([sys.executable, str(root / 'scripts' / script)], cwd=root, check=True)
    rebuilt = json.loads(path.read_text())
finally:
    path.write_text(original)
c = json.loads(original)
c['bioConnection']['stairs'] = rebuilt['bioConnection']['stairs']
apron = next(t for t in rebuilt['campusTransitions'] if t['id'] == 'biology-s01-apron')
c['campusTransitions'] = [apron if t['id'] == 'biology-s01-apron' else t for t in c['campusTransitions']]
path.write_text(json.dumps(c, ensure_ascii=False, separators=(',', ':')) + '\n')
print('Spliced Bio terraces and S01 apron:', round(sum(1 for _ in c['bioConnection']['stairs']['pieces'])), 'pieces')
