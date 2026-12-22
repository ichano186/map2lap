import {memo, useEffect, useEffectEvent, useRef, useState} from "react";
import {ErrorBoundary} from "../components/ErrorBoundary";
import {StudioPreview} from "./StudioPreview";
import {curveAt, handlePair, point, sectionAt, type Section, type Vec} from "./curves";
import {drawStroke, fitCamera, tickStep, zoomAt, type Size} from "./drawing";
import {stretch} from "./cut";
import {cornerOf, trace, type Layout} from "./layout";
import {MAX_NODES} from "./project";
import {EdgeBands, EdgeGrips} from "./EdgeBands";
import {HeightBands, HeightLabels} from "./PlanHeights";
import type {Ribbon} from "./road";
import {Icon} from "./StudioIcons";
import {useCameraKeys} from "./useCameraKeys";
import {pixel, usePlanGesture} from "./usePlanGesture";
import {metres, useSize, type Studio} from "./useStudio";
import styles from "./PlanView.module.css";

const coords = (p: Vec) => p.x.toFixed(3)+","+p.y.toFixed(3);
const place = (p: Vec, zoom: number) => "translate("+p.x+" "+p.y+") scale("+1/zoom+")";

const RoadSection = memo(function RoadSection({part, strip, index, active, zoom, width}: {
  part: Section; strip: Ribbon["parts"][number]; index: number; active: boolean; zoom: number; width:number;
}) {
  const centre = part.samples.map(coords).join(" ");
  const left = strip.rows.map(row => coords(row.left)).join(" ");
  const edge = strip.rows.map(row => coords(row.right)).reverse().join(" ");
  const heading = curveAt(part,.5).direction;
  const angle = Math.atan2(heading.y,heading.x)*180/Math.PI;
  return <g className={styles.part} data-active={active || undefined} data-warning={strip.tooTight || undefined}>
    <polygon points={left+" "+edge} data-section={index} className={styles.asphalt}/>
    <path d={"M"+left+"M"+edge} className={styles.edges} vectorEffect="non-scaling-stroke"/>
    <polyline points={centre} className={styles.centre} vectorEffect="non-scaling-stroke"/>
    {part.length*zoom > 65 && <path transform={place(point(part,.5),zoom)+" rotate("+angle+")"}
      d="M-5 -4 5 0 -5 4 -3 0Z" className={styles.arrow}/>}
    <polyline data-testid="studio-section" data-section={index} points={centre} className={styles.target}
      strokeWidth={Math.max(20/zoom,width)}/>
  </g>;
});

function Sketch({plan,ink,zoom,smoothing}: {plan:Layout; ink:Vec[]; zoom:number; smoothing:number}) {
  const draft = drawStroke(plan,ink,zoom,smoothing);
  const added = draft.nodes.length<=MAX_NODES ? draft.nodes.slice(plan.nodes.length) : [];
  const parts = added.length ? trace(draft).sections.slice(Math.max(0,plan.nodes.length-1)) : [];
  return <g className={styles.ink}>
    <polyline points={ink.map(coords).join(" ")} vectorEffect="non-scaling-stroke"/>
    <path d={parts.map(p=>"M"+p.samples.map(coords).join(" ")).join("")} vectorEffect="non-scaling-stroke"/>
    {added.map(p=><circle key={p.id} data-testid="studio-sketch-node" r={4/zoom} cx={p.x} cy={p.y} vectorEffect="non-scaling-stroke"/>)}
  </g>;
}

function Handles({model,zoom}: {model:Studio; zoom:number}) {
  const part = model.road.sections[model.section];
  if (!part || model.plan.nodes[model.section].curve.kind !== "bezier") return null;
  const controls = handlePair(part);
  return controls && <g className={styles.arms}>
    <path d={"M"+coords(part.a)+"L"+coords(controls[0])+"M"+coords(part.b)+"L"+coords(controls[1])} vectorEffect="non-scaling-stroke"/>
    {controls.map((p,i) => <g key={i} transform={place(p,zoom)}>
      <rect x={-5} y={-5} width={10} height={10} rx={2}/>
      <circle r={10} data-testid="studio-handle" data-handle={i ? "in" : "out"} className={styles.hit}/>
    </g>)}
  </g>;
}

function Points({model,zoom}: {model:Studio; zoom:number}) {
  const {plan,closed,selectedNode,issues} = model;
  return plan.nodes.map((node,i) => {
    const corner = cornerOf(plan,i);
    if (corner >= 0 && corner !== i) return null;
    const at = node.curve.kind === "corner" && corner === i ? node.curve.at : node;
    const first = i === 0, last = !closed && !first && i === plan.nodes.length-1;
    const label = first ? "Start" : last ? "Finish" : null;
    return <g key={node.id} transform={place(at,zoom)} className={styles.node} data-end={label}
      data-warning={issues.some(p=>p.kind==="kink" && p.point===i) || undefined}>
      {selectedNode === i && <circle className={styles.halo} r={11}/>}
      {corner === i ? <rect className={styles.anchor} x={-5} y={-5} width={10} height={10}/>
        : <circle className={styles.anchor} r={label ? 6.5 : 5}/>}
      {label && <text x={0} y={-14} textAnchor="middle">{label}</text>}
      <circle r={10} data-testid="studio-point" data-node={i} className={styles.hit}/>
    </g>;
  });
}

