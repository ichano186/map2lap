import {clamp,dot,minus,right,type Route} from "../curves";
import type {GridGate,GridPlaces,GridPose,GridPrint} from "../grid";
import {trace,type Layout} from "../layout";
import {profile,type Elevation} from "../profile";
import {framesOf,GAP,GRID,SLOTS} from "../startPit";
import {STRIDE,type Kn5Point} from "./kn5Read";
import type {RoadMesh} from "./measuredRoad";
import type {Palette} from "./roadWriter";

type Node=Pick<Kn5Point,"name"|"matrix">;
type Frame=ReturnType<ReturnType<typeof framesOf>>;

/** Intersect the direction plane of a car or timing gate with the centre line. A split
 * can extend much farther to one side. Prefer a crossing inside its reach and at its
 * height. At an open end the remaining distance stays in the relative placement. Pure. */
function station(road:Route,level:Elevation,a:number[],b=a) {
  const x=(a[12]+b[12])/2,y=(a[14]+b[14])/2,h=(a[13]+b[13])/2;
  const reach=Math.hypot(a[12]-x,a[14]-y);
  let nearest=Infinity,s=0;
  for (const {samples} of road.sections) for (let k=1;k<samples.length;k++) {
    const p=samples[k-1],q=samples[k],dx=q.x-p.x,dy=q.y-p.y;
    const den=dx*a[8]+dy*a[10];
    if (den<=0) continue;
    const t=clamp(((x-p.x)*a[8]+(y-p.y)*a[10])/den,0,1), at=p.s+t*(q.s-p.s);
    const u=p.x+t*dx-x,v=p.y+t*dy-y,along=u*a[8]+v*a[10];
    const side=Math.max(0,Math.abs(u*a[10]-v*a[8])-reach), d=along*along+side*side;
    if (d>=nearest) continue;
    const diff=d+(level.at(at).height-h)**2;
    if (diff<nearest) {nearest=diff;s=at;}
  }
  return s;
}

function relative(f:Frame,m:number[]):GridPose {
  const origin=f.at(0),delta=minus({x:m[12],y:m[14]},origin),side=right(f.direction);
  const out=dot(delta,side),along=dot(delta,f.direction);
  const forward={x:m[8],y:m[10]};
  return {offset:out/(2*f.half),along,lift:m[13]-f.at(out,along).h,
    turn:Math.atan2(dot(forward,side),dot(forward,f.direction))};
}

/** Separate the paint from the movable gantry and measure it in the local road frame. */
function prints(places:GridPlaces,frame:ReturnType<typeof framesOf>,length:number,meshes:readonly RoadMesh[],palette:Palette) {
  const result:GridPrint[]=[];
  for (const {source,shown,vertices:v,indices} of meshes) {
    const match=/^nocol_(?:grid_(\d+)|gate_band_(start|finish|circuit))(?:_|$)/.exec(source.name);
    if (!match || shown===false || !indices.length) continue;
    const owner=match[1]!==undefined ? +match[1] : match[2]==="finish" ? "finish" : "start";
    const car=typeof owner==="number" ? places.cars[owner] : undefined;
    if (typeof owner==="number" && !car || owner==="finish" && !places.finish) continue;
    const f=frame(owner==="finish" ? length-places.finish!.at : places.start.at-(car?.back ?? 0));
    const centre=f.at(0),side=right(f.direction),vertices:number[]=[];
    for (let k=0;k<v.length;k+=STRIDE/4) {
      const local=minus({x:v[k],y:v[k+2]},centre),out=dot(side,local),along=dot(f.direction,local);
      vertices.push(car ? out-car.offset*2*f.half : out/(2*f.half),along,v[k+1]-f.at(out,along).h,v[k+6],v[k+7]);
    }
    result.push({owner,material:palette.material(source.material),vertices,indices:Array.from(indices)});
  }
  return result.length ? result : undefined;
}

/** The actual race places and time lines are independent of extra points guiding the
 * approach through a bend. Store only road-relative metres, fractions and angles. Pure. */
export function withGrid(plan:Layout,points:readonly Node[],meshes:readonly RoadMesh[]=[],palette?:Palette):Layout {
  const rows=points.filter(p=>/^AC_START_\d+$/.test(p.name)).sort((a,b)=>+a.name.slice(9)- +b.name.slice(9));
  if (!rows.length || rows.length>SLOTS[1] || rows.some((p,i)=>p.name!=="AC_START_"+i)) return plan;
  const nodes=new Map(points.map(p=>[p.name,p.matrix])), road=trace(plan),level=profile(plan,road);
  if (!road.length) return plan;
  const frame=framesOf(plan,road,level),{length}=road;
  function gate(name:string):GridGate|undefined {
    const a=nodes.get(name+"_L"), b=nodes.get(name+"_R");
    if (!a || !b) return;
    const at=station(road,level,a,b),f=frame(at);
    return {at,left:relative(f,a),right:relative(f,b)};
  }
  const start=gate(plan.closed ? "AC_TIME_0" : "AC_AB_START"), end=!plan.closed && gate("AC_AB_FINISH");
  if (!start || !plan.closed && !end) return plan;
  const slot=(m:number[])=>{
    const s=station(road,level,m), back=start.at-s;
    return {back:plan.closed && back<0 ? back+length : back,...relative(frame(s),m)};
  };
  const cars=rows.map(({matrix})=>slot(matrix)),single=nodes.get("AC_HOTLAP_START_0");
  const columns=cars.some(c=>c.offset<0) && cars.some(c=>c.offset>0) ? 2 : 1;
  const gaps=cars.slice(1).map((car,i)=>(car.back-cars[i].back)*columns).sort((a,b)=>a-b);
  const gap=clamp(gaps[gaps.length>>1] ?? GRID.gap,...GAP);
  const splits=[gate("AC_TIME_1"),gate("AC_TIME_2")].flatMap(g=>g ? [{...g,at:g.at/length}] : []);
  const places:GridPlaces={start,...end && {finish:{...end,at:length-end.at}},splits,cars,...single && {solo:slot(single)}};
  if (palette) places.prints=prints(places,frame,length,meshes,palette);
  return {...plan,grid:{slots:cars.length,gap,columns,places}};
}
