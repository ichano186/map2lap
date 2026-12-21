import {memo} from "react";
import type {ProjectedHeights} from "../editor/scene/studioPreview";
import {clamp, curveAt, distance, mul, right, sectionAt, type Vec} from "./curves";
import type {Camera, Size} from "./drawing";
import {heightBands, heightColour, heightText, type HeightRange} from "./heightMap";
import {crossSection} from "./layout";
import type {Ribbon} from "./road";
import type {Studio} from "./useStudio";
import styles from "./PlanHeights.module.css";

/** Keep the colour layer inert so drawing, moving and splitting still hit the editable road below. */
export const HeightBands = memo(function HeightBands({surface,range}: {surface:Ribbon; range:HeightRange}) {
  return <g className={styles.bands} data-testid="studio-height-bands">
    {heightBands(surface,range).map(({path,fraction})=><path key={fraction} d={path}
      style={{color:heightColour(fraction)}} vectorEffect="non-scaling-stroke"/>)}
  </g>;
});

type Kind = "low" | "high" | "readout";
interface Box {pos:Vec; width:number}
interface Label extends Box {kind:Kind; anchor:Vec; text:string}

function overlaps(a: Box,b: Box) {
  return Math.abs(a.pos.x-b.pos.x)<(a.width+b.width)/2+4 && Math.abs(a.pos.y-b.pos.y)<27;
}

function labelText(model:Studio,kind:Kind,s:number) {
  const {height,grade} = model.elevation.at(s);
  const percent = Number((100*grade).toFixed(1));
  const text = kind==="readout" ? heightText(height)+"  ·  "+(percent>0 ? "+" : "")+percent.toFixed(1)+"%" : heightText(height);
  const width = Math.ceil(text.length*7.3)+(kind==="readout" ? 16 : 33);
  return {text,width};
}

/** Place a label along the road normal, switching sides near controls, neighbours and viewport edges. Pure. */
function labelAt(model:Studio,camera:Camera,size:Size,kind:Kind,s:number,labels:Label[]) {
  const {road,plan} = model;
  const {i,t,position} = sectionAt(road,s);
  const x = (position.x-camera.x)*camera.zoom+size.width/2, y = (position.y-camera.y)*camera.zoom+size.height/2;
  if (x<0 || y<0 || x>size.width || y>size.height) return;
  const {text,width} = labelText(model,kind,s);
  const normal = right(curveAt(road.sections[i],t).direction);
  const above = normal.y>0 ? mul(normal,-1) : normal;
  const first = kind==="low" ? mul(above,-1) : above;
  // The permanent Start and Finish captions occupy the space just above the endpoint dots.
  const ends = model.closed ? [plan.nodes[0]] : [plan.nodes[0],plan.nodes.at(-1)!];
  const names = ends.map(n=>({width:42,pos:{
    x:(n.x-camera.x)*camera.zoom+size.width/2,
    y:(n.y-camera.y)*camera.zoom+size.height/2-18,
  }}));
  const radius = Math.max(8,crossSection(plan,i,t).width*camera.zoom/2);
  const reach = radius+22+Math.abs(first.x)*width/2;
  let best: Label | undefined, cost = Infinity;
  for (const dir of [first,mul(first,-1)]) {
    const target = {x:x+dir.x*reach,y:y+dir.y*reach};
    const pos = {x:clamp(target.x,width/2+6,size.width-width/2-6),y:clamp(target.y,67,size.height-65)};
    const label = {kind,anchor:{x,y},pos,text,width};
    const blocked = names.some(l=>overlaps(label,l)) || labels.some(l=>overlaps(label,l));
    const penalty = distance(pos,target)+(blocked ? size.width : 0);
    if (penalty<cost) { best=label;cost=penalty; }
  }
  const chosen = best;
  if (chosen && !labels.some(l=>overlaps(chosen,l))) labels.push(chosen);
}

export function HeightLabels({model,camera,size}:{model:Studio; camera:Camera; size:Size}) {
  const {heightScale,location,road} = model;
  if (model.preview3D || !model.showHeights || !road.length) return null;
  const labels:Label[] = [];
  if (location!==null) labelAt(model,camera,size,"readout",location,labels);
  if (heightScale) {
    for (const kind of ["high","low"] as const) {
      const {s} = heightScale[kind];
      if (location!==null && Math.abs(location-s)*camera.zoom<36) continue;
      labelAt(model,camera,size,kind,s,labels);
    }
  }
  return <Tags labels={labels}/>;
}

export function PreviewHeights({model,screen}: {model:Studio; screen:ProjectedHeights|null}) {
  if (!model.showHeights || !screen || !screen.width || !screen.height) return null;
  const labels:Label[]=[];
  for (const kind of ["readout","high","low"] as const) {
    const anchor = screen[kind];
    const s = kind==="readout" ? model.location ?? model.pointStation : model.heightScale?.[kind].s;
    if (!anchor || s==null || labels.some(l=>distance(l.anchor,anchor)<18)) continue;
    const {text,width} = labelText(model,kind,s);
    const x = clamp(anchor.x,width/2+6,screen.width-width/2-6);
    const dy = kind==="low" ? 36 : -36;
    for (const y of [anchor.y+dy,anchor.y-dy]) {
      const label = {kind,anchor,pos:{x,y},text,width};
      if (y<64 || y>screen.height-58 || labels.some(l=>overlaps(label,l))) continue;
      labels.push(label);
      break;
    }
  }
  return <svg className={styles.projected}><Tags labels={labels}/></svg>;
}

function Tags({labels}:{labels:Label[]}) {
  return <g className={styles.labels}>
    {labels.map(({kind,anchor,pos,width,text})=><g key={kind} data-kind={kind}>
      <line x1={anchor.x} x2={pos.x} y1={anchor.y} y2={pos.y}/>
      <circle cx={anchor.x} cy={anchor.y} r={3.5}/>
      <g transform={"translate("+pos.x+" "+pos.y+")"} data-testid={"studio-height-"+kind}>
        <rect x={-width/2} y={-11} width={width} height={22} rx={6}/>
        {kind!=="readout" && <path transform={"translate("+(11-width/2)+" 0)"} d={kind==="high" ? "M-4 3L0 -3 4 3Z" : "M-4 -3L0 3 4 -3Z"}/>}
        <text x={kind==="readout" ? 0 : 7} y={4} textAnchor="middle">{text}</text>
      </g>
    </g>)}
  </g>;
}
