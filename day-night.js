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

// Deterministic star catalogue (no network, no texture). Exported for tests.
export function starCatalogue(count=1500,band=1300,seed=7){
 const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647,stars=[];
 const tint=[[1,.86,.72],[1,.95,.86],[1,1,1],[.84,.9,1],[.74,.83,1]];
 const push=(x,y,z,mag)=>{const t=tint[Math.floor(rnd()*tint.length)];stars.push({x,y,z,mag,size:1.3+mag*mag*3,phase:rnd()*Math.PI*2,color:t});};
 // Field stars: uniform over the sky above 5° elevation; most are faint (mag close to 0), few bright.
 for(let i=0;i<count;i++){const u=rnd()*Math.PI*2,v=.08+rnd()*.92,y=v,h=Math.sqrt(1-y*y);push(Math.cos(u)*h,y,Math.sin(u)*h,Math.pow(rnd(),3.2));}
 // Milky Way: small faint stars scattered around a tilted great circle.
 const tilt=1.05,yaw=.6;
 for(let i=0;i<band;i++){const a=rnd()*Math.PI*2,off=(rnd()+rnd()+rnd()-1.5)*.16;let x=Math.cos(a),y=Math.sin(a)*Math.cos(tilt),z=Math.sin(a)*Math.sin(tilt);y+=off*Math.sin(tilt);z-=off*Math.cos(tilt);
  const rx=x*Math.cos(yaw)-z*Math.sin(yaw),rz=x*Math.sin(yaw)+z*Math.cos(yaw),l=Math.hypot(rx,y,rz);if(y/l<.06)continue;push(rx/l,y/l,rz/l,.05+rnd()*.25);}
 return stars;
}
function createStarField(THREE,skyClarity){
 const list=starCatalogue(),r=700,n=list.length,pos=new Float32Array(n*3),col=new Float32Array(n*3),size=new Float32Array(n),mag=new Float32Array(n),phase=new Float32Array(n);
 list.forEach((s,i)=>{pos.set([s.x*r,s.y*r,s.z*r],i*3);col.set(s.color,i*3);size[i]=s.size;mag[i]=s.mag;phase[i]=s.phase;});
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aColor',new THREE.BufferAttribute(col,3));g.setAttribute('aSize',new THREE.BufferAttribute(size,1));g.setAttribute('aMag',new THREE.BufferAttribute(mag,1));g.setAttribute('aPhase',new THREE.BufferAttribute(phase,1));
 const limit=Math.max(0,Math.min(.95,(1-skyClarity)*.9));   // dimmer stars than this are washed out by city light
 const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  uniforms:{uOpacity:{value:0},uTime:{value:0},uLimit:{value:limit},uScale:{value:Math.min(2,globalThis.devicePixelRatio||1)}},
  vertexShader:'attribute vec3 aColor;attribute float aSize,aMag,aPhase;uniform float uTime,uLimit,uScale;varying vec3 vColor;varying float vAlpha;void main(){vColor=aColor;float tw=.78+.22*sin(uTime*(1.3+aPhase*.35)+aPhase*7.);vAlpha=aMag<uLimit?0.:(.32+.68*aMag)*tw;gl_PointSize=aSize*uScale;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform float uOpacity;varying vec3 vColor;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.05,d)*vAlpha*uOpacity;if(a<.01)discard;gl_FragColor=vec4(vColor*a,a);}'});
 const p=new THREE.Points(g,m);p.name='night-stars';p.frustumCulled=false;p.visible=false;p.renderOrder=-1;return p;
}
export function createDayNight(THREE,{scene,hemi,sun,camera,skyClarity=1}){
 const c=(v)=>new THREE.Color(v);
 const sky={day:c(SKY.day),dusk:c(SKY.dusk),night:c(SKY.night)};
 const hemiSky={day:c(0xffffff),night:c(0x8193b8)},hemiGround={day:c(0x65845a),night:c(0x1d2726)};
 const sunColor={noon:c(0xfff5d5),low:c(0xffb27c)},moonColor=c(0xa6b8de);
 const glowColor=c(0xffd59a),tmp=c(0),tmp2=c(0);
 const glows=[];let lamps=null;
 // Stars: one Points object that follows the camera; invisible by day. Magnitude, colour and a slow
 // twinkle per star, plus a faint Milky Way band. skyClarity 1 = dark mountain sky (Yanchao),
 // lower = city light pollution (Heping): only the brighter stars remain.
 const stars=createStarField(THREE,skyClarity);scene.add(stars);
 const state={mode:'real',hour:14.5,daylight:1,night:0};
 function collectGlow(root){
  root.traverse(o=>{const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)if(m?.userData?.nightGlow&&!glows.includes(m)){glows.push(m);if(m.emissive&&!m.userData.dayFill)m.emissive.copy(glowColor);/* dayFill: own daytime fill colour, fades out at night */m.userData.baseEmissive=m.emissiveIntensity??0;}});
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
  const so=smooth(.35,.85,night);stars.visible=so>.01;const u=stars.material.uniforms;u.uOpacity.value=so;u.uTime.value=performance.now()/1000;stars.position.copy(camera.position);
 }
 return{state,update,collectGlow,setLamps:l=>{lamps=l;},hour,
  setMode(mode,h){state.mode=mode==='fixed'?'fixed':'real';if(h!=null)state.hour=((+h%24)+24)%24;}};
}
