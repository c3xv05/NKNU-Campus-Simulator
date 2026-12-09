"""Create stable review sections from road geometry. No guessing about sidewalks."""
import json,math
from pathlib import Path
root=Path(__file__).resolve().parents[1];c=json.loads((root/'data/campus.json').read_text());tags=json.loads((root/'data/road-tags.json').read_text())
roads={r['osm']:r for r in c['roads'] if r['width']>2.5}
def slice_z(line,lo,hi):
 out=[]
 for i in range(1,len(line)):
  a,b=line[i-1:i+1];dz=b[1]-a[1];ts=[0,1]
  if dz:
   ts += [(z-a[1])/dz for z in [lo,hi] if 0<(z-a[1])/dz<1]
  ts=sorted(ts)
  for j in range(1,len(ts)):
   t,u=ts[j-1:j+1];mid=a[1]+dz*(t+u)/2
   if lo<=mid<=hi:
    p=[round(a[0]+(b[0]-a[0])*t,3),round(a[1]+dz*t,3)];q=[round(a[0]+(b[0]-a[0])*u,3),round(a[1]+dz*u,3)]
    if not out or out[-1]!=p:out.append(p)
    out.append(q)
 return out
bio=roads[218881795];records=[dict(road=bio['osm'],name='向陽路｜生科A／B館與風雨球場之間',line=slice_z(bio['line'],-300,-193),leftLabel='球場側',rightLabel='生科館側',previous='待確認')]
manual={399030880:'師大路一段｜大門內至中央坡地南段',399030881:'師大路二段｜中央坡地',293423728:'師大路三段｜圖資大樓周邊',218881800:'師大路四段｜致理、高斯教學區',293423729:'詠霽路｜歸燕食巢至致理南側',382869349:'詠霽路｜霽遠樓、文萃樓周邊',218881798:'清心路｜校門東側至圖資周邊',218881793:'清心路｜北側外圍',293423731:'清心路｜圖資北側連接段',218881799:'環手星月大道｜操場與燕窩周邊',293423735:'環手星月大道｜科技與致理北側',399830914:'環手星月大道｜教學區南側',218881805:'大門東側車道',293423732:'大門西側車道',293423733:'花圃北端圓弧聯絡段'}
priority=[399030880,399030881,293423728,218881800,293423729,382869349,218881798,218881793,293423731,218881799,293423735,399830914,218881794,218881805,293423732,293423733]
for id in priority+[id for id in roads if id not in priority and id!=218881795]:
 r=roads[id];name=manual.get(id,tags.get(str(id),{}).get('name','未命名聯絡道路'))
 records.append(dict(road=id,name=name,line=r['line'],previous='先前描述此路線有人行道，左右側與分段待重核' if id in c['sidewalkRoadIds'] else '待確認'))
for lo,hi,title in [(-10000,-300,'向陽路｜生科北側'),(-193,10000,'向陽路｜生科南側')]:records.append(dict(road=bio['osm'],name=title,line=slice_z(bio['line'],lo,hi),previous='待確認'))
for i,r in enumerate(records):r.update(id=f'S{i+1:02}',status='unknown')
records[0].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[1].update(status='confirmed',category='left',leftLabel='東側',rightLabel='西側',note='只有東側有人行道（外移 3.6 m，與馬路之間隔花圃：草、樹、路燈）；西側人行道止於映月湖，未到大門（data/sidewalk-gaps.js）',previous='使用者於 2026-12-08 確認：西側人行道在映月湖以南沒有，未延伸到大門；東側維持 2026-12-03 外移與花圃')
records[2].update(status='confirmed',category='both',note='兩側人行道皆向外移一個人行道寬度（3.6 m），與馬路之間隔花圃（草、樹、路燈）；西側人行道止於映月湖南端的湖邊步道口（2026-12-08，data/sidewalk-gaps.js）',previous='使用者於 2026-12-03 確認：兩側人行道向馬路反方向外移一個人行道寬度，中間隔花圃（草、樹、路燈）')
records[3].update(status='confirmed',category='both',note='兩側人行道皆向外移一個人行道寬度（3.6 m），與馬路之間隔花圃（草、樹、路燈）',previous='使用者於 2026-12-03 確認：兩側人行道向馬路反方向外移一個人行道寬度，中間隔花圃（草、樹、路燈）')
records[4].update(status='confirmed',category='both',note='兩側人行道皆貼齊道路邊緣',previous='使用者於 2026-11-11 確認：兩側都有人行道，且貼齊道路邊緣')
records[5].update(status='confirmed',category='left',leftLabel='東側',rightLabel='西側',note='只有東側有人行道',previous='使用者於 2026-11-11 確認：只有東側有人行道')
records[6].update(status='confirmed',category='left',leftLabel='南側',rightLabel='北側',note='只有南側有人行道',previous='使用者於 2026-11-11 確認：只有南側有人行道')
records[7].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[8].update(status='confirmed',category='both',previous='使用者於 2026-11-11 確認：兩側皆有人行道')
records[9].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[10].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[11].update(status='confirmed',category='left',leftLabel='南側',rightLabel='北側',note='僅南側有人行道，向外移一個人行道寬度（3.6 m），與馬路之間隔花圃（草、樹、路燈）',previous='使用者於 2026-12-03 確認：僅南側人行道向馬路反方向外移一個人行道寬度，中間隔花圃（草、樹、路燈）')
records[12].update(status='confirmed',category='both',note='兩側人行道皆向外移一個人行道寬度（3.6 m），與馬路之間隔花圃（草、樹、路燈）；接到 S05 的部分以圓弧過渡，非銳角',previous='使用者於 2026-12-03 確認：兩側人行道向馬路反方向外移一個人行道寬度，中間隔花圃（草、樹、路燈）')
records[13].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[14].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[15].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[16].update(status='confirmed',category='none',note='外側有可配合活動換版的長條迎賓看板，平時為 Welcome、學校全名與校徽',previous='使用者於 2026-11-11 確認：兩側都沒有人行道，外側有迎賓看板')
records[17].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[18].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[19].update(status='confirmed',category='left',leftLabel='南側（環狀路外緣）',rightLabel='北側（環狀路內緣）',note='只有南側有人行道；沿環狀路南側外緣順接',previous='使用者於 2026-11-11 確認：只有南側有人行道')
records[20].update(name='詠絮樓前聯絡道路',status='confirmed',category='left',leftLabel='北側',rightLabel='南側',note='只有北側有人行道；通往詠絮樓前，樓前半圓形臨停路面圓弧朝東',previous='使用者於 2026-11-11 確認：僅北側有人行道，通往詠絮樓前半圓形臨停路面')
records[21].update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：兩側都沒有人行道')
records[22].update(name='南北向車棚連接過道',status='confirmed',category='none',note='過道連接南北向長條型車棚',previous='使用者於 2026-11-11 確認：無人行道，連接南北向車棚')
records[23].update(name='圍牆側門',purposeConfirmed=True,status='confirmed',category='none',note='S23 後為圍牆邊側門，無人行道',previous='使用者於 2026-11-11 確認：圍牆側門這一小段沒有人行道')
for r in records[24:]:r.update(status='confirmed',category='none',previous='使用者於 2026-11-11 確認：S25～S35 全部沒有人行道')
(root/'data/sidewalk-sections.js').write_text('// Generated by scripts/build-sidewalk-sections.py; includes user-confirmed answers.\nexport const sidewalkSections='+json.dumps(records,ensure_ascii=False,separators=(',',':'))+';\n')
print('Generated',len(records),'sidewalk questions; first:',records[0]['name'])
