import {useRef, type ReactNode} from "react";
import {ToolAction, ToolOptions, ToolValue} from "../editor/tools/ToolOptions";
import {bridgeOver, crossings} from "./bridges";
import {cornerInfo, CORNER_RADIUS, makeCorner, setCornerRadius} from "./corners";
import {twoRadii} from "./arcs";
import {clamp, curveAt, distance} from "./curves";
import {EDGE_WIDTH, type Sides} from "./edges";
import {edgeWidth, setEdgeWidth} from "./roadEdges";
import {foldEnds, jointAngle, smoothJoint} from "./joints";
import {crossSection, patchPoint, patchSection, pointNumber, setStart, trace, type Layout, type Structure} from "./layout";
import {BANK, CORNER, WIDTH} from "./project";
import type {WheelKeys} from "../editor/types";
import {lean} from "./selectionInfo";
import {setLength, setRadius} from "./sizes";
import {NumberBox} from "./StudioFields";
import {Icon} from "./StudioIcons";
import {useBarWheel, useShortcuts} from "./useShortcuts";
import {notice, type Studio} from "./useStudio";
import styles from "./LayoutBar.module.css";

/** The key that does the same, beside a button's label. */
const Key = ({children}: {children:string}) => <kbd className={styles.key} aria-hidden="true">{children}</kbd>;

/** One notch of the wheel, onto whole steps. Pure. */
const stepped = (value:number,by:number,step:number,[min,max]:readonly number[]) => clamp((Math.round(value/step+by*1e-6)+by)*step,min,max);
const METRES = [1,1e5] as const, TILT = [-BANK,BANK] as const;

/** Turn one size of the selected point or section by one notch. The runoff is that of the side chosen in the panel.
 * Null: this selection has no such size. Pure. */
export function turned(plan:Layout, at:{point:number; section:number; edges?:Sides | null}, keys:WheelKeys, by:number): Layout | null {
  const {point,section:i,edges} = at;
  if (keys==="ctrlAlt") return edges ? setEdgeWidth(plan,i,edges,stepped(edgeWidth(plan,i,edges),by,.5,EDGE_WIDTH)) : null;
  if (point>=0) {
    const p = plan.nodes[point];
    if (keys==="ctrl") return patchPoint(plan,point,{width:stepped(p.width ?? plan.width,by,.5,WIDTH)});
    if (keys==="alt") return patchPoint(plan,point,{bank:stepped(p.bank ?? 0,by,.5,TILT)});
    return p.curve.kind==="corner" ? setCornerRadius(plan,point,stepped(p.curve.radius,by,.5,CORNER)) : null;
  }
  const {width,bank} = crossSection(plan,i,.5), {kind} = plan.nodes[i].curve;
  if (keys==="ctrl") return patchSection(plan,i,{width:stepped(width,by,.5,WIDTH)});
  if (keys==="alt") return patchSection(plan,i,{bank:stepped(bank,by,.5,TILT)});
  const part = trace(plan).sections[i];
  if (kind==="line") return setLength(plan,i,stepped(part.length,by,1,METRES));
  return kind==="arc" || kind==="spiral" ? setRadius(plan,i,stepped(curveAt(part,0).radius,by,1,METRES)) : null;
}

const MergeAction = ({model}: {model:Studio}) => <ToolAction label="Merge" shortcut="J" disabled={!model.canMerge} onClick={model.join}
  hint="Join the two sections that meet here into one, or close a gap (J)"/>;

/** The road passes over itself here. A bridge or a tunnel solves that once both levels are far enough apart. */
function useCrossing({plan,road,surface,issues,active,change,select}: Studio, i:number) {
  const issue = issues.find(p=>p.kind==="crossing" && (p.section===i || p.other===i));
  const crossing = issue?.kind==="crossing" ? issue : undefined;
  const short = crossing && crossing.missing>.01 ? Math.ceil(crossing.missing*10-1e-6)/10+" m" : null;
  const build = (structure:Structure) => {
    const found = crossings(surface).find(c=>c.upper.section===crossing!.section && c.upper.t===crossing!.t);
    const done = found && bridgeOver(plan,found,road,structure);
    if (done && change(done.plan)) select({section:done.section,t:.5});
  };
  useShortcuts(active,{b:!!crossing && !crossing.bridged && !short && (()=>build("bridge"))});
  if (!crossing) return null;
  return <span className={styles.group}>
    <span className={styles.warning} title="A bridge needs 5.7 m between the two road surfaces and a tunnel 6.5 m, more where the road is banked">
      {crossing.buried ? "Tunnel "+short+" too high" : crossing.bridged ? "Bridge "+short+" too low" : short ? "Crosses itself · "+short+" more height for a bridge" : "Crosses itself"}</span>
    {!crossing.bridged && !short && <button type="button" className={styles.fix} title="Put the upper road on a bridge (B)" onClick={()=>build("bridge")}>
      Make bridge<Key>B</Key></button>}
    {!crossing.bridged && crossing.depth<=.01 && <button type="button" className={styles.fix} title="Put the lower road in a tunnel"
      onClick={()=>build("tunnel")}>Make tunnel</button>}
  </span>;
}

