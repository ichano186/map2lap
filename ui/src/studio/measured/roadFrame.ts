import type {Row} from "../road";
import type {GroundPoint} from "../terrainField";

/** Height of the banked plane under a point of the transverse profile. Pure. */
export function plane(a:Row,b:Row,u:number,v:number) {
  return a.h+u*(b.h-a.h)+(1-2*v)*(a.rise+u*(b.rise-a.rise));
}

/** Put a measurement back on the current road. Use the same diagonals on either side of
 * the centre line as the survey. A tight corner can collapse one inside edge to a point. Pure. */
export function roadPoint(rows:readonly Row[],q:number,v:number,offset:number):GroundPoint {
  const i=Math.min(Math.floor(q),rows.length-2),a=rows[i],b=rows[i+1],u=q-i;
  const left=v<.5,across=2*v-(left ? 0 : 1);
  const lo=left ? a.left : a,hi=left ? b : b.right;
  const next=left ? b.left : b,side=left ? a : a.right;
  const back=u+across>1,p=back ? hi : lo,t=back ? 1-u : u,w=back ? 1-across : across;
  const r=back ? side : next,s=back ? next : side;
  return {x:p.x+t*(r.x-p.x)+w*(s.x-p.x),z:p.y+t*(r.y-p.y)+w*(s.y-p.y),h:plane(a,b,u,v)+offset};
}
