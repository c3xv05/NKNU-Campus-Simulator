// 事件預覽頁的純資料處理（瀏覽器與測試共用）。資料只讀，不寫回任何地方。
export const STATS=[['energy','精力'],['mood','心情'],['academic','學業'],['money','金錢'],['social','社交']];
export const CAMPUS_LABEL={heping:'和平',yanchao:'燕巢'};
export function joinEvents(draft,review){
  const out=[];
  for(const [campus,list] of Object.entries(draft.campuses||{}))for(const e of list){
    const r=review.events?.[e.id]||{};
    out.push({...e,campusKey:campus,place:r.place||'',trigger:r.trigger||'',grade:r.grade||'?',verify:!!r.verify,note:r.note||''});
  }
  return out;
}
export function filterEvents(events,{campus='all',grades=['A','B','C'],category='',verifyOnly=false,query=''}={}){
  const q=query.trim().toLowerCase();
  return events.filter(e=>(campus==='all'||e.campusKey===campus)&&grades.includes(e.grade)&&(!category||e.category===category)&&(!verifyOnly||e.verify)
    &&(!q||[e.id,e.title,e.description,e.place,e.trigger,e.note,e.category,...e.choices.map(c=>c.text)].join(' ').toLowerCase().includes(q)));
}
export function effectList(effects={}){return STATS.filter(([k])=>k in effects).map(([k,label])=>({key:k,label,value:effects[k]}));}
export function formatDelta(v){return v>0?'+'+v:String(v);}