function PointActions({model}: {model:Studio}) {
  const {plan,road,closed,change,select,selectedNode:i} = model;
  const corner = cornerInfo(plan,i);
  const kink = Math.round(Math.abs(jointAngle(plan,i,road)));
  const smooth = () => {
    const next = smoothJoint(plan,i);
    if (next) change(next);
    else notice("This joint cannot be smoothed","Move the points further apart, or make it a corner.");
  };
  const crossing = useCrossing(model,corner ? corner.index : -1);
  const kinked = model.issues.some(p=>p.kind==="kink" && p.point===i);
  useShortcuts(model.active,{r:kinked && smooth});
  return <>
    {kinked && <span className={styles.group}>
      <span className={styles.warning}>Kink of {kink}°</span>
      <button type="button" className={styles.fix} title="Let the road continue through this point without a change of direction"
        onClick={smooth}>Smooth<Key>R</Key></button>
    </span>}
    {crossing}
    {corner?.reduced && <span className={styles.warning}>{wanted(model)} m needs longer legs</span>}
    <span className={styles.group}>
      <MergeAction model={model}/>
      {closed && i>0 && <ToolAction label="Set start" hint="Put the timing line here" onClick={()=>{
        change(setStart(plan,i));
        select({point:0});
      }}/>}
      <button type="button" className={styles.icon} title="Delete point (X or Delete)" aria-label="Delete point" onClick={model.erase}>
        <Icon name="trash" size={16}/><Key>X</Key></button>
    </span>
  </>;
}

/** The radius the author asked for, which short legs can hold back. */
function wanted({plan,selectedNode}: Studio) {
  const {curve} = plan.nodes[selectedNode];
  return curve.kind==="corner" ? curve.radius : CORNER_RADIUS;
}

function SectionActions({model}: {model:Studio}) {
  const {plan,section:i,road,surface,selection,change,select,divide} = model;
  const part = road.sections[i], shape = plan.nodes[i].curve;
  const {folds,radius} = surface.parts[i];
  const t = selection && "section" in selection ? selection.t : .5;
  const crossing = useCrossing(model,i);
  const corner = () => {
    for (const k of foldEnds(plan,i)) {
      const next = makeCorner(plan,k);
      if (!next) continue;
      if (change(next)) select({point:k});
      return;
    }
    notice("No corner fits here","Move the points further apart, or narrow the road.");
  };
  const widen = () => {
    // Leave as much room inside the bend as a street corner has.
    const width = Math.max(...surface.parts[i].rows.map(({left,right})=>distance(left,right)));
    change(setRadius(plan,i,curveAt(part,0).radius*(width/2+CORNER_RADIUS)/radius));
  };
  const add = () => divide(i,clamp(t,.02,.98),true);
  useShortcuts(model.active,{t:add,r:folds && corner});
  return <>
    {folds && <span className={styles.group}>
      <span className={styles.warning}>The road folds</span>
      <button type="button" className={styles.fix} title="Replace the bend by a street corner" onClick={corner}>Make corner<Key>R</Key></button>
      {"sweep" in shape && <button type="button" className={styles.fix} title="Enlarge the bend and keep its angle" onClick={widen}>Widen bend</button>}
    </span>}
    {crossing}
    <span className={styles.group}>
      <ToolAction label="Add point" shortcut="T" hint="Add a point here without changing the road (T or double-click)" onClick={add}/>
      <MergeAction model={model}/>
      <button type="button" className={styles.icon} title="Delete section (X or Delete)" aria-label="Delete section" onClick={model.erase}>
        <Icon name="trash" size={16}/><Key>X</Key></button>
    </span>
  </>;
}

