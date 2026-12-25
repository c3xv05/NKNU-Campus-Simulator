from pathlib import Path
import os,shutil,json,math,urllib.request
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with urllib.request.urlopen('http://127.0.0.1:8000/buildings/catalog.json',timeout=3) as r:assert r.status==200
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']);c=b.new_context(viewport={'width':1100,'height':850})
 if os.environ.get('THREE_MODULE_PATH'):c.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',lambda r:r.fulfill(path=os.environ['THREE_MODULE_PATH'],content_type='text/javascript'))
 c.route('**/developer-credentials.js',lambda r:r.fulfill(path=str(__import__('pathlib').Path(__file__).with_name('developer-credentials-fixture.js')),content_type='text/javascript'))
 c.route('https://api.github.com/repos/c3xv05/NKNU-Campus-Simulator/issues?*',lambda r:r.fulfill(json=[]))
 hook='''window.__connected={frontView:id=>{window.__freeze=true;const e=buildingRendering.entries.find(e=>e.id===id),f=e.front;player.position.set(f.x+f.nx*8,walkHeight(f.x,f.z),f.z+f.nz*8);cam.position.set(f.x+f.nx*25,walkHeight(f.x,f.z)+8,f.z+f.nz*25);cam.lookAt(f.x,walkHeight(f.x,f.z)+4,f.z);},state:()=>({x:player.position.x,y:player.position.y,z:player.position.z}),pose:(x,z,y)=>player.position.set(x,y??walkHeight(x,z),z),move:(x,z)=>movePlayer(x,z,.3),walk:(x,z)=>{const n=Math.ceil(Math.hypot(x,z)/.05);let ok=true;for(let i=0;i<n;i++)ok=movePlayer(x/n,z/n,.3)!==false&&ok;return ok;},stairs:async()=>{const {accessStairs}=await import('./stair-layout.js');return accessStairs(campus,terrain,roadNetwork).filter(s=>s.type==='stair').map(s=>({id:s.id,line:s.line,top:s.top,bottom:s.bottom,steps:s.steps}));},sewage:()=>campus.bioConnection.sewageRoom.ring,inspect:()=>({foundation:!!scene.getObjectByName('huanyu-solid-t-plaza-foundation'),bioFloors:['biology-corridor-1f','biology-corridor-2f'].every(n=>scene.getObjectByName(n)),gateL:roadNetwork.surfaceHeight(-275.3,525.5),gateR:roadNetwork.surfaceHeight(-261.1,525.5),library:campus.places.find(a=>a.name==='圖資大樓').floors,fronts:buildingRendering.entries.filter(e=>e.front).map(e=>({id:e.id,facing:e.front.facing,signs:e.detail.children.filter(c=>c.name==='facade-sign-'+e.id).length})),roadPaintInsideArc:roadRendering.group.children.filter(m=>['road-white','road-yellow'].includes(m.name)).flatMap(m=>{const p=m.geometry.attributes.position,a=[];for(let i=0;i<p.count;i++)if(p.getX(i)>-280&&p.getX(i)<-255&&p.getZ(i)>484&&p.getZ(i)<515)a.push([p.getX(i),p.getZ(i)]);return a;})}),view:(x,z,y)=>{window.__freeze=true;player.position.set(x,walkHeight(x,z),z);cam.position.set(x,walkHeight(x,z)+y,z+y*.45);cam.lookAt(x,walkHeight(x,z),z);}};let previous=performance.now();'''
 html=(root/'index.html').read_text().replace('let previous=performance.now();',hook).replace('cam.position.lerp(target,','if(!window.__freeze)cam.position.lerp(target,').replace('cam.lookAt(player.position.x,player.position.y+1.1,player.position.z);','if(!window.__freeze)cam.lookAt(player.position.x,player.position.y+1.1,player.position.z);')
 c.route('http://127.0.0.1:8000/',lambda r:r.fulfill(body=html,content_type='text/html'))
 c.add_init_script("localStorage.setItem('nknu-quality-mode','low')");page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto('http://127.0.0.1:8000/');page.wait_for_function('window.__connected',timeout=180000);page.get_by_role('button',name='開始探索',exact=True).click(timeout=90000)
 info=page.evaluate('window.__connected.inspect()');assert info['foundation'] and info['bioFloors'],info;assert info['library']==2;assert abs(info['gateL']-info['gateR'])<1e-9;assert not info['roadPaintInsideArc'],info['roadPaintInsideArc'][:3]
 for f in info['fronts']:assert f['facing']>=.55;assert f['signs']<=1
 # Every Bio A/B flight (S01 terraces and the two side stairs) is walked down and back up in small steps with the real collision.
 stairs=page.evaluate('window.__connected.stairs()');assert len(stairs)>=10 and sum(s['id'].startswith('biology-side-') for s in stairs)==2,stairs
 for stair in stairs:
  a,bb=stair['line'];dx=bb[0]-a[0];dz=bb[1]-a[1]
  page.evaluate('(p)=>window.__connected.pose(...p)',[*a,stair['top']+.08])
  for d,end,level in [((dx,dz),bb,stair['bottom']),((-dx,-dz),a,stair['top'])]:
   assert page.evaluate('(d)=>window.__connected.walk(...d)',list(d)),stair;s=page.evaluate('window.__connected.state()');assert abs(s['x']-end[0])<.05 and abs(s['z']-end[1])<.05 and abs(s['y']-level-.08)<.1,(stair,s)
 # The sewage room under the T deck is a closed solid: walking at the middle of any wall from the 1F level must stop outside it.
 ring=page.evaluate('window.__connected.sewage()');cx=sum(p[0] for p in ring)/len(ring);cz=sum(p[1] for p in ring)/len(ring);floor=next(s['bottom'] for s in stairs if s['id']=='biology-side-left-stair');walls=0
 for p0,p1 in zip(ring,ring[1:]+ring[:1]):
  mx=(p0[0]+p1[0])/2;mz=(p0[1]+p1[1])/2;l=math.hypot(mx-cx,mz-cz);ux=(mx-cx)/l;uz=(mz-cz)/l
  page.evaluate('(p)=>window.__connected.pose(...p)',[mx+ux*.8,mz+uz*.8,floor+.08]);page.evaluate('(d)=>window.__connected.walk(...d)',[-ux*2.5,-uz*2.5]);s=page.evaluate('window.__connected.state()')
  if s['y']>floor+3:continue  # the S05 side is under the T deck: there the walk is on the deck above the room
  walls+=1;assert (s['x']-mx)*ux+(s['z']-mz)*uz>=.25,('walked into the sewage room',s)
 assert walls==3,walls
 # Developer modal freezes game input and attaches coordinates to a report.
 page.locator('#developerEntry').evaluate('e=>e.click()');page.locator('#devPass').fill('test-owner-pass');page.get_by_role('button',name='進入開發者介面',exact=True).click();page.locator('#devOrb').wait_for();page.locator('#devOrb').click();page.locator('#devOrbRecords').click();page.locator('#devReport').click();page.locator('#devRecordTitle').fill('場景位置回報');page.locator('#devRecordBody').fill('階梯與平台通行檢查');before=page.evaluate('window.__connected.state()');page.keyboard.down('w');page.wait_for_timeout(250);page.keyboard.up('w');assert page.evaluate('window.__connected.state()')==before;assert page.evaluate("JSON.parse(localStorage.getItem('nknu-developer-drafts-v1'))[0].context.position.x") is not None;page.get_by_role('button',name='關閉開發者工具',exact=True).click()
 page.evaluate('window.__connected.view(-65,-251,46)');page.screenshot(path='/tmp/nknu-solid-biology-stairs.png')
 page.evaluate('window.__connected.view(-109,-225,55)');page.screenshot(path='/tmp/nknu-solid-zhili-gauss.png')
 page.evaluate('window.__connected.view(-267,508,65)');page.screenshot(path='/tmp/nknu-unmarked-entrance.png')
 for building_id in ['swallow-restaurant','gauss','zhili']:
  page.evaluate('(id)=>window.__connected.frontView(id)',building_id);page.wait_for_timeout(500);page.screenshot(path='/tmp/nknu-frontage-'+building_id+'.png')
 assert not errors,errors;print(json.dumps({'result':'PASS','checks':['solid connection foundations','single primary-road facade','two-storey library','full stair descent/ascent in actual collision','sewage room is closed','equal gate lanes','no markings inside irregular entrance','developer modal pauses movement and records real position','no JS errors'],'details':info},ensure_ascii=False));b.close()
