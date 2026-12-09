"""透空（看穿地面）偵測：把天空換成洋紅色，從斜上方往下拍，數洋紅像素。

往下看的鏡頭，每條視線都低於地平線，本來都應該落在地面、鋪面或建築上；
畫面上只要出現天空色，就是縫隙、浮空鋪面邊緣或地形斷層造成的透空。
只比較「有沒有天空色」，不比較像素基準圖，所以雲端 SwiftShader 與 Mac GPU 的結果可以通用。

執行（專案根目錄，另開 python -m http.server 8000）：
    python tests/see-through-browser.py                 # 檢查所有地標
    python tests/see-through-browser.py 圖資 生物       # 只檢查名稱含這些字的地標
    python tests/see-through-browser.py @-150,-60:30    # 指定座標 x,z（可加 :拍攝高度，預設 70 m）
    THREE_MODULE_PATH=/path/three.module.js ...         # CDN 連不上時用本機 three 0.160.1
    SEE_THROUGH_FULL=1 ...                              # 每個地標再多拍四個方向（較慢）

失敗時在 /tmp/nknu-see-through/ 寫出標記圖（洋紅處就是透空），並列出像素數。
允許值放在 tests/see-through-allow.json（既有、尚未修的透空；修好後請刪掉該項）。
SEE_THROUGH_WRITE_ALLOW=1 會把這次的數字寫成新的允許表（只在確認透空是既有問題時用）。
"""
import base64
import json
import os
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path('/tmp/nknu-see-through')
ALLOW_FILE = Path(__file__).with_name('see-through-allow.json')
SIZE = 384
DEFAULT_LIMIT = 0  # 沒列在允許表的視角，一個天空像素都不允許

HOOK = '''window.__seeThrough={places,player,walkHeight,dayNight,
 shoot(px,pz,dx,dy,dz,size){
  const y=walkHeight(px,pz),cam2=new THREE.PerspectiveCamera(50,1,.1,900);
  cam2.position.set(px+dx,y+dy,pz+dz);cam2.lookAt(px,y,pz);cam2.updateMatrixWorld();
  const rt=new THREE.WebGLRenderTarget(size,size),bg=scene.background,fog=scene.fog,px8=new Uint8Array(size*size*4);
  scene.background=new THREE.Color(1,0,1);scene.fog=null;
  renderer.setRenderTarget(rt);renderer.render(scene,cam2);renderer.readRenderTargetPixels(rt,0,0,size,size,px8);
  renderer.setRenderTarget(null);scene.background=bg;scene.fog=fog;rt.dispose();
  let holes=0;const img=new ImageData(size,size);
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
   const i=((size-1-row)*size+col)*4,o=(row*size+col)*4,r=px8[i],g=px8[i+1],b=px8[i+2],hole=r>235&&g<25&&b>235;
   if(hole)holes++;img.data[o]=r;img.data[o+1]=g;img.data[o+2]=b;img.data[o+3]=255;}
  let png=null;if(holes){const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').putImageData(img,0,0);png=c.toDataURL('image/png');}
  return {holes,png};
 }};let previous=performance.now();'''


def views(full):
    yield 'top', (0.01, 70, 0.01)
    if full:
        for name, (dx, dz) in {'n': (0, -36), 'e': (36, 0), 's': (0, 36), 'w': (-36, 0)}.items():
            yield name, (dx, 40, dz)


def main(filters):
    allow = json.loads(ALLOW_FILE.read_text()) if ALLOW_FILE.exists() else {}
    full = bool(os.environ.get('SEE_THROUGH_FULL'))
    OUT.mkdir(parents=True, exist_ok=True)
    chromium = os.environ.get('CHROMIUM_PATH') or shutil.which('chromium') or '/opt/pw-browsers/chromium'
    failures, report, counts = [], [], {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chromium, headless=True,
                                    args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        context = browser.new_context(viewport={'width': 800, 'height': 600}, device_scale_factor=1)
        if os.environ.get('THREE_MODULE_PATH'):
            context.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',
                          lambda route: route.fulfill(path=os.environ['THREE_MODULE_PATH'], content_type='text/javascript'))
        # 測試掛鉤只存在於測試回應，不進正式原始碼。
        html = (ROOT / 'index.html').read_text()
        assert html.count('let previous=performance.now();') == 1, 'index.html 掛鉤位置改了，請更新本測試'
        html = html.replace('let previous=performance.now();', HOOK)
        context.route('http://127.0.0.1:8000/', lambda route: route.fulfill(body=html, content_type='text/html'))
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('http://127.0.0.1:8000/')
        page.wait_for_function('!!window.__seeThrough', timeout=180000)
        page.get_by_role('button', name='開始探索').click(timeout=120000)
        places = page.evaluate('''window.__seeThrough.places.map(p=>{
            const r=p.ring||[],c=r.length?r.reduce((a,q)=>[a[0]+q[0]/r.length,a[1]+q[1]/r.length],[0,0]):[p.x,p.z];
            return {name:p.name,x:c[0],z:c[1]};}).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z))''')
        points = [f for f in filters if f.startswith('@')]
        names = [f for f in filters if not f.startswith('@')]
        if filters:
            places = [pl for pl in places if any(f in pl['name'] for f in names)]
        for pt in points:
            xz, _, h = pt[1:].partition(':')
            x, z = map(float, xz.split(','))
            places.append({'name': f'@{x:g},{z:g}', 'x': x, 'z': z, 'height': float(h) if h else None})
        # 固定白天正午，診斷圖才看得清楚（天空色判定與時段無關）。
        page.evaluate("window.__seeThrough.dayNight.setMode('fixed',12)")
        assert places, '找不到地標'
        for pl in places:
            # 先把玩家移過去，讓建築細節依距離載入，再拍。
            page.evaluate('([x,z])=>{const s=window.__seeThrough;s.player.position.set(x,s.walkHeight(x,z),z);}', [pl['x'], pl['z']])
            page.wait_for_timeout(1500)
            for view, (dx, dy, dz) in views(full):
                if view == 'top' and pl.get('height'):
                    dy = pl['height']
                key = f"{pl['name']}/{view}"
                r = page.evaluate('a=>window.__seeThrough.shoot(...a)', [pl['x'], pl['z'], dx, dy, dz, SIZE])
                limit = allow.get(key, DEFAULT_LIMIT)
                if r['holes']:
                    counts[key] = r['holes']
                report.append(f"{'FAIL' if r['holes'] > limit else 'ok  '} {key:<24} 天空像素 {r['holes']}（允許 {limit}）")
                if r['png']:
                    path = OUT / f"{pl['name']}-{view}.png"
                    path.write_bytes(base64.b64decode(r['png'].split(',', 1)[1]))
                if r['holes'] > limit:
                    failures.append(f"{key}: {r['holes']} px，見 {OUT / (pl['name'] + '-' + view + '.png')}")
        browser.close()
    print('\n'.join(report))
    if os.environ.get('SEE_THROUGH_WRITE_ALLOW'):
        ALLOW_FILE.write_text(json.dumps(dict(sorted(counts.items())), ensure_ascii=False, indent=1) + '\n')
        print(f'已寫入 {ALLOW_FILE}')
        return
    assert not errors, errors
    assert not failures, '發現透空：\n' + '\n'.join(failures)
    print(f'see-through ok（{len(report)} 個視角）')


if __name__ == '__main__':
    main(sys.argv[1:])
