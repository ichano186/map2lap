import {heightText} from "./heightMap";
import {useEffect, useRef, useState, type PointerEvent} from "react";
import {clamp, sectionAt, type Vec} from "./curves";
import {tickStep} from "./drawing";
import {flatten, GRADE, GRADE_START, holdClimb, holdLevel, isSteep, moveHeights, over} from "./grades";
import type {Layout} from "./layout";
import {dropLevel, setLevel, type HeightKey} from "./profile";
import {NumberBox} from "./StudioFields";
import {Icon} from "./StudioIcons";
import {pixel} from "./usePlanGesture";
import {metres, useSize, type Studio} from "./useStudio";
import styles from "./ElevationView.module.css";

type Drag = {id:number; base:Layout; start:Vec; key?:HeightKey; distance:number};
type ChartEvent = PointerEvent<SVGSVGElement>;

/** A drawing starts at 0 m, so its chart keeps that line. A real road at 800 m would look flat there: it gets its own heights. */
function range(keys: HeightKey[],real=false) {
  const values = keys.map(k=>k.h);
  const bottom = Math.min(...values), top = Math.max(...values);
  const low = real ? bottom-6 : Math.min(-12,bottom), high = real ? top+6 : Math.max(12,top);
  const step = tickStep((high-low)/4);
  return {min:Math.floor(low/step)*step, max:Math.ceil(high/step)*step, step};
}

