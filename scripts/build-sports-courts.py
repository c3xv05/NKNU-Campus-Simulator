"""Fit complete courts inside existing facilities, with a shared tennis datum."""
import json,math
from pathlib import Path
root=Path(__file__).resolve().parents[1];c=json.loads((root/'data/campus.json').read_text());a=json.loads((root/'facilities/sports-courts/layout.json').read_text());u=a['axis'];v=[-u[1],u[0]]
def point(along,across):return [round(u[i]*along+v[i]*across,7)for i in range(2)]
def rectangle(center,length,width):
 x,z=center;return [[round(x+u[0]*d+v[0]*w,7),round(z+u[1]*d+v[1]*w,7)]for d,w in [(-length/2,-width/2),(length/2,-width/2),(length/2,width/2),(-length/2,width/2)]]
# Source bounds are in the Xiangyang-aligned frame; retain original footprints for history.
KINDS=['basketball','tennis','volleyball']
for kind in KINDS:
 config=a[kind];ids=config.get('osms',[config.get('osm')]);zones=[r for r in c['courts']if r['osm']in ids];lo,hi,left,right=config['bounds'];mid=config.get('split',(left+right)/2)
 for zone in zones:
  zone.setdefault('sourceRing',zone['ring']);l,r=(left,right)if kind!='tennis'else((left,mid)if zone['osm']==ids[0]else(mid,right));zone['ring']=[point(x,z)for x,z in[(lo,l),(hi,l),(hi,r),(lo,r)]]
  zone['platformAnchor']=config.get('platformAnchor',a['tennisAnchor']);zone['roofMargin']=a['perimeter']['roofMargin'];zone['platformOffset']=config.get('platformOffset',0)   # 2026-12-27: raised with 清心路 (facilities/qingxin-road)
for kind in KINDS:
 config=a[kind];ids=config.get('osms',[config.get('osm')]);zones=[r for r in c['courts']if r['osm']in ids];lo,hi,left,right=config['bounds'];midU=(lo+hi)/2;midV=config.get('centerAcross',(left+right)/2)
 # rows run along the axis, columns across it; one row unless the layout gives a grid
 rows,columns=config.get('grid',[1,config['count']]);stepU,stepV=config.get('spacing',[0,config['width']+config.get('gap',0)])
 for z in zones:z['playingCourts']=[];z['layoutReference']='facilities/sports-courts/layout.json'
 for j in range(config['count']):
  row,column=divmod(j,columns);offset=midV+(column-(columns-1)/2)*stepV;center=point(midU+(row-(rows-1)/2)*stepU,offset);zone=min(zones,key=lambda r:abs(sum(sum(p[i]*v[i]for i in range(2))for p in r['ring'])/len(r['ring'])-offset))
  zone['playingCourts'].append({'id':kind+'-'+str(j+1),'sport':kind,'center':center,'axis':u,'length':config['length'],'width':config['width'],'ring':rectangle(center,config['length'],config['width'])})
 for z in zones:
  if kind=='tennis':z['platformAnchor']=a['tennisAnchor'];z['levelGroup']='tennis-four-courts'
c['sportsHalls']=[{**h,'axis':u}for h in a['halls']]
c['sportsPerimeter']=a['perimeter'];c['sportsPerimeter']['axis']=u;c['sportsZones']=[{'id':kind,'ring':[point(x,z)for x,z in[(config['bounds'][0],config['bounds'][2]),(config['bounds'][1],config['bounds'][2]),(config['bounds'][1],config['bounds'][3]),(config['bounds'][0],config['bounds'][3])]],'bounds':config['bounds'],'courtIds':config.get('osms',[config.get('osm')])}for kind in KINDS for config in[a[kind]]]
# The garage entrance is built by build-garage-access.py from the south edge, which has not moved.
entrance=c.get('courtParking',{}).get('entrance');south=c.get('courtParking',{}).get('bounds',[0,None])[1]
c['courtParking']=json.loads((root/'facilities/basketball-parking/layout.json').read_text())
c['courtParking']['ring']=c['sportsZones'][0]['ring'];c['courtParking']['bounds']=a['basketball']['bounds'];c['courtParking']['axis']=u
if entrance and south==a['basketball']['bounds'][1]:c['courtParking']['entrance']=entrance
# A source alias never enters the public names or map labels.
c['levelLink']['communicationAlias']=json.loads((root/'facilities/building-access/layout.json').read_text())['communicationAlias']
g=a['terracedGarden'];g={**g,'axis':u,'id':'sports-terraced-flowerbed','ring':[point(x,z)for x,z in [(g['along'][0],g['across'][0]),(g['along'][1],g['across'][0]),(g['along'][1],g['across'][1]),(g['along'][0],g['across'][1])]],'upperCourt':444902477,'lowerCourt':444902481};c['sportsGardens']=[g]
(root/'data/campus.json').write_text(json.dumps(c,ensure_ascii=False,separators=(',',':'))+'\n');print('Built three basketball, four tennis and four volleyball courts, their halls and four garden tiers')
