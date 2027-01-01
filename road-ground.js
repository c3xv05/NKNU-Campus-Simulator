// Subtract convex pavement footprints from ground triangles. No raster masking,
// so grass cannot poke through a road even beside a protected building platform.
const area=polygon=>polygon.reduce((sum,p,i)=>{const q=polygon[(i+1)%polygon.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
const areaXZ=polygon=>{let sum=0;for(let i=0,n=polygon.length;i<n;i++){const p=polygon[i],q=polygon[i+1===n?0:i+1];sum=sum+p[0]*q[2]-q[0]*p[2];}return Math.abs(sum);};
// Math.hypot(...)>1e-8, calling hypot only when both differences are tiny.
const apart=(p,q)=>{const x=Math.abs(p[0]-q[0]),z=Math.abs(p[2]-q[2]);return x>1e-8||z>1e-8||Math.hypot(x,z)>1e-8;};
function clean(polygon){const result=[];for(const p of polygon){const q=result[result.length-1];if(!q||apart(p,q))result.push(p);}if(result.length>1&&!apart(result[0],result[result.length-1]))result.pop();return result.length>=3&&areaXZ(result)>1e-8?result:[];}
export function subtract(subject,clip) {
  let inside=subject;const outside=[],orientation=Math.sign(area(clip))||1;
  for(let i=0;i<clip.length&&inside.length>=3;i++){
    const a=clip[i],b=clip[(i+1)%clip.length],left=[],right=[];
    const ax=a[0],az=a[1],ex=b[0]-ax,ez=b[1]-az,n=inside.length;
    const first=orientation*(ex*(inside[0][2]-az)-ez*(inside[0][0]-ax));
    for(let j=0,dp=first,dq;j<n;j++,dp=dq){
      const p=inside[j],q=inside[j+1===n?0:j+1];dq=j+1===n?first:orientation*(ex*(q[2]-az)-ez*(q[0]-ax));
      if(dp>=-1e-8)left.push(p);
      if(dp<=1e-8)right.push(p);
      if((dp>1e-8&&dq< -1e-8)||(dp< -1e-8&&dq>1e-8)){
        const t=dp/(dp-dq),point=new Array(p.length);for(let k=0;k<p.length;k++)point[k]=p[k]+(q[k]-p[k])*t;
        left.push(point);right.push(point);
      }
    }
    const exterior=clean(right);if(exterior.length>=3)outside.push(exterior);
    inside=clean(left);
  }
  return outside;
}
// True when every point of the piece lies outside one edge of the convex clip, i.e. the two do not overlap.
export function separated(piece,clip,orientation=Math.sign(area(clip))||1){
  for(let i=0,n=clip.length;i<n;i++){
    const a=clip[i],b=clip[i+1===n?0:i+1],ex=b[0]-a[0],ez=b[1]-a[1];let outside=true;
    for(let j=0;j<piece.length;j++)if(orientation*(ex*(piece[j][2]-a[1])-ez*(piece[j][0]-a[0]))>1e-8){outside=false;break;}
    if(outside)return true;
  }
  return false;
}
export function cutRoadsFromGround(mesh,footprints,normals) {
  const size=20,buckets=new Map();
  for(const polygon of footprints){
    if(Math.abs(area(polygon))<1e-8)continue;
    const xs=polygon.map(p=>p[0]),zs=polygon.map(p=>p[1]);
    const item={polygon,orientation:Math.sign(area(polygon))||1,west:Math.min(...xs),east:Math.max(...xs),north:Math.min(...zs),south:Math.max(...zs)};
    for(let z=Math.floor(item.north/size);z<=Math.floor(item.south/size);z++)for(let x=Math.floor(item.west/size);x<=Math.floor(item.east/size);x++){
      const key=`${x},${z}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item);
    }
  }
  const positions=[],outputNormals=[];
  function vertex(c,r){const i=r*mesh.columns+c;return[mesh.west+c*mesh.step,mesh.heights[i],mesh.north+r*mesh.step,...(normals?Array.from(normals.slice(i*3,i*3+3)):[])];}
  function cut(points){
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]);const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
    const candidates=new Set();
    for(let z=Math.floor(north/size);z<=Math.floor(south/size);z++)for(let x=Math.floor(west/size);x<=Math.floor(east/size);x++)for(const item of buckets.get(`${x},${z}`)||[])
      if(item.west<=east&&item.east>=west&&item.north<=south&&item.south>=north)candidates.add(item);
    let pieces=[points];
    // A piece beside the footprint stays whole instead of being cut along the footprint's extended edges.
    for(const {polygon,orientation} of candidates){const next=[];for(const piece of pieces){if(separated(piece,polygon,orientation))next.push(piece);else next.push(...subtract(piece,polygon));}pieces=next;if(!pieces.length)break;}
    return pieces;
  }
  function emit(a,b,c){
    if(Math.abs((b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]))<1e-8)return;
    for(const p of [a,b,c]){positions.push(p[0],p[1],p[2]);if(normals)outputNormals.push(p[3],p[4],p[5]);}
  }
  // Corners of other pieces lying on this piece's edges become its corners too, so no edge ends in the middle of
  // another one (a T-junction, which shows as a hairline of sky).
  function conform(piece,points){
    let added=false;const ring=[];
    for(let i=0;i<piece.length;i++){
      const p=piece[i],q=piece[(i+1)%piece.length],dx=q[0]-p[0],dz=q[2]-p[2],length=Math.hypot(dx,dz),on=[];ring.push(p);
      for(const v of points){
        const ex=v[0]-p[0],ez=v[2]-p[2],along=(ex*dx+ez*dz)/length;
        if(along>1e-5&&along<length-1e-5&&Math.abs(ex*dz-ez*dx)/length<1e-6&&!on.some(o=>Math.abs(o.along-along)<1e-5))on.push({along,v});
      }
      if(on.length){added=true;on.sort((a,b)=>a.along-b.along);for(const o of on)ring.push(o.v);}
    }
    return added?ring:null;
  }
  const columns=mesh.columns-1,rows=mesh.rows-1,parts=new Array(columns*rows*2);
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
    const a=vertex(c,r),b=vertex(c+1,r),c0=vertex(c,r+1),d=vertex(c+1,r+1),k=(r*columns+c)*2;
    parts[k]=cut([a,c0,b]);parts[k+1]=cut([b,c0,d]);
  }
  const whole=pieces=>pieces.length===1&&pieces[0].length===3;
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++)for(let half=0;half<2;half++){
    const k=(r*columns+c)*2+half,pieces=parts[k];if(!pieces.length)continue;
    // The three grid neighbours: across the diagonal, then left/up for the first half, right/down for the second.
    const near=half?[k-1,c<columns-1?k+1:-1,r<rows-1?k+columns*2-1:-1]:[k+1,c>0?k-1:-1,r>0?k-columns*2+1:-1];
    const points=[];for(const n of [k,...near])if(n>=0&&(!whole(parts[n])||n===k))for(const piece of parts[n])points.push(...piece);
    for(const piece of pieces){
      const ring=points.length>3||pieces.length>1?conform(piece,points):null;
      if(!ring){for(let i=1;i<piece.length-1;i++)emit(piece[0],piece[i],piece[i+1]);continue;}
      // Fan from the middle: a fan from a corner would drop the corners added on its own two edges.
      const middle=piece[0].map((_,j)=>piece.reduce((sum,p)=>sum+p[j],0)/piece.length);
      for(let i=0;i<ring.length;i++)emit(middle,ring[i],ring[(i+1)%ring.length]);
    }
  }
  return {positions,normals:outputNormals};
}
