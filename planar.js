// Shared planar polygon distance without a terrain dependency.
// Load-time hot path: same result as calling Math.hypot for every edge, but hypot (slow) only runs for edges whose
// squared distance can still win; the 1e-9 slack keeps rounding from ever skipping the true nearest edge.
export function ringDistance(x, z, ring) {
  let inside = false, distance = Infinity, limit = Infinity;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[i+1 === n ? 0 : i+1], ax = a[0], az = a[1], bx = b[0], bz = b[1];
    if ((az > z) !== (bz > z) && x < ax + (bx-ax)*(z-az)/(bz-az)) inside = !inside;
    const dx = bx-ax, dz = bz-az, length = dx*dx+dz*dz;
    const t = length ? Math.max(0, Math.min(1, ((x-ax)*dx+(z-az)*dz)/length)) : 0;
    const ex = x-ax-dx*t, ez = z-az-dz*t, square = ex*ex+ez*ez;
    if (square > limit) continue;
    distance = Math.min(distance, Math.hypot(ex, ez));
    limit = distance*distance*(1+1e-9);
  }
  return inside ? 0 : distance;
}

// Prepare immutable region rings once. Classification needs containment, not a
// nearest-edge distance: only edges crossing this north/south band can matter.
export function prepareRingContains(ring) {
  let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
  for(const [x,z] of ring){west=Math.min(west,x);east=Math.max(east,x);north=Math.min(north,z);south=Math.max(south,z);}
  const count=Math.max(1,Math.min(256,Math.ceil((south-north)/8))),step=(south-north)/count||1;
  const bands=Array.from({length:count},()=>[]),band=z=>Math.max(0,Math.min(count-1,Math.floor((z-north)/step)));
  for(let i=0;i<ring.length;i++){
    const [ax,az]=ring[i],[bx,bz]=ring[(i+1)%ring.length];
    const edge={ax,az,bx,bz,dx:bx-ax,dz:bz-az,length:(bx-ax)**2+(bz-az)**2};
    for(let k=band(Math.min(az,bz));k<=band(Math.max(az,bz));k++)bands[k].push(edge);
  }
  return (x,z)=>{
    if(x<west||x>east||z<north||z>south)return false;
    let inside=false;
    for(const {ax,az,bx,bz,dx,dz,length} of bands[band(z)]){
      if((az>z)!==(bz>z)&&x<ax+dx*(z-az)/dz)inside=!inside;
      // Match ringDistance===0 at vertices and edges, including horizontal ones.
      if(x>=Math.min(ax,bx)&&x<=Math.max(ax,bx)&&z>=Math.min(az,bz)&&z<=Math.max(az,bz)){
        const t=length?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length)):0;
        if(x-ax-dx*t===0&&z-az-dz*t===0)return true;
      }
    }
    return inside;
  };
}

// ringDistance(x,z,ring)===0 for rings tested many times: bounding box and edge bands are prepared once per ring array.
// Only for rings that are not modified afterwards.
const prepared=new WeakMap();
export function ringContains(x,z,ring){
  let contains=prepared.get(ring);
  if(!contains)prepared.set(ring,contains=prepareRingContains(ring));
  return contains(x,z);
}
