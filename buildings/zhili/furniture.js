// Room furniture (user 2026-12-24: the box furniture was too sketchy). Placement comes from scripts/zhili_rooms.py as
// {p,at:[x,y],f,w,d,h,z}: p = piece, f = the side it faces ('x0'…'y1'; a seat faces where the sitter looks, a desk faces its sitter).
// Every piece is built from boxes in local metres (+z = front, y up) and one floor becomes ONE merged, unlit mesh with baked
// face shading like the painted walls, so a furnished floor costs a single draw call.
const C={steel:0x9aa1a5,dark:0x3a3d41,black:0x232529,wood:0xb98f63,oak:0xcdb084,laminate:0xe0dacd,white:0xeeece6,grey:0xb9bab5,blue:0x5f7f9b,teal:0x6d938f,sage:0x8fa08a,board:0x35564a,screen:0x20282e,glow:0xa9c6cf,sofa:0x7d7468,sheet:0xdfe7ea,curtain:0xa9c0bd,paper:0xf6f4ec,card:0xb8946a,rust:0xb0694f,sand:0xc9b79c,leaf:0x5d7d53,soil:0x5b4a3a,cork:0xb89a72};
const BOOKS=[0x8c5a4b,0x5f7a86,0xa58f62,0x6e7f64,0xd8d0bf,0x7b6a7d,0x46576a,0xb27b5c],GOODS=[0xc7604f,0xe0b552,0x6f9bb0,0x7fa36c,0xe6e0d2,0xa77fa0,0xd98b4e,0x4f7c84];
const FRONT={y1:0,x1:Math.PI/2,y0:Math.PI,x0:-Math.PI/2};
let seed=1;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;},pick=a=>a[Math.floor(rnd()*a.length)];
// b(x0,y0,z0,x1,y1,z1,colour[,tilt about x at the box centre])
const legs=(b,w,d,h,t,c,y0=0)=>{for(const sx of[-1,1])for(const sz of[-1,1])b(sx*(w/2-t),y0,sz*(d/2-t),sx*w/2,h,sz*d/2,c);};
const shelfRow=(b,x0,x1,y,h,z0,z1,colours,step)=>{for(let x=x0;x<x1-step*.6;){const s=step*(.7+rnd()*.7),e=Math.min(x1,x+s);if(rnd()>.08)b(x,y,z0,e-.006,y+h*(.62+rnd()*.34),z1,pick(colours));x=e;}};
const PIECES={
 // --- one-piece student desk-chairs, three candidates for the user to choose from (drawn left-handed, mirrored below) ---
 seatA(b){   // steel tube frame, moulded shell, writing tablet on the right arm, book basket
  for(const s of[-1,1]){b(s*.22-.012,0,-.24,s*.22+.012,.43,-.216,C.steel);b(s*.22-.012,0,.2,s*.22+.012,.43,.224,C.steel);b(s*.22-.012,.02,-.24,s*.22+.012,.044,.224,C.steel);}
  b(-.23,.42,-.22,.23,.455,.22,C.blue);b(-.23,.455,-.235,.23,.5,-.2,C.blue);b(-.22,.54,-.29,.22,.86,-.255,C.blue,-.12);b(-.2,.43,-.27,-.176,.6,-.24,C.steel);b(.176,.43,-.27,.2,.6,-.24,C.steel);
  b(-.2,.2,-.18,.2,.215,.18,C.steel);b(.225,.43,-.2,.25,.68,-.176,C.steel);b(.225,.43,.12,.25,.68,.144,C.steel);b(.215,.66,-.2,.26,.685,.2,C.steel);
  b(-.13,.69,.1,.3,.712,.42,C.oak);b(.16,.69,-.22,.3,.712,.1,C.oak);},
 // linked desk-chair after the user's product photo (2026-12-24, gagu.com.tw 10737): light grey moulded top with a pen groove, black round-tube
 // sled frame, blue one-piece shell, rod book basket under the seat. Size W60 x D95 x H83 cm read from the same product series.
 seatB(b){const K=0x24262a,T=0xd3d3ce,T2=0xbfbfba,S=0x2f5fc0,S2=0x2a56b0,tube=(x,z0,y0,z1,y1,r=.0125)=>{const L=Math.hypot(z1-z0,y1-y0),y=(y0+y1)/2,z=(z0+z1)/2;b(x-r,y-L/2-r*.4,z-r,x+r,y+L/2+r*.4,z+r,K,Math.atan2(z1-z0,y1-y0));};
  for(const s of[-1,1]){const x=s*.225;   // each side is one bent tube: front leg, floor runner, rear leg up to the desk
   for(const q of[[.42,.7,.42,.1],[.42,.1,.4,.045],[.4,.045,.35,.022],[.35,.022,.1,.022],[.1,.022,.045,.05],[.045,.05,.03,.11],[.03,.11,.06,.7],[.045,.41,-.32,.4],[-.3,.4,-.36,0],[.035,.21,-.33,.2]])tube(x,...q);
   b(x-.017,0,.385,x+.017,.02,.425,C.black);b(x-.015,0,-.375,x+.015,.015,-.345,C.black);}
  for(const[y,z]of[[.1,.42],[.585,.42],[.4,-.3],[.2,-.33],[.21,.03]])b(-.225,y-.011,z-.011,.225,y+.011,z+.011,K);
  for(let i=0;i<8;i++){const x=-.175+i*.05;b(x-.003,.165,-.29,x+.003,.171,.0,K);b(x-.003,.165,-.33,x+.003,.2,-.324,K);b(x-.003,.165,.02,x+.003,.21,.026,K);}for(const z of[-.29,-.15,0])b(-.2,.16,z-.003,.2,.166,z+.003,K);
  b(-.25,.63,.085,.25,.71,.435,K);b(-.225,.65,.07,.225,.705,.09,C.black);   // shallow tray under the top, open to the sitter
  // rounded top: outline ring, its side wall and a slightly smaller top face
  const ring=(hw,z0,z1,r)=>{const o=[];for(const[cx,cz,a0]of[[hw-r,z1-r,0],[-hw+r,z1-r,1],[-hw+r,z0+r,2],[hw-r,z0+r,3]])for(let i=0;i<=3;i++){const a=(a0+i/3)*Math.PI/2;o.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r]);}return o;};
  const lo=ring(.29,.05,.465,.04),mid=ring(.3,.045,.47,.045),hi=ring(.292,.052,.463,.04),n=lo.length;
  for(let i=0;i<n;i++){const q=(i+1)%n,at=(R,k,y)=>[R[k][0],y,R[k][1]];b.quad([at(lo,i,.705),at(mid,i,.735),at(mid,q,.735),at(lo,q,.705)],T2,.86);b.quad([at(mid,i,.735),at(hi,i,.752),at(hi,q,.752),at(mid,q,.735)],T,.93);
   b.quad([[0,.752,.26],at(hi,q,.752),at(hi,i,.752),[0,.752,.26]],T,1);}
  b(.05,.7515,.405,.25,.7535,.437,0x8d8e8b);b(.06,.753,.412,.24,.7545,.43,0xa9aaa6);
  // one-piece shell: [z, y, half width, how far the edges curl up / forward]
  const P=[[.05,.405,.17,0],[.035,.428,.195,.004],[0,.44,.21,.012],[-.09,.436,.217,.02],[-.18,.434,.216,.024],[-.245,.442,.212,.026],[-.285,.468,.207,.028],[-.308,.515,.204,.03],[-.33,.6,.208,.03],[-.35,.69,.212,.026],[-.366,.755,.206,.02],[-.374,.795,.182,.014],[-.379,.82,.135,.008],[-.381,.83,.075,.004]],M=6;
  const pt=(r,k,off)=>{const[z,y,w,d]=P[r],A=P[Math.max(0,r-1)],B=P[Math.min(P.length-1,r+1)],tz=B[0]-A[0],ty=B[1]-A[1],l=Math.hypot(tz,ty),nz=ty/l,ny=-tz/l,u=k/M*2-1,q=d*u*u*Math.abs(u)+off;return[u*w,y+ny*q,z+nz*q];};
  for(let r=0;r<P.length-1;r++)for(let k=0;k<M;k++){const lit=Math.min(1.12,.86+.24*Math.max(0,(P[r][0]-P[r+1][0])/Math.hypot(P[r][0]-P[r+1][0],P[r][1]-P[r+1][1]))+(k<M/2?.05:0)-.03*Math.abs(k-(M-1)/2)/M);
   b.quad([pt(r,k,0),pt(r,k+1,0),pt(r+1,k+1,0),pt(r+1,k,0)],S,lit);b.quad([pt(r,k,-.008),pt(r+1,k,-.008),pt(r+1,k+1,-.008),pt(r,k+1,-.008)],S2,.8);}},
 seatC(b){   // cantilever pedestal: seat and flip desk on one central beam
  b(-.05,0,-.05,.05,.4,.05,C.dark);b(-.2,0,-.16,.2,.02,.16,C.dark);b(-.23,.41,-.24,.23,.46,.2,C.sand);b(-.22,.5,-.3,.22,.92,-.26,C.sand,-.12);b(-.04,.4,-.28,.04,.7,-.25,C.dark);
  b(.24,.4,-.05,.275,.7,0,C.dark);b(.24,.67,-.05,.275,.7,.36,C.dark);b(-.27,.7,.14,.29,.725,.42,C.laminate);},
 theatre(b,w){b(-w/2,0,-.2,-w/2+.05,.62,.2,C.dark);b(w/2-.05,0,-.2,w/2,.62,.2,C.dark);b(-w/2,.6,-.2,-w/2+.05,.635,.2,C.wood);b(w/2-.05,.6,-.2,w/2,.635,.2,C.wood);b(-w/2+.05,.36,-.16,w/2-.05,.46,.24,C.blue);b(-w/2+.05,.42,-.26,w/2-.05,.95,-.18,C.blue,-.1);},
 // --- teaching wall ---
 board(b,w,d,h){b(-w/2,0,-d/2,w/2,h,-.01,C.steel);for(let i=0;i<2;i++)b(-w/2+.04+i*(w/2-.02),.04,-.01,-w/2+w/2-.02+i*(w/2-.02)+0,h-.04,.004,C.board);b(-w/2,-.03,-.02,w/2,0,.07,C.steel);b(-w*.2,0,.02,-w*.2+.14,.03,.06,C.dark);b(.3,0,.03,.42,.015,.045,C.paper);},
 whiteboard(b,w,d,h){b(-w/2,0,-d/2,w/2,h,.005,C.steel);b(-w/2+.03,.03,0,w/2-.03,h-.03,.012,C.paper);b(-w*.25,-.02,0,w*.25,0,.07,C.steel);b(-.1,0,.02,.02,.025,.05,C.blue);b(.1,0,.02,.2,.03,.055,C.dark);},
 bulletin(b,w,d,h){b(-w/2,0,-d/2,w/2,h,.005,C.wood);b(-w/2+.04,.04,0,w/2-.04,h-.04,.01,C.cork);for(let x=-w/2+.12;x<w/2-.4;x+=.34){const y=.12+rnd()*(h-.62);b(x,y,.01,x+.21+rnd()*.08,y+.3,.014,pick([C.paper,0xe8d9b0,0xcfe0dc,0xe3c9bd]));}},
 screen(b,w,d,h){b(-w/2-.08,h-.1,-d/2,w/2+.08,h,d/2,C.white);b(-w/2,0,-.005,w/2,h-.1,.005,C.paper);b(-w/2,-.03,-.012,w/2,0,.012,C.dark);},
 roller(b,w,d){b(-w/2,0,-d/2,w/2,.1,d/2,C.white);b(-.03,-.18,-.01,.03,0,0,C.dark);},
 podium(b,w,d,h){b(-w/2,0,-d/2,w/2,h-.06,d/2,C.grey);b(-w/2+.05,.12,d/2,w/2-.05,h-.16,d/2+.012,C.oak);b(-w/2-.03,h-.06,-d/2-.03,w/2+.03,h,d/2+.03,C.oak);b(-.24,h+.06,.02,.24,h+.36,.05,C.black,.14);b(-.05,h,0,.05,h+.08,.06,C.black);b(-.2,h,-.22,.2,h+.02,-.08,C.dark);b(w/2-.12,h,-.1,w/2-.09,h+.3,-.07,C.dark);},
 projector(b){b(-.025,.12,-.025,.025,.45,.025,C.steel);b(-.19,0,-.15,.19,.12,.15,C.white);b(-.05,.03,.15,.05,.1,.17,C.black);},
 clock(b){b(-.15,-.15,-.02,.15,.15,.015,C.dark);b(-.13,-.13,.015,.13,.13,.02,C.paper);b(-.008,0,.02,.008,.1,.025,C.black);b(0,-.008,.02,.075,.008,.025,C.black);},
 // --- office ---
 desk(b,w,d){b(-w/2,.7,-d/2,w/2,.735,d/2,C.laminate);b(-w/2,0,-d/2,-w/2+.03,.7,d/2-.04,C.grey);b(w/2-.03,0,-d/2,w/2,.7,d/2-.04,C.grey);b(-w/2+.03,.25,-d/2+.02,w/2-.03,.7,-d/2+.04,C.grey);
  b(w/2-.45,.06,-d/2+.08,w/2-.05,.66,d/2-.08,C.white);for(const y of[.25,.45])b(w/2-.44,y,d/2-.08,w/2-.06,y+.008,d/2-.074,C.dark);b(w/2-.3,.56,d/2-.08,w/2-.2,.575,d/2-.066,C.dark);
  const m=-.12;b(m-.26,.84,-d/2+.14,m+.26,1.16,-d/2+.17,C.black);b(m-.245,.86,-d/2+.17,m+.245,1.145,-d/2+.174,C.glow);b(m-.03,.735,-d/2+.1,m+.03,.9,-d/2+.14,C.dark);b(m-.12,.735,-d/2+.08,m+.12,.745,-d/2+.24,C.dark);b(m-.21,.735,.03,m+.21,.752,.16,C.dark);b(m+.26,.735,.06,m+.31,.76,.14,C.dark);
  b(w/2-.34,.735,-.06,w/2-.12,.75+rnd()*.05,.22,C.paper);b(w/2-.3,.735,-d/2+.06,w/2-.1,.79,-d/2+.24,C.dark);if(rnd()>.4)b(-w/2+.08,.735,-d/2+.08,-w/2+.15,.83,-d/2+.15,pick(GOODS));if(rnd()>.4)shelfRow(b,-w/2+.18,-w/2+.36,.735,.28,-d/2+.05,-d/2+.25,BOOKS,.045);},
 execdesk(b,w,d){b(-w/2,.7,-d/2,w/2,.76,d/2,C.wood);b(-w/2+.05,0,-d/2+.06,w/2-.05,.7,-d/2+.1,C.wood);b(-w/2+.05,0,-d/2+.1,-w/2+.5,.7,d/2-.05,C.wood);b(w/2-.5,0,-d/2+.1,w/2-.05,.7,d/2-.05,C.wood);b(-.55,.88,-.2,-.05,1.2,-.17,C.black);b(-.535,.895,-.17,-.065,1.185,-.166,C.glow);b(-.34,.76,-.24,-.26,.9,-.2,C.dark);b(-.5,.76,.05,-.1,.778,.18,C.dark);b(.2,.76,-.05,.45,.8,.25,C.paper);b(.6,.76,-.3,.78,.8,-.1,C.dark);b(-.1,.76,-d/2+.06,.25,.84,-d/2+.1,C.oak);},
 task(b){for(const[x,z]of[[1,0],[-1,0],[0,1],[0,-1]])b(Math.min(0,x*.26)-.02,.05,Math.min(0,z*.26)-.02,Math.max(0,x*.26)+.02,.08,Math.max(0,z*.26)+.02,C.dark);for(const[x,z]of[[.24,0],[-.24,0],[0,.24],[0,-.24]])b(x-.025,0,z-.025,x+.025,.05,z+.025,C.black);
  b(-.025,.08,-.025,.025,.42,.025,C.steel);b(-.23,.42,-.22,.23,.49,.23,C.dark);b(-.03,.42,-.27,.03,.62,-.24,C.dark);b(-.21,.56,-.28,.21,.98,-.235,C.dark,-.1);for(const s of[-1,1]){b(s*.25-.015,.47,-.06,s*.25+.015,.66,-.03,C.dark);b(s*.25-.03,.66,-.14,s*.25+.03,.685,.1,C.dark);}},
 exec(b){b(-.26,.04,-.02,.26,.07,.02,C.steel);b(-.02,.04,-.26,.02,.07,.26,C.steel);b(-.03,.07,-.03,.03,.42,.03,C.steel);b(-.27,.42,-.24,.27,.53,.26,C.black);b(-.26,.53,-.32,.26,1.18,-.23,C.black,-.1);for(const s of[-1,1])b(s*.29-.035,.5,-.18,s*.29+.035,.7,.16,C.black);},
 chair(b){legs(b,.44,.44,.43,.022,C.steel);b(-.22,.43,-.22,.22,.475,.22,C.sage);for(const s of[-1,1])b(s*.2-.011,.43,-.235,s*.2+.011,.6,-.21,C.steel);b(-.21,.56,-.25,.21,.84,-.215,C.sage,-.1);},
 panel(b,w,d,h){b(-w/2,0,-d/2,w/2,h,d/2,C.steel);b(-w/2+.03,.1,-d/2-.006,w/2-.03,h-.03,d/2+.006,C.teal);},
 meeting(b,w,d){b(-w/2,.7,-d/2,w/2,.745,d/2,C.oak);for(const s of[-1,1]){b(s*(w/2-.55)-.05,.03,-d/2+.3,s*(w/2-.55)+.05,.7,d/2-.3,C.dark);b(s*(w/2-.55)-.05,0,-d/2+.15,s*(w/2-.55)+.05,.03,d/2-.15,C.dark);}if(w>2){b(-.2,.745,-.1,.2,.755,.1,C.dark);for(let i=0;i<3;i++)b(-w*.32+i*w*.28,.745,(i%2?-1:1)*d*.26-.1,-w*.32+i*w*.28+.21,.752,(i%2?-1:1)*d*.26+.12,C.paper);}},
 folding(b,w,d){b(-w/2,.71,-d/2,w/2,.74,d/2,C.laminate);b(-w/2+.06,.4,-d/2+.02,w/2-.06,.7,-d/2+.035,C.grey);for(const s of[-1,1]){b(s*(w/2-.1)-.015,.04,-.015,s*(w/2-.1)+.015,.71,.015,C.dark);b(s*(w/2-.1)-.02,.03,-d/2+.02,s*(w/2-.1)+.02,.06,d/2-.02,C.dark);}},
 counter(b,w,d,h){b(-w/2,0,-d/2,w/2,h-.05,d/2-.05,C.laminate);b(-w/2,h-.05,-d/2+.1,w/2,h,d/2+.05,C.oak);b(-w/2,.05,d/2-.05,w/2,h-.1,d/2-.04,C.sand);b(-w/2,0,d/2-.09,w/2,.08,d/2-.03,C.dark);b(-w/2,.72,-d/2-.22,w/2,.75,-d/2+.05,C.oak);
  for(let x=-w/2+.9;x<w/2-.4;x+=1.7){b(x-.24,.88,-d/2-.02,x+.24,1.16,.0-d/2,C.black);b(x-.03,.75,-d/2-.02,x+.03,.9,-d/2,C.dark);b(x-.2,.75,-d/2-.2,x+.2,.765,-d/2-.08,C.dark);b(x+.5,h,-.05,x+.72,h+.16,-.03,C.paper,.2);}b(-w/2+.15,h,-.05,-w/2+.4,h+.05,.15,C.paper);},
 cabinet(b,w,d,h){b(-w/2,0,-d/2,w/2,h,d/2-.02,C.grey);const n=h>1.3?2:1;for(let r=0;r<n;r++){const y0=.06+r*(h-.08)/n,y1=(r+1)*(h-.08)/n+.05;for(const s of[0,1])b(-w/2+.012+s*w/2,y0,d/2-.02,s*w/2-.012+(s?0:0),y1,d/2,C.white);for(const s of[-1,1])b(s*.05-.01,(y0+y1)/2-.06,d/2,s*.05+.01,(y0+y1)/2+.06,d/2+.015,C.dark);}
  if(h<1.2&&rnd()>.3)b(-w/2+.1,h,-.12,-w/2+.42,h+.26,.12,pick([C.card,C.white,C.sand]));},
 bookcase(b,w,d,h){b(-w/2,0,-d/2,w/2,h,-d/2+.02,C.wood);for(const s of[-1,1])b(s*w/2-(s>0?.025:0),0,-d/2,s*w/2+(s>0?0:.025),h,d/2,C.wood);const n=Math.max(2,Math.round(h/.38));for(let i=0;i<=n;i++){const y=i*(h-.025)/n;b(-w/2,y,-d/2,w/2,y+.025,d/2,C.wood);if(i<n)shelfRow(b,-w/2+.04,w/2-.04-(rnd()>.6?.2:0),y+.025,(h-.025)/n-.05,-d/2+.03,d/2-.06,BOOKS,.055);}},
 archive(b,w,d,h){for(const s of[-1,1])b(s*w/2-(s>0?.03:0),0,-d/2,s*w/2+(s>0?0:.03),h,d/2,C.grey);const n=5;for(let i=0;i<=n;i++){const y=.05+i*(h-.08)/n;b(-w/2,y,-d/2,w/2,y+.02,d/2,C.grey);if(i<n)for(const s of[-1,1])shelfRow(b,-w/2+.04,w/2-.04,y+.02,(h-.08)/n-.04,s>0?.01:-d/2+.02,s>0?d/2-.02:-.01,[0x5b7387,0x6c7d6b,0x8c6458,0xd9d4c6,0x5b7387],.075);}},
 rack(b,w,d,h){legs(b,w,d,h,.035,C.steel);const n=4;for(let i=0;i<n;i++){const y=.12+i*(h-.2)/(n-1);b(-w/2,y,-d/2,w/2,y+.025,d/2,C.steel);if(i<n-1||h<1.7)for(let x=-w/2+.05;x<w/2-.2;){const s=.22+rnd()*.22,e=Math.min(w/2-.04,x+s);if(rnd()>.15)b(x,y+.025,-d/2+.05,e-.02,y+.18+rnd()*.24,d/2-.05,pick([C.card,C.card,C.sand,C.blue,C.grey]));x=e;}}},
 printer(b,w,d,h){b(-w/2,.05,-d/2,w/2,h-.2,d/2,C.white);for(const y of[.2,.38,.56])b(-w/2+.03,y,d/2,w/2-.03,y+.15,d/2+.012,C.grey);b(-w/2,h-.2,-d/2,w/2,h-.08,d/2,C.dark);b(-w/2,h-.08,-d/2,w/2,h,d/2-.1,C.white);b(w/2-.3,h-.06,d/2-.1,w/2-.04,h+.02,d/2+.06,C.glow);},
 sofa(b,w,d){b(-w/2,.08,-d/2,w/2,.3,d/2,C.sofa);b(-w/2,.3,-d/2,w/2,.8,-d/2+.2,C.sofa);for(const s of[-1,1])b(s*w/2-(s>0?.16:0),.1,-d/2,s*w/2+(s>0?0:.16),.6,d/2,C.sofa);const n=Math.max(1,Math.round((w-.32)/.68)),q=(w-.34)/n;for(let i=0;i<n;i++){const x=-w/2+.17+i*q;b(x+.008,.3,-d/2+.2,x+q-.008,.44,d/2+.01,0x8c8376);b(x+.02,.44,-d/2+.18,x+q-.02,.78,-d/2+.28,0x8c8376);}},
 coffee(b,w,d){b(-w/2,.38,-d/2,w/2,.42,d/2,C.wood);legs(b,w-.06,d-.06,.38,.04,C.wood);b(-w/2+.06,.14,-d/2+.06,w/2-.06,.16,d/2-.06,C.wood);b(-.15,.42,-.1,.08,.44,.08,C.paper);b(.2,.42,-.04,.28,.5,.04,C.teal);},
 bench(b,w,d){const n=Math.round(w/.55);b(-w/2,.3,-.05,w/2,.35,.05,C.steel);for(const s of[-1,1]){b(s*(w/2-.25)-.02,0,-.03,s*(w/2-.25)+.02,.3,.03,C.steel);b(s*(w/2-.25)-.02,0,-d/2,s*(w/2-.25)+.02,.03,d/2,C.steel);}for(let i=0;i<n;i++){const x=-w/2+(i+.5)*w/n;b(x-.24,.4,-.18,x+.24,.44,.22,C.teal);b(x-.24,.48,-.25,x+.24,.82,-.215,C.teal,-.14);b(x-.04,.34,-.2,x+.04,.41,.1,C.steel);}},
 plant(b){b(-.16,0,-.16,.16,.32,.16,C.white);b(-.14,.3,-.14,.14,.33,.14,C.soil);b(-.012,.33,-.012,.012,.8,.012,C.soil);for(let i=0;i<9;i++){const a=i*2.4,r=.09+.05*(i%3),y=.55+i*.075;b(Math.cos(a)*r-.11,y,Math.sin(a)*r-.05,Math.cos(a)*r+.11,y+.03,Math.sin(a)*r+.05,i%2?C.leaf:0x6f9163,(i%2?.5:-.5));}},
 bins(b){for(const[i,c]of[C.blue,C.sage,C.dark].entries()){const x=-.32+i*.32;b(x-.13,0,-.13,x+.13,.5,.13,c);b(x-.14,.5,-.14,x+.14,.54,.14,C.white);b(x-.07,.52,.0,x+.07,.545,.08,C.black);}},
 // --- special rooms ---
 bed(b,w,d){legs(b,w,d,.42,.03,C.steel);b(-w/2,.38,-d/2,w/2,.44,d/2,C.steel);b(-w/2+.02,.44,-d/2+.02,w/2-.02,.56,d/2-.02,C.sheet);b(-w/2+.14,.56,-d/2+.06,w/2-.14,.65,-d/2+.4,C.white);b(-w/2+.01,.5,-.2,w/2-.01,.585,d/2-.01,C.teal);b(-w/2,.42,-d/2-.02,w/2,.95,-d/2+.01,C.steel);b(-w/2+.05,.5,-d/2-.025,w/2-.05,.88,-d/2+.015,C.white);},
 curtain(b,w,d,h){b(-w/2,h,-.015,w/2,h+.03,.015,C.steel);b(-w/2,h,-.01,-w/2+.02,h+.75,.01,C.steel);b(w/2-.02,h,-.01,w/2,h+.75,.01,C.steel);const n=Math.round(w/.12);for(let i=0;i<n;i++)b(-w/2+i*w/n,.35,(i%2?.012:-.03),-w/2+(i+1)*w/n,h,(i%2?.03:-.012),i%2?C.curtain:0x9db5b2);},
 medicine(b,w,d,h){b(-w/2,0,-d/2,w/2,.8,d/2,C.white);b(-.008,.05,d/2,.008,.76,d/2+.006,C.dark);b(-w/2,.8,-d/2,w/2,h,-d/2+.02,C.white);b(-w/2,h-.03,-d/2,w/2,h,d/2,C.white);for(const s of[-1,1])b(s*w/2-(s>0?.025:0),.8,-d/2,s*w/2+(s>0?0:.025),h,d/2,C.white);for(let i=0;i<3;i++){const y=.8+i*(h-.83)/3;b(-w/2,y,-d/2,w/2,y+.015,d/2-.03,C.glow);shelfRow(b,-w/2+.05,w/2-.05,y+.015,.2,-.1,.06,[C.white,C.glow,0xc98d74,0xe8e2d4,C.sage],.08);}},
 scale(b){b(-.18,0,-.2,.18,.07,.2,C.grey);b(-.03,.07,-.2,.03,1.9,-.16,C.steel);b(-.1,1.2,-.16,.1,1.34,-.1,C.white);b(-.08,1.7,-.16,.08,1.73,.1,C.white);},
 basin(b,w,d){b(-w/2,0,-d/2,w/2,.78,d/2,C.white);b(-w/2,.78,-d/2,w/2,.84,d/2,C.grey);b(-.2,.82,-.12,.2,.845,.16,C.glow);b(-.015,.84,-.2,.015,1.05,-.17,C.steel);b(-.015,1.02,-.2,.015,1.05,-.03,C.steel);b(-.3,1.15,-d/2,.3,1.8,-d/2+.02,C.glow);},
 piano(b,w,d){b(-w/2,0,-d/2,w/2,1.2,-.02,C.black);b(-w/2,.58,-.02,w/2,.68,d/2,C.black);for(const s of[-1,1])b(s*w/2-(s>0?.06:0),0,-.02,s*w/2+(s>0?0:.06),.78,d/2,C.black);b(-w/2+.08,.68,.06,w/2-.08,.7,d/2-.03,C.paper);for(let i=0;i<36;i++)if(![2,6].includes(i%7))b(-w/2+.105+i*(w-.18)/37,.7,.06,-w/2+.125+i*(w-.18)/37,.715,.16,C.black);b(-w/2+.06,1.2,-d/2,w/2-.06,1.22,0,C.dark);b(-.28,.82,-.02,.28,1.06,.0,C.dark,-.1);b(-.2,.84,.0,.0,1.04,.012,C.paper,-.1);b(-.12,.04,-.02,.12,.06,.06,C.sand);},
 stool(b,w,d){legs(b,w-.04,d-.04,.42,.035,C.black);b(-w/2,.42,-d/2,w/2,.5,d/2,C.black);},
 stand(b){b(-.012,0,-.012,.012,1.1,.012,C.dark);b(-.2,0,-.012,.2,.02,.012,C.dark);b(-.012,0,-.2,.012,.02,.2,C.dark);b(-.24,1.0,-.01,.24,1.32,.01,C.dark,-.3);b(-.18,1.04,.012,.18,1.28,.018,C.paper,-.3);},
 server(b,w,d,h){b(-w/2,0,-d/2,w/2,h,d/2-.02,C.black);b(-w/2+.03,.08,d/2-.02,w/2-.03,h-.06,d/2-.01,C.dark);for(let y=.2;y<h-.2;y+=.13){b(-w/2+.06,y,d/2-.01,w/2-.06,y+.09,d/2,pick([0x4b5055,0x2f3236,0x596066]));for(let k=0;k<3;k++)if(rnd()>.3)b(w/2-.2+k*.04,y+.035,d/2,w/2-.18+k*.04,y+.05,d/2+.004,rnd()>.25?0x7fd08a:0xe0b552);}},
 patch(b,w,d,h){b(-w/2,0,-d/2,w/2,h,0,C.oak);for(let x=-w/2+.15;x<w/2-.4;x+=.55)for(const y of[.15,h*.45,h*.75]){b(x,y,0,x+.38,y+.26,.07,C.grey);b(x+.04,y+.04,.07,x+.34,y+.2,.075,C.dark);}b(-w/2+.05,-.02,0,w/2-.05,.05,.08,C.grey);},
 mixer(b,w,d){b(-w/2,.7,-d/2,w/2,.75,d/2,C.dark);for(const s of[-1,0,1])b(s*(w/2-.03)-.03,0,-d/2+.05,s*(w/2-.03)+.03,.7,d/2-.05,C.dark);b(-.6,.75,-.2,.6,.86,.3,C.grey,.06);for(let i=0;i<12;i++){b(-.54+i*.095,.875,-.1,-.53+i*.095,.885,.2,C.black);b(-.555+i*.095,.88,-.05+.16*rnd(),-.515+i*.095,.9,.0+.16*rnd()+.02,C.paper);}for(const s of[-1,1]){b(s*w*.34-.26,.86,-.2,s*w*.34+.26,1.18,-.17,C.black);b(s*w*.34-.245,.875,-.17,s*w*.34+.245,1.165,-.166,C.glow);b(s*w*.34-.03,.75,-.24,s*w*.34+.03,.9,-.2,C.dark);}},
 ahu(b,w,d,h){b(-w/2,0,-d/2,w/2,.12,d/2,C.dark);b(-w/2,.12,-d/2,w/2,h,d/2,C.grey);for(let i=1;i<3;i++)b(-w/2+i*w/3-.01,.15,d/2,-w/2+i*w/3+.01,h-.03,d/2+.01,C.steel);for(let y=.35;y<h-.3;y+=.12)b(-w/2+.12,y,d/2,-w/2+w/3-.12,y+.04,d/2+.012,C.dark);b(w/2-.4,1.1,d/2,w/2-.14,1.4,d/2+.03,C.dark);b(-w/4,h,-.3,w/4,h+.75,.3,0xc5c9ca);},
 // --- convenience store ---
 gondola(b,w,d,h){b(-w/2,0,-d/2,w/2,.12,d/2,C.grey);b(-w/2,.12,-.02,w/2,h,.02,C.white);for(const s of[-1,1])b(s*w/2-(s>0?.03:0),0,-d/2,s*w/2+(s>0?0:.03),h*.96,d/2,C.white);for(let i=0;i<4;i++){const y=.12+i*(h-.14)/4,dd=d/2-(i?.08:0);b(-w/2,y,-dd,w/2,y+.025,dd,C.white);for(const s of[-1,1]){b(-w/2,y-.015,s>0?dd:-dd-.008,w/2,y+.03,s>0?dd+.008:-dd,C.sage);shelfRow(b,-w/2+.04,w/2-.04,y+.025,.25,s>0?.06:-dd+.03,s>0?dd-.03:-.06,GOODS,.13);}}},
 fridge(b,w,d,h){b(-w/2,0,-d/2,w/2,.18,d/2,C.dark);b(-w/2,.18,-d/2,w/2,h,-d/2+.05,0xf4f7f6);b(-w/2,h-.22,-d/2,w/2,h,d/2,C.white);for(const s of[-1,1])b(s*w/2-(s>0?.03:0),.18,-d/2,s*w/2+(s>0?0:.03),h,d/2,C.white);for(let i=0;i<5;i++){const y=.2+i*(h-.45)/5;b(-w/2+.03,y,-d/2+.05,w/2-.03,y+.015,d/2-.1,C.white);shelfRow(b,-w/2+.05,w/2-.05,y+.015,.23,-d/2+.1,d/2-.14,GOODS,.085);}b(w/2-.07,.7,d/2,w/2-.05,1.4,d/2+.03,C.steel);b(-w/2+.03,.2,d/2-.03,-w/2+.05,h-.22,d/2,C.dark);b(w/2-.05,.2,d/2-.03,w/2-.03,h-.22,d/2,C.dark);},
 checkout(b,w,d,h){b(-w/2,0,-d/2,w/2,h-.04,d/2,C.laminate);b(-w/2,.1,d/2,w/2,h-.12,d/2+.012,C.oak);b(-w/2-.02,h-.04,-d/2-.02,w/2+.02,h,d/2+.04,C.white);for(const s of[-1,1]){b(s*w*.24-.2,h+.1,-.05,s*w*.24+.2,h+.38,-.02,C.black);b(s*w*.24-.18,h+.12,-.054,s*w*.24+.18,h+.36,-.05,C.glow);b(s*w*.24-.12,h,-.12,s*w*.24+.12,h+.1,.05,C.dark);}b(-.18,h,-.1,.18,h+.34,.2,C.glow);b(-.16,h+.03,-.06,.16,h+.14,.16,pick(GOODS));b(-.16,h+.18,-.06,.16,h+.28,.16,C.sand);},
 backbar(b,w,d,h){b(-w/2,0,-d/2,w/2,.88,d/2,C.white);b(-w/2,.88,-d/2,w/2,.92,d/2,C.dark);b(-w/2+.15,.92,-d/2+.03,-w/2+.65,1.42,d/2-.04,C.black);b(-w/2+.25,1.2,d/2-.04,-w/2+.55,1.35,d/2-.03,C.glow);b(-w/2+.85,.92,-d/2+.03,-w/2+1.35,1.22,d/2-.04,C.steel);b(-w/2,1.6,-d/2,w/2,1.63,d/2-.1,C.white);b(-w/2,h-.03,-d/2,w/2,h,d/2-.1,C.white);shelfRow(b,-w/2+.05,w/2-.05,1.63,h-1.7,-d/2+.03,d/2-.14,GOODS,.09);},
 boxes(b,w,d){for(const[x,y,z,s]of[[-.25,0,-.15,.42],[.24,0,-.1,.46],[-.2,.36,-.12,.38],[.1,0,.3,.34]]){b(x*w-s/2,y,z*d-s/2,x*w+s/2,y+s*.82,z*d+s/2,C.card);b(x*w-.03,y+s*.82,z*d-s/2,x*w+.03,y+s*.82+.003,z*d+s/2,C.sand);}},
 lockers(b,w,d,h){b(-w/2,0,-d/2,w/2,h,d/2-.015,C.sage);const n=Math.round(w/.3),m=Math.round(h/.3);for(let i=0;i<n;i++)for(let j=0;j<m;j++){const x=-w/2+i*w/n,y=.05+j*(h-.06)/m;b(x+.012,y+.01,d/2-.015,x+w/n-.012,y+(h-.06)/m-.01,d/2,0xa9b6a3);b(x+w/n-.05,y+.12,d/2,x+w/n-.035,y+.17,d/2+.01,C.dark);}}
};
export const FURNITURE_PIECES=Object.keys(PIECES);
// Returns one merged mesh for a list of placements. frame: toWorld + angle of the drawing frame; y: floor height.
export function buildFurniture(THREE,items,frame,y,name){
 const pos=[],col=[],idx=[],v=new THREE.Vector3(),e=new THREE.Euler(),linear=new Map();
 const lin=c=>{if(!linear.has(c)){const k=new THREE.Color(c);linear.set(c,[k.r,k.g,k.b]);}return linear.get(c);};
 const FACES=[[0,1,.8],[0,-1,.8],[1,1,1],[1,-1,.55],[2,1,.91],[2,-1,.86]];
 for(const[i,it]of items.entries()){const make=PIECES[it.p];if(!make)throw Error('Unknown furniture piece '+it.p);seed=1+(i*7919+13)%2147483646;rnd();
  const[wx,wz]=frame.toWorld(...it.at),yaw=frame.angle+FRONT[it.f||'y1'],c=Math.cos(yaw),s=Math.sin(yaw),fy=y+(it.z||0);
  const mirror=it.p==='seatA'||it.p==='seatC',b=(x0,y0,z0,x1,y1,z1,colour,tilt=0)=>{if(mirror)[x0,x1]=[-x1,-x0];if(x1-x0<1e-4||y1-y0<1e-4||z1-z0<1e-4)return;const h=[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2],m=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],k=lin(colour);e.set(tilt,0,0);
   for(const[ax,sg,shade]of FACES){if(ax===1&&sg<0&&y0<.02)continue;const u=(ax+1)%3,w=(ax+2)%3,n=pos.length/3;
    for(const[p,q]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const a=[0,0,0];a[ax]=sg*h[ax];a[u]=p*h[u];a[w]=q*h[w];v.set(...a);if(tilt)v.applyEuler(e);const lx=v.x+m[0],lz=v.z+m[2];pos.push(wx+lx*c+lz*s,fy+v.y+m[1],wz-lx*s+lz*c);col.push(k[0]*shade,k[1]*shade,k[2]*shade);}
    idx.push(...(sg>0?[n,n+1,n+2,n,n+2,n+3]:[n,n+2,n+1,n,n+3,n+2]));}};
  // one-sided quad (counter-clockwise from its visible side) for curved shells and rounded tops
  b.quad=(q,colour,shade)=>{const k=lin(colour),n=pos.length/3;for(const[lx,ly,lz]of q){pos.push(wx+lx*c+lz*s,fy+ly,wz-lx*s+lz*c);col.push(k[0]*shade,k[1]*shade,k[2]*shade);}idx.push(n,n+1,n+2,n,n+2,n+3);};
  make(b,it.w,it.d,it.h);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Uint8BufferAttribute(col.map(q=>Math.round(Math.min(1,q)*255)),3,true));g.setIndex(idx);g.computeBoundingSphere();
 const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true}));m.name=name;return m;
}
