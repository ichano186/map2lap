import type {BandLine} from "./band";

function rate(a:BandLine,p:number,b:BandLine,q:number,span:number) {
  return Math.atan2(a.dx[p]*b.dy[q]-a.dy[p]*b.dx[q],a.dx[p]*b.dx[q]+a.dy[p]*b.dy[q])/(span || 1);
}

/** A direction from two measurements belongs to the middle of their chord. With uneven
 * spacing the two directions around a row can be metres apart, even when a boundary
 * lies centimetres from that row. At a free end the tangent belongs to the end. Pure. */
export function turnAt(line:BandLine,i:number) {
  const {s,length}=line, last=s.length-1;
  const from=i>=2 ? (s[i-2]+s[i])/2 : 0, to=i+2<=last ? (s[i+2]+s[i])/2 : length;
  return rate(line,Math.max(0,i-1),line,Math.min(last,i+1),to-from);
}

/** A cut adds a position and a unit tangent on a chord. Neither is a new measurement.
 * Compare at the same precision as cutBand and adjacent. A moved joint counts again. Pure. */
function onChord(a:BandLine,b:BandLine) {
  const i=a.s.length-2, left=a.length-a.s[i], right=b.s[1], u=left/(left+right);
  const p=a.rows[i], q=b.rows[1], m=b.rows[0];
  if (!left || !right || Math.hypot(p[0]+u*(q[0]-p[0])-m[0],p[1]+u*(q[1]-p[1])-m[1])>1e-6) return false;
  const x=(1-u)*a.dx[i]+u*b.dx[1], y=(1-u)*a.dy[i]+u*b.dy[1], length=Math.hypot(x,y);
  return !!length && Math.hypot(x/length-b.dx[0],y/length-b.dy[0])<1e-9;
}

interface Mark {i:number; k:number; s:number}

/** At a shared tangent use measurements on both sides, even across a short intervening
 * section. Kinks have two different tangents and get a separate warning. Pure. */
export function continuedBands(lines:(BandLine|undefined)[],closed:boolean) {
  const n=lines.length, index=(i:number)=>closed ? (i+n)%n : i;
  const joints=lines.map((b,i)=>{
    const a=lines[index(i-1)];
    if (a && b && Math.hypot(a.dx.at(-1)!-b.dx[0],a.dy.at(-1)!-b.dy[0])<1e-9) return {cut:onChord(a,b)};
  });
  const cut=(i:number,k:number)=>!k ? joints[i]?.cut : k===lines[i]!.s.length-1 && joints[index(i+1)]?.cut;
  const forward=new Map<number,Mark>(), backward=new Map<number,Mark>();
  function step({i,k,s}:Mark,dir:number) {
    const cache=dir>0 ? forward : backward;
    let chain:{joint:number;s:number}[]|undefined;
    for (let crossed=0;crossed<=n;crossed++) {
      let line=lines[i]!;
      if (k===(dir>0 ? line.s.length-1 : 0)) {
        const next=index(i+dir), joint=dir>0 ? next : i;
        const contact=joints[joint];
        if (!contact) return;
        // A straight can have many cuts without another measurement in between.
        // Cross each such chain once per direction.
        const hit=cache.get(joint);
        if (hit) { i=hit.i; k=hit.k; s+=hit.s; break; }
        if (contact.cut) (chain ??= []).push({joint,s});
        i=next;
        line=lines[i]!;
        k=dir>0 ? 0 : line.s.length-1;
      }
      s+=line.s[k+dir]-line.s[k];
      k+=dir;
      if (!cut(i,k)) break;
    }
    if (cut(i,k)) return;
    for (const mark of chain ?? []) cache.set(mark.joint,{i,k,s:s-mark.s});
    return {i,k,s};
  }
  function measured(p:Mark) {
    const a=step(p,-1) ?? p, b=step(p,1) ?? p;
    const prev=step(a,-1), next=step(b,1);
    const from=prev ? (prev.s+p.s)/2 : a.s, to=next ? (next.s+p.s)/2 : b.s;
    return rate(lines[a.i]!,a.k,lines[b.i]!,b.k,to-from);
  }
  function at(i:number,k:number) {
    const p={i,k,s:0};
    if (!cut(i,k)) return measured(p);
    const a=step(p,-1), b=step(p,1);
    return a && b && b.s>a.s ? (measured(a)*b.s-measured(b)*a.s)/(b.s-a.s) : measured(p);
  }
  return lines.map((line,i)=>{
    const left=joints[i],right=joints[index(i+1)];
    if (!line || !left && !right) return line;
    // Only the two neighbouring measurements can change, plus the cut itself.
    const turn=line.turn.slice(), last=turn.length-1;
    if (left) for (let k=0;k<=Math.min(last,left.cut ? 2 : 1);k++) turn[k]=at(i,k);
    if (right) for (let k=last;k>=Math.max(0,last-(right.cut ? 2 : 1));k--) turn[k]=at(i,k);
    return {...line,turn};
  });
}