/** The bar of a selected point or section. Its sizes follow the wheel with the key shown beside them. */
function SelectionBar({model}: {model:Studio}) {
  const {plan,road,surface,section,selectedNode:point,change} = model;
  const host = useRef<HTMLDivElement>(null), draft = useRef<Layout | null>(null);
  const corner = point>=0 ? cornerInfo(plan,point) : null;
  // The road beside a plain point belongs to its two sections.
  const edges = point<0 || corner ? model.edgeSide : null;
  useBarWheel(host,(keys,by)=>{
    // Notches can arrive faster than React draws. Continue from the last one.
    const next = turned(draft.current ?? plan,{point,section,edges},keys,by);
    if (next && change(next,true)) draft.current = next;
    return !!next;
  },()=>{
    if (draft.current) change(draft.current);
    draft.current = null;
  });
  const p = plan.nodes[point], shape = plan.nodes[section]?.curve;
  const {width,bank} = point>=0 ? {width:p.width ?? plan.width,bank:p.bank ?? 0} : crossSection(plan,section,.5);
  const size = (label:string,name:string,value:number,range:readonly [number,number],set:(v:number)=>void,step=1): ReactNode =>
    <span className={styles.group}><span className={styles.label}>{label}</span>
      <NumberBox label={name} value={value} min={range[0]} max={range[1]} step={step} suffix="m" set={set}/></span>;
  let shift: ReactNode = null;
  if (corner) shift = size("Inside radius","Inside radius",corner.reduced ? Math.max(0,corner.radius) : wanted(model),CORNER,v=>change(setCornerRadius(plan,point,v)),.5);
  else if (point<0 && shape.kind==="line") shift = size("Length","Section length",road.sections[section].length,METRES,v=>change(setLength(plan,section,v)));
  else if (point<0 && "sweep" in shape) shift = size(twoRadii(shape,road.sections[section]) ? "Start radius" : "Radius","Section radius",
    curveAt(road.sections[section],0).radius,METRES,v=>change(setRadius(plan,section,v)));
  const title = point<0 ? (surface.parts[section].bridge ? "Bridge " : surface.parts[section].tunnel ? "Tunnel " : "Section ")+(section+1) : (corner ? "Corner " : "Point ")+pointNumber(plan,point);
  return <div ref={host} data-studio-controls="" role="toolbar" aria-label="Selection">
    <ToolOptions wheel title={title} options={{shift,
      ctrl:<ToolValue label="Width" hint="Road width here, by 0.5 m" value={Number(width.toFixed(2))+" m"}/>,
      alt:<ToolValue label="Bank" hint="Banking here, by 0.5°" value={lean(bank)}/>,
      ctrlAlt:edges && <ToolValue label={edges==="both" ? "Runoff" : edges==="left" ? "Left runoff" : "Right runoff"}
        hint="Runoff beside the shoulder, by 0.5 m" value={Number(edgeWidth(plan,section,edges).toFixed(2))+" m"}/>}}
      actions={point>=0 ? <PointActions model={model}/> : <SectionActions model={model}/>}/>
  </div>;
}

/** A gap has no sizes. All it needs is a road. */
function GapBar({model}: {model:Studio}) {
  useShortcuts(model.active,{r:model.join});
  return <div data-studio-controls="" role="toolbar" aria-label="Selection">
    <ToolOptions title="Gap" actions={<span className={styles.group}>
      <span className={styles.warning}>The road is missing here</span>
      <button type="button" className={styles.fix} title="Join the two ends with a new piece of road (J or R)" onClick={model.join}>Merge<Key>J</Key></button>
    </span>}/>
  </div>;
}

/** Quick actions and sizes of the selection, at the bottom middle of the view as in the Editor. The left panel has the tools. */
export function LayoutBar({model}: {model:Studio}) {
  const {plan,section,selectedNode} = model;
  if (section<0 && selectedNode<0) return model.tool!=="cut" ? null : <div data-studio-controls="" role="toolbar" aria-label="Cut">
    <ToolOptions title="Cut" actions={<span className={styles.label}>Click the road to cut it into sections</span>}/>
  </div>;
  return selectedNode<0 && plan.nodes[section].gap ? <GapBar model={model}/> : <SelectionBar model={model}/>;
}
