// Outer Heping buildings (user 2026-12-25): stepped blocks, window glass, columns, small parts and lettering from building.json
// (scripts/heping_outer.py). Everything of one building and colour is merged into one mesh, so 40 bands cost a few draw calls.

const plain=g=>g.index?g.toNonIndexed():g;
function merge(THREE,list){   // position + normal only; no three.js add-on, so Node tests can import this file
 const out=new THREE.BufferGeometry();
 for(const k of ['position','normal']){const a=new Float32Array(list.reduce((n,g)=>n+g.attributes[k].array.length,0));let i=0;for(const g of list){a.set(g.attributes[k].array,i);i+=g.attributes[k].array.length;}out.setAttribute(k,new THREE.BufferAttribute(a,3));}
 for(const g of list)g.dispose();return out;
}
export function addHepingBuilding(THREE,parent,b,{material,offset=[0,0]}={}){
 const [ox,oz]=offset,byColour=new Map(),meshes=[],add=(color,g)=>{if(!byColour.has(color))byColour.set(color,[]);byColour.get(color).push(plain(g));};
 const block=(ring,holes,y0,y1,color)=>{
  const s=new THREE.Shape(),trace=(p,r)=>{r.forEach(([x,z],i)=>i?p.lineTo(x-ox,oz-z):p.moveTo(x-ox,oz-z));p.closePath();return p;};
  trace(s,ring);for(const h of holes||[])s.holes.push(trace(new THREE.Path(),h));
  const g=new THREE.ExtrudeGeometry(s,{depth:y1-y0,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,y0,0);add(color,g);
 };
 for(const t of b.tiers||[])block(t.ring,t.holes,t.y0,t.y1,t.color||b.color);
 const f=b.facade||{};
 for(const p of f.parts||[])block(p.ring,p.holes,p.y0,p.y1,p.color);
 for(const c of f.columns||[]){
  const h=c.y1-c.y0,g=c.round?new THREE.CylinderGeometry(c.r,c.r,h,12):new THREE.BoxGeometry(c.r*2,h,c.r*2);
  if(!c.round)g.rotateY(20*Math.PI/180);g.translate(c.at[0]-ox,(c.y0+c.y1)/2,c.at[1]-oz);add(c.color,g);
 }
 for(const r of f.gables||[]){   // pitched roof: ridge halfway between the two long sides of a four-corner ring
  const [a,c,d,e]=r.ring.map(([x,z])=>[x-ox,r.y0,z-oz]),m=(p,q)=>[(p[0]+q[0])/2,r.y1,(p[2]+q[2])/2],s=m(a,e),t=m(c,d),g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([a,t,c, a,s,t, e,d,t, e,t,s, a,e,s, c,t,d, a,c,d, a,d,e].flat(),3));g.computeVertexNormals();add(r.color,g);
 }
 for(const [color,list] of byColour){
  const m=material(color);m.side=THREE.DoubleSide;const mesh=new THREE.Mesh(merge(THREE,list),m);
  mesh.name=`heping-building-${b.id}`;parent.add(mesh);meshes.push(mesh);
 }
 if(f.glass?.length){
  const pos=[],bar=[],quad=(to,x0,z0,x1,z1,y0,y1)=>to.push(x0,y0,z0,x1,y0,z1,x1,y1,z1,x0,y0,z0,x1,y1,z1,x0,y1,z0);
  for(const [x0,z0,x1,z1,y0,y1] of f.glass){
   const ax=x0-ox,az=z0-oz,dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz),n=Math.max(1,Math.round(l/1.25));quad(pos,ax,az,ax+dx,az+dz,y0,y1);
   if(l>.8)for(let i=0;i<=n;i++){const c=Math.min(l-.03,Math.max(.03,l*i/n))/l,e=.03/l,nx=dz/l*.012,nz=-dx/l*.012;    // mullions, both sides of the pane
    for(const k of [1,-1])quad(bar,ax+dx*(c-e)+nx*k,az+dz*(c-e)+nz*k,ax+dx*(c+e)+nx*k,az+dz*(c+e)+nz*k,y0,y1);}
  }
  const build=(p,m,name)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();const mesh=new THREE.Mesh(g,m);mesh.name=name;parent.add(mesh);};
  const glass=new THREE.MeshStandardMaterial({color:'#46525b',roughness:.35,metalness:.1,side:THREE.DoubleSide,emissive:'#ffdf9e',emissiveIntensity:0});Object.assign(glass.userData,{nightGlow:true,glowStrength:.45});
  build(pos,glass,`heping-glass-${b.id}`);if(bar.length)build(bar,new THREE.MeshStandardMaterial({color:'#8d9296',roughness:.8,side:THREE.DoubleSide}),`heping-mullions-${b.id}`);
 }
 for(const s of f.signs||[]){
  const px=128,chars=[...s.text],n=chars.length,c=document.createElement('canvas');c.width=px*(s.gap*(n-1)+1.1);c.height=px*1.1;
  const x=c.getContext('2d');x.font=`700 ${px*.95}px "Noto Serif TC","Songti TC",serif`;x.textAlign='center';x.textBaseline='middle';x.fillStyle=s.color;chars.forEach((t,i)=>x.fillText(t,px*(.55+i*s.gap),px*.57));
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(s.size*c.width/px,s.size*1.1),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  mesh.position.set(s.at[0]+s.normal[0]*.08-ox,s.y,s.at[1]+s.normal[1]*.08-oz);mesh.rotation.y=Math.atan2(s.normal[0],s.normal[1]);mesh.name=`heping-sign-${b.id}`;parent.add(mesh);
 }
 return meshes;
}
