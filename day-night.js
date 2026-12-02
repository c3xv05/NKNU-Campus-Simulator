// Day and night: sun path, sky/fog colour, ambient light, moonlight, stars and night glow
// (window glass, street lamps). Nothing here adds real light sources: night lighting is emissive
// materials only, which keeps older laptops (Intel MacBook Air) and phones at full frame rate.
// At full daylight every value equals the original fixed lighting, so daytime looks unchanged.
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const SKY={day:0x9bd4ed,dusk:0xe0a88e,night:0x152131};

// Approximate path for 22.8°N: rises in the east (+x), crosses south (+z) of the zenith, sets in the west.
export function sunDirection(hour){
 const a=Math.PI*(hour-6)/12,elev=Math.sin(a);
 return{x:Math.cos(a),y:elev*.93,z:.12+.34*Math.max(0,elev),elev};
}
export function daylightAt(hour){return smooth(-.1,.22,sunDirection(hour).elev);}
export function formatHour(h){const hh=Math.floor(h)%24,mm=Math.floor((h-Math.floor(h))*60);return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');}

export function createDayNight(THREE,{scene,hemi,sun,camera}){
 const c=(v)=>new THREE.Color(v);
 const sky={day:c(SKY.day),dusk:c(SKY.dusk),night:c(SKY.night)};
 const hemiSky={day:c(0xffffff),night:c(0x8193b8)},hemiGround={day:c(0x65845a),night:c(0x1d2726)};
 const sunColor={noon:c(0xfff5d5),low:c(0xffb27c)},moonColor=c(0xa6b8de);
 const glowColor=c(0xffd59a),tmp=c(0),tmp2=c(0);
 const glows=[];let lamps=null;
 // Stars: a single Points object that follows the camera; invisible by day.
 const starGeometry=new THREE.BufferGeometry(),pts=[];
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 for(let i=0;i<700;i++){const u=rnd()*Math.PI*2,v=.08+rnd()*.92,r=700;const y=v*r,h=Math.sqrt(r*r-y*y);pts.push(Math.cos(u)*h,y,Math.sin(u)*h);}
 starGeometry.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
 const stars=new THREE.Points(starGeometry,new THREE.PointsMaterial({color:0xf2f0e6,size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));
 stars.name='night-stars';stars.frustumCulled=false;stars.visible=false;stars.renderOrder=-1;scene.add(stars);

 const state={mode:'real',hour:14.5,daylight:1,night:0};
 function collectGlow(root){
  root.traverse(o=>{const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m?.userData?.nightGlow&&!glows.includes(m)){glows.push(m);if(m.emissive)m.emissive.copy(glowColor);m.userData.baseEmissive=m.emissiveIntensity??0;}});
 }
 function hour(){if(state.mode==='real'){const d=new Date();return d.getHours()+d.getMinutes()/60+d.getSeconds()/3600;}return state.hour;}
 function update(center,groundY){
  const h=hour(),dir=sunDirection(h),day=smooth(-.1,.22,dir.elev),night=1-day;
  const dusk=Math.exp(-(((dir.elev-.04)/.13)**2))*(1-smooth(.25,.4,dir.elev));
  state.daylight=day;state.night=night;state.current=h;
  tmp.copy(sky.night).lerp(sky.day,day).lerp(sky.dusk,dusk*.6);
  scene.background.copy(tmp);scene.fog.color.copy(tmp);
  hemi.intensity=.42+(2.1-.42)*day;hemi.color.copy(hemiSky.night).lerp(hemiSky.day,day);hemi.groundColor.copy(hemiGround.night).lerp(hemiGround.day,day);
  // The directional light is the sun by day and the moon at night (opposite side of the sky).
  let lx,ly,lz;
  if(dir.elev>-.04){
   const lift=smooth(-.04,.3,dir.elev);
   sun.intensity=2.6*lift;sun.color.copy(sunColor.low).lerp(sunColor.noon,smooth(.05,.4,dir.elev));
   lx=dir.x;ly=Math.max(.06,dir.y);lz=dir.z;
   if(lift<.35){tmp2.copy(moonColor);sun.color.lerp(tmp2,(1-lift/.35)*night);sun.intensity=Math.max(sun.intensity,.5*night);}
  }else{
   const m=sunDirection(h-12);sun.intensity=.5*night;sun.color.copy(moonColor);lx=m.x;ly=Math.max(.25,m.y);lz=-.2;
  }
  const len=Math.hypot(lx,ly,lz)||1;
  sun.position.set(center.x+lx/len*150,groundY+ly/len*150,center.z+lz/len*150);sun.target.position.copy(center);
  for(const m of glows)m.emissiveIntensity=(m.userData.baseEmissive||0)+night*(m.userData.glowStrength??.85);
  lamps?.setNight(night);
  const so=smooth(.35,.85,night);stars.visible=so>.01;stars.material.opacity=so*.9;stars.position.copy(camera.position);
 }
 return{state,update,collectGlow,setLamps:l=>{lamps=l;},hour,
  setMode(mode,h){state.mode=mode==='fixed'?'fixed':'real';if(h!=null)state.hour=((+h%24)+24)%24;}};
}