/** whole: a drag moves the whole curve instead of one mark. */
function Chart({model,whole}: {model: Studio; whole:boolean}) {
  const host = useRef<HTMLDivElement>(null);
  const {width,height} = useSize(host);
  const {plan,road,elevation,change,select,setCursor,level,section} = model;
  const cursor = model.location ?? model.pointStation;
  const {keys} = elevation;
  const scale = model.showHeights ? model.heightScale : null;
  const drag = useRef<Drag | null>(null);
  const [frozen,setFrozen] = useState<ReturnType<typeof range> | null>(null);
  const {min,max,step} = frozen ?? range(elevation.extremes,!!model.land);
  const left = width>380 ? 54 : 38, top = 10;
  const w = Math.max(1,width-left-25), h = Math.max(1,height-top-26);
  const x = (s:number) => left + w*s/(road.length||1);
  const y = (v:number) => top + h*(max-v)/(max-min);
  const toS = (p:Vec) => clamp((p.x-left)/w,0,1)*road.length;
  const selected = (key:HeightKey) => key.node===level?.node && key.t===level.t;

  /** Raise the whole curve. The first or last point of a route gives all of it a steady climb, while the other end stays. */
  const pull = ({base,start,key}:Drag, p:Vec, finish:boolean) => {
    const by = Math.round((start.y-p.y)*(max-min)/h*10)/10, end = model.closed ? null : key?.s===0 ? "start" : key?.s===road.length ? "end" : null;
    if (finish) { drag.current=null; setFrozen(null); }
    if (!by) { change(base,!finish); return; }
    const held = end ? holdClimb(base,road,0,by,end==="start") : by;
    change(moveHeights(base,road,end==="end" ? 0 : held,end==="start" ? 0 : held),!finish);
  };
  const update = (e: ChartEvent, finish=false) => {
    if (!road.length) return;
    const g = drag.current, p = pixel(e,e.currentTarget);
    if (!g) { setCursor(toS(p)); return; }
    if (g.id!==e.pointerId) return;
    if (whole) { pull(g,p,finish); return; }
    const {key,base,start} = g;
    const fixed = key && (key.s===0 || key.s===road.length);
    const s = fixed ? key.s : clamp(g.distance + (p.x-start.x)*road.length/w,0,road.length);
    const v = key ? key.h + (start.y-p.y)*(max-min)/h : max-(p.y-top)*(max-min)/h;
    const height = key && p.y===start.y ? key.h : clamp(Math.round(v*10)/10,-10000,10000);
    setCursor(s);
    if (finish) { drag.current=null; setFrozen(null); }
    if (key && key.h===height && s===key.s) {
      change(base,!finish);
      select({level:key});
      return;
    }
    const {i,t} = key && s===key.s ? {i:base.nodes.findIndex(n=>n.id===key.node),t:key.t} : sectionAt(road,s);
    const held = holdLevel(base,road,base.maxGrade,{i,t,h:height},key);
    const draft = setLevel(key ? dropLevel(base,key) : base,i,t,held);
    if (change(draft,!finish)) select({level:draft.levels.at(-1)!});
  };
  const begin = (e: ChartEvent) => {
    if (e.button!==0 || !road.length || drag.current) return;
    const start = pixel(e,e.currentTarget);
    const key = keys[Number((e.target as SVGElement).dataset.key)];
    drag.current = {id:e.pointerId,base:plan,start,key,distance:key?.s ?? toS(start)};
    e.currentTarget.setPointerCapture(e.pointerId);
    setFrozen({min,max,step});
    if (whole) select(null);
    update(e);
  };
  const cancel = () => {
    if (!drag.current) return;
    drag.current=null;
    setFrozen(null);
    model.cancel();
    select(null);
  };
  useEffect(() => {
    const interrupt = (e:KeyboardEvent) => {
      if (drag.current && e.key==="Escape") { drag.current=null; setFrozen(null); }
    };
    window.addEventListener("keydown",interrupt);
    return () => window.removeEventListener("keydown",interrupt);
  },[]);

  const steps = Math.ceil(w/3);
  const distances = Array.from({length:steps+1},(_,i)=>road.length*i/steps);
  const line = road.length ? [...distances,...elevation.stations].sort((a,b)=>a-b).map(s=>{
    const {height:v,grade} = elevation.at(s);
    return {at:x(s).toFixed(2)+","+y(v).toFixed(2),steep:over(grade,plan.maxGrade)};
  }) : [];
  const path = line.map(({at},i)=>(i ? "L" : "M")+at).join("");
  const tooSteep = line.map(({at,steep},i)=>i && (steep || line[i-1].steep) ? "M"+line[i-1].at+"L"+at : "").join("");
  const tick = tickStep(road.length/Math.max(1,w/105));
  const rows = Array.from({length:Math.round((max-min)/step)+1},(_,i)=>min+i*step);
  const columns = Array.from({length:Math.ceil(road.length/tick)},(_,i)=>i*tick);
  const part = road.sections[section];
  return <div ref={host} className={styles.chart}>
    <svg data-testid="studio-elevation" aria-label="Elevation profile" className={styles.graph}
      data-enabled={!!road.length} data-whole={whole || undefined} onPointerDown={begin} onPointerMove={e=>update(e)} onPointerUp={e=>update(e,true)}
      onLostPointerCapture={cancel} onPointerCancel={cancel} onPointerLeave={()=>setCursor(null)}
      onContextMenu={e=>{
        e.preventDefault();
        const key = keys[Number((e.target as SVGElement).dataset.key)];
        if (key) {change(dropLevel(plan,key));select(null);}
      }}>
      <defs>
        <linearGradient id="studio-elevation-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity={.3}/>
          <stop offset="1" stopColor="var(--accent)" stopOpacity={.035}/>
        </linearGradient>
        {scale && <linearGradient id="studio-height-profile" gradientUnits="userSpaceOnUse"
          x1={0} x2={0} y1={y(scale.low.h)} y2={y(scale.high.h)}>
          <stop offset="0" stopColor="var(--height-low)"/>
          <stop offset=".5" stopColor="var(--height-mid)"/>
          <stop offset="1" stopColor="var(--height-high)"/>
        </linearGradient>}
      </defs>
      {model.missing.map(i=>road.sections[i]).map(({s,length})=><rect key={s} className={styles.gap} data-testid="studio-elevation-gap"
        x={x(s)} y={top} width={x(length)-left} height={h}/>)}
      {part && <rect className={styles.span} x={x(part.s)} y={top} width={x(part.length)-left} height={h}/>}
      {rows.map(v=><g key={v} className={styles.tick}>
        <line x1={left} y1={y(v)} x2={left+w} y2={y(v)} opacity={v===0 ? 1 : .46}/>
        <text x={left-12} y={y(v)+4} textAnchor="end">{v}</text>
      </g>)}
      {columns.map(s=><g key={s} className={styles.tick}>
        <line x1={x(s)} y1={top} x2={x(s)} y2={top+h} opacity={.5}/>
        {x(s)<left+w-52 && <text x={x(s)} y={top+h+19} textAnchor="middle">{metres(s)}</text>}
      </g>)}
      {path && <>
        <text className={styles.end} x={left+w} y={top+h+19} textAnchor="end">{metres(road.length)}</text>
        <path d={path+"V"+(top+h)+"H"+left+"Z"} fill="url(#studio-elevation-fill)"/>
        <path d={path} className={styles.profile} style={scale ? {stroke:"url(#studio-height-profile)"} : undefined}/>
        {tooSteep && <path d={tooSteep} className={styles.steep} data-testid="studio-steep"/>}
        {keys.map((key,i)=><g key={i} transform={"translate("+x(key.s)+" "+y(key.h)+")"} className={styles.mark}>
          <circle r={selected(key) ? 6 : 4.5} className={styles.handle} data-selected={selected(key)}/>
          <circle r={10} data-key={i} data-testid="studio-height" fill="transparent"/>
        </g>)}
        {cursor!==null && <g className={styles.cursor}>
          <line x1={x(cursor)} x2={x(cursor)} y1={top} y2={top+h}/>
          <circle cx={x(cursor)} cy={y(elevation.at(cursor).height)} r={4}/>
        </g>}
      </>}
    </svg>
  </div>;
}

