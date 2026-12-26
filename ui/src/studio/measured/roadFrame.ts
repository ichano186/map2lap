import type {Row} from "../road";
import type {GroundPoint} from "../terrainField";

/** Height of the banked plane under a point of the transverse profile. Pure. */
export function plane(a:Row,b:Row,u:number,v:number) {
  return a.h+u*(b.h-a.h)+(1-2*v)*(a.rise+u*(b.rise-a.rise));
}

/** Columns 0, 1, 2 are the left edge, centre and right edge. The virtual
 * columns −1 and 3 locate paint straddling a rim. They add no pavement. Pure. */
export function column(row:Row,k:number) {
  if (k===0) return row.left;
  if (k===1) return row;
  if (k===2) return row.right;
  const edge=k<0 ? row.left : row.right;
  return {x:2*edge.x-row.x,y:2*edge.y-row.y};
}

/** Put a measurement back on the current road. Use the same diagonals on either side of
 * the centre line as the survey. A tight corner can collapse one inside edge to a point. Pure. */
export function roadPoint(rows:readonly Row[],q:number,v:number,offset:number):GroundPoint {
  const i=Math.min(Math.floor(q),rows.length-2),a=rows[i],b=rows[i+1],u=q-i;
  const k=v<0 ? -1 : v<.5 ? 0 : v<=1 ? 1 : 2,across=2*v-k;
  const lo=column(a,k),hi=column(b,k+1),next=column(b,k),side=column(a,k+1);
  const back=u+across>1,p=back ? hi : lo,t=back ? 1-u : u,w=back ? 1-across : across;
  const r=back ? side : next,s=back ? next : side;
  return {x:p.x+t*(r.x-p.x)+w*(s.x-p.x),z:p.y+t*(r.y-p.y)+w*(s.y-p.y),h:plane(a,b,u,v)+offset};
}
