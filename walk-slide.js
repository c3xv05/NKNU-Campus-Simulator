// Walking along walls (user 2026-12-24: 室內走路很卡). movePlayer refuses a whole step as soon as it touches anything, so a walker who
// brushed a wall, door frame or desk at an angle stood still. Here a refused step is retried in the nearest free direction and shortened by
// the cosine of the turn. Walking straight at a wall still stops. Vehicles keep their own handling.
const MAX_TURN=1.32,TURN=.22;
/** move(dx,dz) → false when blocked (and then has not moved). Returns the share of the wanted speed actually walked (0–1). */
export function slideMove(dx,dz,move){
 if(move(dx,dz)!==false)return 1;
 // close the remaining gap straight ahead first, so walking square at a wall stops without drifting sideways
 let near=0;for(const part of[.5,.25,.125,.0625])if(move(dx*part,dz*part)!==false)near+=part;
 const rest=1-near,turned=a=>{const c=Math.cos(a),s=Math.sin(a);return move((dx*c-dz*s)*c*rest,(dx*s+dz*c)*c*rest)!==false?c:0;};
 for(let a=TURN;a<=MAX_TURN+1e-6;a+=TURN)for(const side of[1,-1]){const c=turned(a*side);if(c)return near+rest*c;}
 return near;
}