/** The marks of the Cut tool and the road between them. */
function CutMarks({model,zoom}: {model:Studio; zoom:number}) {
  const {plan,road,marks} = model;
  if (!marks.length) return null;
  const between = marks.length===2 ? stretch(plan,road,marks[0],marks[1]).points : [];
  return <g className={styles.cut} data-testid="studio-cut">
    <polyline points={between.map(coords).join(" ")} strokeWidth={Math.max(plan.width,6/zoom)}/>
    {marks.map((spot,i)=><circle key={i} transform={place(point(road.sections[spot.section],spot.t),zoom)} r={6}/>)}
  </g>;
}

function Canvas({model,size}: {model: Studio; size: Size}) {
  const [camera,move] = useState(()=> fitCamera(model.road,model.plan.nodes,size));
  const {zoom} = camera, cx = size.width/2, cy = size.height/2;
  const tx = cx-camera.x*zoom, ty = cy-camera.y*zoom;
  const gestures = usePlanGesture(model,camera,size,move);
  useCameraKeys(model.active && !model.preview3D,model.controls.fly,(x,y)=>{
    if (gestures.current.current) return;
    move(c=>({x:c.x+x*size.height/c.zoom,y:c.y+y*size.height/c.zoom,zoom:c.zoom}));
  });
  const svg = useRef<SVGSVGElement>(null);
  const wheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault();
    if (gestures.current.current) return;
    const dy = e.deltaY*(e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
    move(zoomAt(camera,pixel(e,svg.current!),size,Math.exp(-dy*.0016)));
  });
  useEffect(() => {
    const area = svg.current!;
    const handler = (e: WheelEvent) => wheel(e);
    area.addEventListener("wheel",handler,{passive:false});
    return () => area.removeEventListener("wheel",handler);
  },[]);

  const {plan,road,surface,tool,section,location,heightScale,showHeights} = model;
  const ruler = tickStep(95/zoom), spacing = ruler*zoom/5;
  const marker = location !== null && road.sections.length ? sectionAt(road,location).position : null;
  const zoomBy = (factor:number) => move(zoomAt(camera,{x:cx,y:cy},size,factor));
  return <>
    {(model.preview3D || model.showTerrain) && <ErrorBoundary message="Preview unavailable">
      <StudioPreview model={model} planCamera={model.preview3D ? null : camera}/>
    </ErrorBoundary>}
    <div className={styles.overlay} hidden={model.preview3D}>
    <svg ref={svg} className={styles.canvas} data-testid="studio-plan" data-tool={tool} data-move={model.moveMode}
      data-elevation={showHeights && !!heightScale} data-thin={plan.width*zoom<6}
      aria-label="Layout plan" {...gestures.events}>
      <defs>
        <pattern id="studio-dots" width={spacing} height={spacing} patternUnits="userSpaceOnUse" x={tx-spacing/2} y={ty-spacing/2}>
          <circle cx={spacing/2} cy={spacing/2} r={1} className={styles.dot}/>
        </pattern>
        <pattern id="studio-grid" width={spacing*5} height={spacing*5} patternUnits="userSpaceOnUse" x={tx} y={ty}>
          <path d={"M0 "+spacing*5+"V0H"+spacing*5} className={styles.grid}/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#studio-grid)"/>
      <rect width="100%" height="100%" fill="url(#studio-dots)"/>
      <path d="M-7 0H7 M0 -7V7" transform={"translate("+tx+" "+ty+")"} className={styles.origin}/>
      <g transform={"translate("+tx+" "+ty+") scale("+zoom+")"}>
        {!model.preview3D && showHeights && heightScale && <HeightBands surface={surface} range={heightScale}/>}
        <EdgeBands strips={model.strips}/>
        {road.sections.map((part,i) => <RoadSection key={plan.nodes[i].id} part={part} strip={surface.parts[i]}
          index={i} active={i===section} zoom={zoom} width={plan.width}/>)}
        {(tool==="select" || tool==="points") && <EdgeGrips strips={model.strips} zoom={zoom}/>}
        {gestures.ink.length>0 && <Sketch plan={plan} ink={gestures.ink} zoom={zoom} smoothing={model.smoothing}/>}
        <CutMarks model={model} zoom={zoom}/>
        <Handles model={model} zoom={zoom}/>
        <Points model={model} zoom={zoom}/>
        {marker && <circle data-testid="studio-location" transform={place(marker,zoom)} className={styles.cursor} r={5}/>}
      </g>
      <HeightLabels model={model} camera={camera} size={size}/>
    </svg>
    {!plan.nodes.length && !gestures.ink.length && <div className={styles.empty}>
      {tool === "freehand" ? "Drag to sketch your track" : tool === "points" ? "Click to place the start" : "Choose Points or Freehand to draw"}
    </div>}
    <div className={styles.scale} style={{width:ruler*zoom}}>{metres(ruler)}</div>
    <div role="group" aria-label="Plan navigation" className={styles.controls}>
      <button title="Pan (WASD or middle drag)" aria-label="Pan" aria-pressed={tool==="pan"}
        onClick={()=>model.setTool(tool==="pan" ? "select" : "pan")}><Icon name="pan"/></button>
      <button title="Zoom out" aria-label="Zoom out" onClick={()=>zoomBy(1/1.35)}><Icon name="minus"/></button>
      <button title="Zoom in" aria-label="Zoom in" onClick={()=>zoomBy(1.35)}><Icon name="plus"/></button>
      <button title="Fit layout (F)" aria-label="Fit layout" onClick={model.fitView}><Icon name="fit"/></button>
    </div>
    </div>
  </>;
}

export function PlanView({model}: {model:Studio}) {
  const host = useRef<HTMLDivElement>(null);
  const size = useSize(host);
  return <div ref={host} className={styles.view}>
    {size.width>0 && <Canvas key={model.fit} model={model} size={size}/>}
  </div>;
}
