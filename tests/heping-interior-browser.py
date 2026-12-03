# Heping UI port: floor search travel into plan interiors, automatic first person indoors, stairs on foot,
# aerial height (Q/E) with floor cut, share-link round trip, time/sound menu and developer floor dock.
from pathlib import Path
import shutil,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1];base='http://127.0.0.1:8127/';shots=Path(sys.argv[1]) if len(sys.argv)>1 else Path('/tmp')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 c=b.new_context(viewport={'width':1280,'height':800})
 c.route('https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js',lambda r:r.fulfill(path='/tmp/three.module.js',content_type='text/javascript'))
 c.route('https://api.github.com/**',lambda r:r.fulfill(json=[]))
 js=(root/'heping.js').read_text().replace('drawMaps();requestAnimationFrame(animate);',"window.__heping={data,world,interiors,player,travel,travelFloor,setAerial,get state(){return {riding,aerial,aerialHeight,first:view.first,indoor:view.indoor,yaw,place:placeNow()};},set yaw(v){yaw=v;}};drawMaps();requestAnimationFrame(animate);")
 c.route(base+'heping.js',lambda r:r.fulfill(body=js,content_type='text/javascript'))
 page=c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.goto(base+'heping.html?time=10');page.get_by_role('button',name='開始探索',exact=True).click(timeout=90000);page.wait_for_function('window.__heping')
 page.screenshot(path=str(shots/'heping-outside.png'))
 # Floor search → education 3F; first person switches on automatically.
 page.locator('#floorSearchOpen').click();page.locator('#floorDialog').get_by_role('button',name='3F').nth(1).click()
 page.wait_for_timeout(300);st=page.evaluate('__heping.state');assert st['place']=={'building':'教育大樓','floor':'3F'},st;assert st['first'] and st['indoor'],st
 page.screenshot(path=str(shots/'heping-education-3f.png'))
 # Walk: the player stays on a supported surface and keeps the floor (no falling through).
 page.keyboard.down('KeyW');page.wait_for_timeout(900);page.keyboard.up('KeyW')
 y=page.evaluate('__heping.player.position.y');assert abs(y-7.22)<.05 or y>5,y
 # Admin: 9F and roof exist; library 2F bridge floor.
 for bid,fl in [('179221556','9F'),('179221556','屋頂'),('179221553','2F'),('179221553','5F')]:
  page.evaluate(f"__heping.travelFloor('{bid}','{fl}')");st=page.evaluate('__heping.state');assert st['place'] and st['place']['floor']==fl,(bid,fl,st)
 page.screenshot(path=str(shots/'heping-library-5f.png'))
 # Aerial over the library with a floor cut at 3F; Q/E change height.
 page.evaluate("__heping.travelFloor('179221553','3F')");page.locator('#aerial').click();assert page.evaluate('__heping.state.aerial')
 assert page.locator('#floorCutBuilding').input_value()=='179221553';assert page.locator('#floorCut').input_value()!=''
 page.locator('#aerialHeight').fill('60');page.locator('#aerialHeight').dispatch_event('input');h0=page.evaluate('__heping.state.aerialHeight')
 page.keyboard.down('KeyE');page.wait_for_timeout(500);page.keyboard.up('KeyE');assert page.evaluate('__heping.state.aerialHeight')>h0
 page.locator('#aerialHeight').fill('45');page.locator('#aerialHeight').dispatch_event('input');page.wait_for_timeout(200);page.screenshot(path=str(shots/'heping-library-cut.png'))
 page.locator('#floorCutBuilding').select_option('179221556');page.locator('#floorCut').select_option(label='5F 以上隱藏');page.evaluate("()=>{const p=__heping.interiors.byId('179221556').frame.toWorld(0,0);}")
 page.locator('#aerial').click();assert not page.evaluate('__heping.state.aerial')
 # Share link round trip lands on the same floor.
 page.evaluate("__heping.travelFloor('179221556','5F')");pos=page.evaluate('({...__heping.player.position})')
 page.evaluate("__heping.travel('gate')");page.evaluate(f"location.hash='c=heping&at={pos['x']:.2f},{pos['y']:.2f},{pos['z']:.2f},0.5'");page.wait_for_timeout(300)
 st=page.evaluate('__heping.state');assert st['place']=={'building':'行政大樓','floor':'5F'},st
 page.evaluate("location.hash='c=yanchao&at=1,2,3,0'");page.wait_for_timeout(200);assert '燕巢' in page.locator('#toast').inner_text()
 # Time menu and developer floor dock / coordinates with floor.
 page.locator('#envMenu summary').click();page.locator('#envMenu [data-hour="21"]').click();page.wait_for_timeout(300);page.screenshot(path=str(shots/'heping-night.png'))
 page.evaluate("async()=>{const auth=await import('./developer-auth.js');auth.loginDeveloper('0315');}");page.locator('#devOrb').click()
 assert page.locator('#devFloorDock').is_visible();assert '行政大樓 5F' in page.locator('#coordinateValue').inner_text()
 page.locator('#devFloorDock summary').click();page.locator('#devFloorDock').get_by_role('button',name='B1').first.click();assert page.evaluate('__heping.state.place.floor')=='B1'
 assert not errors,errors
 print('PASS: Heping floor search, auto first person, interiors, aerial height/floor cut, share links, time menu, developer floor dock',flush=True)
 b.close()
