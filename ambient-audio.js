// Ambient sound, generated with the Web Audio API (no audio files are downloaded):
// wind, daytime birds, night insects, lake water, footsteps (tile vs. ground), scooter/car engine,
// and a muffled outdoor mix with a faint ventilation hum indoors. Starts only after a user gesture.
export function createAmbientAudio(){
 let ctx=null,master=null,outdoor=null,muffle=null,wind=null,windFilter=null,water=null,rain=null,insects=null,insectLfo=null,hum=null,engine=null,engineOsc=[],engineFilter=null,noise=null;
 const s={enabled:true,volume:.6,nextBird:0,stepPhase:0};
 function noiseBuffer(c){const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=w*.5+last*3;}return b;}
 function loop(dest,filterType,freq,q=.7){const src=ctx.createBufferSource();src.buffer=noise;src.loop=true;src.playbackRate.value=.8+Math.random()*.4;const f=ctx.createBiquadFilter();f.type=filterType;f.frequency.value=freq;f.Q.value=q;const g=ctx.createGain();g.gain.value=0;src.connect(f).connect(g).connect(dest);src.start(0,Math.random()*2);return{g,f};}
 function start(){
  if(ctx){if(ctx.state==='suspended')ctx.resume();return;}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  ctx=new AC();noise=noiseBuffer(ctx);
  master=ctx.createGain();master.gain.value=s.enabled?s.volume:0;master.connect(ctx.destination);
  muffle=ctx.createBiquadFilter();muffle.type='lowpass';muffle.frequency.value=18000;muffle.connect(master);
  outdoor=ctx.createGain();outdoor.gain.value=1;outdoor.connect(muffle);
  ({g:wind,f:windFilter}=loop(outdoor,'bandpass',420,.5));
  ({g:water}=loop(outdoor,'lowpass',520,.8));
  ({g:rain}=loop(outdoor,'bandpass',1650,.45));
  // Insects: a high tone chopped by a fast LFO, itself swelling slowly.
  const tone=ctx.createOscillator();tone.type='sine';tone.frequency.value=4700;const chop=ctx.createGain();chop.gain.value=.5;
  const lfo=ctx.createOscillator();lfo.type='square';lfo.frequency.value=28;const lfoGain=ctx.createGain();lfoGain.gain.value=.5;lfo.connect(lfoGain).connect(chop.gain);
  insects=ctx.createGain();insects.gain.value=0;tone.connect(chop).connect(insects).connect(outdoor);tone.start();lfo.start();insectLfo=lfo;
  hum=ctx.createOscillator();hum.type='sine';hum.frequency.value=118;const humGain=ctx.createGain();humGain.gain.value=0;hum.connect(humGain).connect(master);hum.start();hum.g=humGain;
  engine=ctx.createGain();engine.gain.value=0;engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=700;engineFilter.connect(engine).connect(master);
  for(const[type,det]of [['sawtooth',0],['square',7]]){const o=ctx.createOscillator();o.type=type;o.frequency.value=40;o.detune.value=det;const g=ctx.createGain();g.gain.value=type==='square'?.25:.5;o.connect(g).connect(engineFilter);o.start();engineOsc.push(o);}
 }
 const ramp=(param,value,t=.25)=>param.setTargetAtTime(value,ctx.currentTime,t);
 function chirp(){
  const t0=ctx.currentTime,n=2+Math.floor(Math.random()*4),base=2300+Math.random()*1800;
  for(let i=0;i<n;i++){const o=ctx.createOscillator(),g=ctx.createGain(),t=t0+i*(.09+Math.random()*.05);o.type='sine';o.frequency.setValueAtTime(base,t);o.frequency.exponentialRampToValueAtTime(base*(1.25+Math.random()*.4),t+.07);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+.09);o.connect(g).connect(outdoor);o.start(t);o.stop(t+.12);}
 }
 function step(kind){
  const src=ctx.createBufferSource();src.buffer=noise;const f=ctx.createBiquadFilter(),g=ctx.createGain(),t=ctx.currentTime;
  f.type='bandpass';f.frequency.value=kind==='tile'?1700:kind==='road'?1100:650;f.Q.value=kind==='tile'?1.4:.8;
  const peak=kind==='tile'?.22:kind==='road'?.16:.12;g.gain.setValueAtTime(peak,t);g.gain.exponentialRampToValueAtTime(.0001,t+(kind==='tile'?.07:.11));
  src.connect(f).connect(g).connect(master);src.start(t,Math.random()*1.5,.15);
 }
 function playBeep(freq=1850,dur=.11){
  if(!ctx||ctx.state!=='running'||!s.enabled)return;
  const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();
  o.type='sine';o.frequency.setValueAtTime(freq,t);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.22,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(master);o.start(t);o.stop(t+dur+.02);
 }
 function playShutter(){
  if(!ctx||ctx.state!=='running'||!s.enabled)return;
  const t=ctx.currentTime,src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  src.buffer=noise;f.type='highpass';f.frequency.value=2200;
  g.gain.setValueAtTime(.32,t);g.gain.exponentialRampToValueAtTime(.0001,t+.09);
  src.connect(f).connect(g).connect(master);src.start(t,0,.1);
 }
 function playThunder(){
  if(!ctx||ctx.state!=='running'||!s.enabled)return;
  const t=ctx.currentTime,src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  src.buffer=noise;f.type='lowpass';f.frequency.setValueAtTime(140,t);f.frequency.exponentialRampToValueAtTime(45,t+1.8);
  g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.35,t+.12);g.gain.exponentialRampToValueAtTime(.0001,t+2.1);
  src.connect(f).connect(g).connect(master);src.start(t,0,2.2);
 }
 // st: {dt, daylight, indoor, height, nearWater (m or null), rain (0..1), walkSpeed, ground ('tile'|'road'|'soft'), vehicle ('scooter'|'car'|null), speed}
 function update(st){
  if(!ctx||ctx.state!=='running'||!s.enabled)return;
  const outside=st.indoor?0:1,night=1-st.daylight,rainAmt=st.rain||0;
  ramp(muffle.frequency,st.indoor?650:18000,.3);ramp(outdoor.gain,st.indoor?.35:1,.3);
  ramp(hum.g.gain,st.indoor?.018:0,.5);
  const gust=.5+.5*Math.sin(ctx.currentTime*.23)*Math.sin(ctx.currentTime*.071+1);
  ramp(wind.gain,(.05+.07*gust)*(1+Math.min(1,Math.max(0,st.height/40))),.8);ramp(windFilter.frequency,320+260*gust,.8);
  ramp(water.gain,st.nearWater==null?0:.22*Math.max(0,1-st.nearWater/30),.5);
  ramp(rain.gain,rainAmt*.22,.5);
  ramp(insects.gain,night>.5&&rainAmt<.2?.012*(.6+.4*Math.sin(ctx.currentTime*.4)):0,1);insectLfo.frequency.value=24+4*Math.sin(ctx.currentTime*.13);
  if(st.daylight>.5&&outside&&rainAmt<.2&&ctx.currentTime>s.nextBird){chirp();s.nextBird=ctx.currentTime+2.5+Math.random()*6;}
  if(st.vehicle){const v=Math.abs(st.speed);const base=st.vehicle==='car'?34:52;for(const o of engineOsc)o.frequency.setTargetAtTime(base+v*(st.vehicle==='car'?3.2:5.5),ctx.currentTime,.08);ramp(engine.gain,(st.vehicle==='car'?.06:.08)+Math.min(.1,v*.004),.15);ramp(engineFilter.frequency,500+v*40,.1);}
  else ramp(engine.gain,0,.15);
  if(!st.vehicle&&st.walkSpeed>.5){s.stepPhase+=st.dt*(1.5+st.walkSpeed*.14);if(s.stepPhase>=1){s.stepPhase-=1;step(st.ground);}}else s.stepPhase=.6;
 }
 function setEnabled(on){s.enabled=on;if(!ctx)return;if(on&&ctx.state==='suspended')ctx.resume();ramp(master.gain,on?s.volume:0,.1);}
 function setVolume(v){s.volume=Math.max(0,Math.min(1,v));if(ctx&&s.enabled)ramp(master.gain,s.volume,.1);}
 function suspend(){if(ctx&&ctx.state==='running')ctx.suspend();}
 function resume(){if(ctx&&s.enabled&&ctx.state==='suspended')ctx.resume();}
 return{start,update,playBeep,playShutter,playThunder,setEnabled,setVolume,suspend,resume,state:s,get bus(){return ctx?{ctx,out:master}:null;},get running(){return!!ctx&&ctx.state==='running';}};
}
