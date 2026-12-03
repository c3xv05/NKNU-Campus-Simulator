// 3D renderer for the S02–S04, S12, and S13 roadside planting strips (grass bed, road-side curb lip, and street trees).
import {createRoadsidePlanters} from './surface.js';
import {ROAD_SURFACE_LIFT} from '../../sidewalk-layout.js';
import {createTreeSpecies,treeSpeciesIndex,treeCrownPalette} from '../../tree-models.js';

export function addRoadsidePlanters(THREE,parent,campus,network,options={}){
 const planters=createRoadsidePlanters(campus,network,options);
 const group=new THREE.Group();group.name='roadside-planters';parent.add(group);
 if(!planters.pieces.length)return{...planters,group,updateView(){}};
 const grass=[],concrete=[],v=(p,y)=>[p[0],y,p[1]];
 for(const points of planters.pieces)
  for(let i=1;i<points.length-1;i++)
   for(const p of [points[0],points[i],points[i+1]])
    grass.push(...v(p,planters.topAt(p[0],p[1])));
 for(const [a,b] of planters.lips){
  const ya=network.surfaceHeight(...a)+ROAD_SURFACE_LIFT-.02,yb=network.surfaceHeight(...b)+ROAD_SURFACE_LIFT-.02;
  concrete.push(...v(a,ya),...v(b,yb),...v(b,planters.topAt(...b)),...v(a,ya),...v(b,planters.topAt(...b)),...v(a,planters.topAt(...a)));
 }
 const mesh=(positions,color,name)=>{
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide}));m.name=name;m.receiveShadow=true;group.add(m);return m;
 };
 mesh(grass,0x6f9a4f,'roadside-planter-grass');
 if(concrete.length)mesh(concrete,0xa3a39b,'roadside-planter-lip');

 // Street trees inside the planting strips, using the shared campus tree species and canopy view-fade.
 const species=createTreeSpecies(THREE),bySpecies=species.map(()=>[]);
 for(const t of planters.trees)bySpecies[treeSpeciesIndex(t,species)].push(t);
 const trunkMaterial=new THREE.MeshStandardMaterial({color:0x7a5c42,roughness:1});
 const crownMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9});
 crownMaterial.alphaHash=true;
 crownMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float instanceFade; varying float vCanopyFade;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCanopyFade=instanceFade;');
  shader.fragmentShader='varying float vCanopyFade;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphahash_fragment>','if(vCanopyFade<0.01)discard;\ndiffuseColor.a *= vCanopyFade;\n#include <alphahash_fragment>');
 };
 crownMaterial.customProgramCacheKey=()=>'canopy-view-fade-v2';
 const dummy=new THREE.Object3D(),canopies=[];
 function instances(name,geometry,mat,items,transform,color){
  if(!items.length)return null;
  const m=new THREE.InstancedMesh(geometry,mat,items.length);m.name=name;
  items.forEach((item,i)=>{dummy.position.set(0,0,0);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);transform(dummy,item,i);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(color)m.setColorAt(i,new THREE.Color(color(item)));});
  m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.receiveShadow=true;m.castShadow=true;group.add(m);return m;
 }
 species.forEach((sp,k)=>{
  const items=bySpecies[k];if(!items.length)return;
  const place=(d,t)=>{d.position.set(t.x,t.y-.05,t.z);d.rotation.y=t.tint*Math.PI*2;d.scale.setScalar(t.size);};
  instances('roadside-planter-trunks-'+sp.name,sp.trunk,trunkMaterial,items,place);
  const [h,s,l]=treeCrownPalette[k%treeCrownPalette.length];
  const cm=instances('roadside-planter-canopies-'+sp.name,sp.crown,crownMaterial,items,(d,t)=>{place(d,t);d.scale.set(t.size*1.15,t.size*1.08,t.size*1.15);},t=>new THREE.Color().setHSL(h+(t.tint-.5)*.05,s,l+t.tint*.07));
  const fades=new THREE.InstancedBufferAttribute(new Float32Array(items.length).fill(1),1);
  cm.geometry.setAttribute('instanceFade',fades);
  canopies.push({items,fades,sp});
 });
 function updateView(camera,focus){
  if(!camera||!focus)return;
  const dx=camera.x-focus.x,dy=camera.y-focus.y,dz=camera.z-focus.z,length=dx*dx+dy*dy+dz*dz;
  for(const {items,fades,sp} of canopies){
   let changed=false;
   items.forEach((t,i)=>{
    const y=t.y+sp.fadeHeight*t.size,vx=t.x-focus.x,vy=y-focus.y,vz=t.z-focus.z;
    const u=Math.max(0,Math.min(1,(vx*dx+vy*dy+vz*dz)/(length||1)));
    const distance=Math.hypot(vx-dx*u,vy-dy*u,vz-dz*u);
    const next=distance<sp.fadeRadius*t.size+1?0:1;
    if(fades.getX(i)!==next){fades.setX(i,next);changed=true;}
   });
   if(changed)fades.needsUpdate=true;
  }
 }
 return{...planters,group,updateView};
}
