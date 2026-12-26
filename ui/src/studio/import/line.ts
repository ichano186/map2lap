import {distance, minus, mix, mul, norm, plus, unit, type Vec} from "../curves";
import {gridBytes,roadBudget} from "../roadBuffers";

/** Metres between two rows of an opened road, and of straight on either side that a rounded corner may use. */
const STEP=2, ROUND=8;
/** Rows lie at least this far apart, in metres. Over a few centimetres the millimetres of a height would already be a slope. */
const APART=.5;
/** Heights are smoothed over about this many metres to either side: the road surface has a triangle every few metres. */
const CALM=2.5;

/** The mapped line of a road with its corners rounded, a point every two metres. The map draws bends as short straights with corners
 * of some degrees between them. A curve through all points would swing metres beside a long straight, so the straights stay and only
 * the corners give way: 30 cm at one of 8 degrees. On a lap the last point repeats the first. Pure. */
export function roundLine(points:Vec[],closed:boolean):Vec[] {
  const p=points.filter((v,i)=>!i || distance(v,points[i-1])>.01), n=p.length, line:Vec[]=[];
  if (closed && n>1 && distance(p[0],p[n-1])<=.01) p.pop();
  if (p.length<2) return p;
  const add=(v:Vec)=>{ if (!line.length || distance(line.at(-1)!,v)>=APART) line.push(v); };
  /** The last point has its fixed place. One just before it gives way. */
  const finish=(v:Vec)=>{
    while (line.length>1 && distance(line.at(-1)!,v)<APART) line.pop();
    line.push(v);
    return line;
  };
  const straight=(to:Vec)=>{
    const from=line.at(-1)!, count=Math.max(1,Math.ceil(distance(from,to)/STEP));
    for (let i=1;i<=count;i++) add(i===count ? to : mix(from,to,i/count));
  };
  /** Both ends of the curve at a corner, and the curve from one share of it to another. */
  const corner=(i:number)=>{
    const m=p.length, at=p[i%m], before=minus(at,p[(i-1+m)%m]), after=minus(p[(i+1)%m],at);
    const arm=Math.min(ROUND,norm(before)/2,norm(after)/2), a=minus(at,mul(unit(before),arm)), b=plus(at,mul(unit(after),arm));
    const turn=Math.abs(Math.atan2(before.x*after.y-before.y*after.x,before.x*after.x+before.y*after.y))*180/Math.PI;
    const place=(t:number)=>mix(mix(a,at,t),mix(at,b,t),t);
    return {a,round(from:number,to:number) {
      const count=Math.max(1,Math.ceil(Math.max(2*arm/STEP,turn/8)*(to-from)));
      for (let k=1;k<=count;k++) add(place(from+(to-from)*k/count));
    },place};
  };
  if (!closed) {
    add(p[0]);
    for (let i=1;i<p.length-1;i++) { const c=corner(i); straight(c.a); c.round(0,1); }
    straight(p.at(-1)!);
    return finish(p.at(-1)!);
  }
  const start=corner(0);
  add(start.place(.5));
  start.round(.5,1);
  for (let i=1;i<p.length;i++) { const c=corner(i); straight(c.a); c.round(0,1); }
  straight(start.a);
  start.round(0,.5);
  return finish({...line[0]});
}

/** The points of a saved route (data/map2lap_route.txt), without the place on earth in its first row. Pure. */
export function routeOf(text:string):Vec[] {
  return text.split("\n").filter(l=>l && !l.startsWith("anchor")).map(l=>l.trim().split(/\s+/).map(Number))
    .filter(([x,y])=>Number.isFinite(x) && Number.isFinite(y)).map(([x,y])=>({x,y}));
}

/** M2_GRID records road centres from the gate backwards. Only include the part before the route
 * in driving direction, keeping the last measured centre as the end of the run-up. Pure. */
export function withRunUp(route:Vec[],places:readonly Vec[]):Vec[] {
  const [a,b]=route, back=b && unit(minus(a,b));
  const first=back ? places.findIndex(p=>{ const d=minus(p,a); return d.x*back.x+d.y*back.y>APART; }) : -1;
  return first<0 ? route : [...places.slice(first).reverse().map(({x,y})=>({x,y})),...route];
}

/** How far along a line each of its points lies, in metres. Pure. */
export function distances(line:Vec[]):number[] {
  let s=0;
  return line.map((p,i)=>s+=i ? distance(line[i-1],p) : 0);
}

/** Sample the saved polyline without moving a mapped point. One metre resolves the finer terrain grid.
 * The first place of a lap is repeated at its very end. Pure. */
export function surveyLine(points:Vec[],closed:boolean,memoryGb?:number):Vec[] {
  const line:Vec[]=[];
  if (!points.length) return line;
  // A route may contain just two distant coordinates. Count every intermediate
  // station before allocating the points or sampling any driving triangles.
  const at=(i:number)=>closed && i===points.length-1 ? points[0] : points[i];
  let rows=1;
  for (let i=1;i<points.length;i++) rows+=Math.ceil(distance(points[i-1],at(i)));
  roadBudget(memoryGb)(gridBytes(rows));
  line.push(points[0]);
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], b=at(i);
    const count=Math.ceil(distance(a,b));
    for (let j=1;j<=count;j++) line.push(j===count ? b : mix(a,b,j/count));
  }
  return line;
}

/** Keep every measured value and interpolate only missing samples, by distance along the route. Pure. */
export function fillGaps(heights:number[],s:number[]):number[]|null {
  const known=heights.flatMap((h,i)=>Number.isFinite(h) ? [i] : []);
  if (!known.length) return null;
  let k=0;
  return heights.map((h,i)=>{
    if (Number.isFinite(h)) return h;
    while (k<known.length-1 && known[k+1]<i) k++;
    const a=known[k], b=known[Math.min(k+1,known.length-1)];
    return i<=a || a===b ? heights[a] : i>=b ? heights[b] : heights[a]+(heights[b]-heights[a])*(s[i]-s[a])/(s[b]-s[a]);
  });
}

/** Heights along a line, with unknown ones filled in and the steps between two triangles of the road surface smoothed over a few
 * metres. s: the distance of every point along the line, which may be uneven. An even slope stays as it is, up to both ends.
 * Null where no height is known. Pure. */
export function calmHeights(heights:number[],s:number[],closed:boolean):number[]|null {
  const full=fillGaps(heights,s), n=heights.length;
  if (!full) return null;
  // The last point of a lap is its first one again, one round later.
  const loop=n-1, around=closed && loop>8;
  return full.map((own,i)=>{
    // A line through the neighbours, the near ones counting most. An average would pull the height towards the side with more rows.
    let w=0, x=0, y=0, xx=0, xy=0;
    const take=(j:number)=>{
      const turn=around ? Math.floor(j/loop) : 0, at=j-turn*loop;
      if (at<0 || at>=n) return false;
      const d=s[at]+turn*s[loop]-s[i];
      if (Math.abs(d)>3*CALM) return false;
      const share=Math.exp(-d*d/(2*CALM*CALM)), h=full[at]-own;
      w+=share; x+=share*d; y+=share*h; xx+=share*d*d; xy+=share*d*h;
      return true;
    };
    take(i);
    for (let j=i-1;take(j);j--);
    for (let j=i+1;take(j);j++);
    const spread=w*xx-x*x;
    return own+(spread>1e-9 ? (xx*y-x*xy)/spread : 0);
  });
}