export function ElevationView({model}: {model:Studio}) {
  const [open,setOpen] = useState(true), [whole,setWhole] = useState(false);
  const {road,elevation,plan,level} = model;
  const cursor = model.location ?? model.pointStation;
  const at = cursor===null ? null : elevation.at(cursor);
  const reset = () => {
    // Keep every authored station, including marks on a temporarily open circuit's closing section.
    const levels = plan.levels.map(k=>({...k,h:0}));
    if (model.change({...plan,levels}) && level) model.select({level:{...level,h:0}});
  };
  const wholeHint = "Drag the graph to raise or lower the whole track."+(model.closed ? "" : " Drag its first or last point to give all of it a steady climb");
  const heights = model.surface.parts.flatMap(part=>part.gap ? [] : part.rows.map(row=>row.h));
  // Marks only change the heights of an opened road, which has its hills between them.
  const banded = plan.nodes.some(p=>p.curve.kind==="band");
  const {maxGrade} = plan, locked = maxGrade!==undefined;
  // The number of an open lock is no part of the track.
  const [wanted,setWanted] = useState(GRADE_START);
  const limit = maxGrade ?? wanted;
  const lock = () => {
    if (locked) setWanted(maxGrade);
    model.change({...plan,maxGrade:locked ? undefined : limit});
  };
  const smooth = () => {
    if (model.change(flatten(plan,road,limit))) model.select(null);
  };
  return <section className={styles.panel} aria-label="Elevation">
    <div className={styles.head}>
      <button onClick={()=>setOpen(!open)} aria-expanded={open}>
        <Icon name={open ? "unfold" : "fold"} size={16}/>Elevation <span>(m)</span>
      </button>
      {at && cursor!==null ? <span className={styles.live}>{metres(cursor)} · {at.height.toFixed(1)} m · {(at.grade*100).toFixed(1)}%</span>
        : <span className={styles.help} title={whole ? wholeHint : "Click the graph to add height. Drag a mark to change it"}>{!road.length ? (model.design ? "Create a track to see its elevation" : "Place two points to begin") :
          heightText(heights.length ? Math.min(...heights) : 0)+" to "+heightText(heights.length ? Math.max(...heights) : 0)+
          " · ↑ "+Math.round(elevation.ascent)+" ↓ "+Math.round(elevation.descent)+" m"}</span>}
      <fieldset className={styles.markBox} disabled={!level} title={level ? "The selected height mark" : "Click a mark in the graph to select it"}>
        <span className={styles.markName}>Mark</span>
        <NumberBox label="Elevation height" value={level?.h ?? 0} min={-10000} max={10000} suffix="m" set={h=>{
          const draft = model.raise(plan.nodes.findIndex(p=>p.id===level!.node),level!.t,h);
          if (model.change(draft)) model.select({level:draft.levels.at(-1)!});
        }}/>
        <button type="button" className={styles.reset} title="Remove height mark" aria-label="Remove height" onClick={model.erase}><Icon name="trash" size={14}/></button>
      </fieldset>
      <button type="button" className={styles.reset} aria-label="Whole curve" aria-pressed={whole} disabled={!road.length} title={wholeHint} onClick={()=>setWhole(!whole)}>
        <Icon name="lift" size={14}/><span className={styles.wide}>Whole curve</span></button>
      <div className={styles.limit} role="group" aria-label="Grade limit" data-on={locked}>
        <button type="button" aria-label="Lock the grade" aria-pressed={locked} onClick={lock}
          title={locked ? "Remove the grade limit" : "Do not let height marks make the road steeper than this"}>
          <Icon name={locked ? "lock" : "unlock"} size={15}/><span className={styles.wide}>Max grade</span></button>
        <NumberBox label="Maximum grade" value={limit} min={GRADE[0]} max={GRADE[1]} step={.5} suffix="%"
          set={v=>locked ? void model.change({...plan,maxGrade:v}) : setWanted(v)}/>
      </div>
      <button type="button" className={styles.reset} aria-label="Flatten" disabled={!locked || banded || !isSteep(elevation,maxGrade)} onClick={smooth}
        title={banded ? "Not for a road with heights of its own" : "Lower peaks and raise dips until no place is steeper than the limit"}>
        <Icon name="flatten" size={14}/><span className={styles.wide}>Flatten</span>
      </button>
      <button type="button" className={styles.reset} aria-label="Reset elevation to 0 m"
        title="Set all track heights to 0 m and keep the markers" onClick={reset} disabled={banded || !plan.levels.some(k=>k.h!==0)}>
        <Icon name="cycle" size={14}/><span className={styles.wide}>Reset to </span>0 m
      </button>
    </div>
    {open && <Chart model={model} whole={whole}/>}
  </section>;
}
