import {useMemo, type ReactNode} from "react";
import {Seg} from "../components/Seg";
import {crossings, setStructure} from "./bridges";
import {deckValues} from "./decks";
import {cornerInfo, CORNER_RADIUS, makeCorner, setCornerRadius} from "./corners";
import {fitArc, twoRadii} from "./arcs";
import {curveAt, PHI} from "./curves";
import {applyCurve, crossSection,sectionAtPoint, movePoint, next, patchPoint, patchSection, setRoadWidth, type Layout} from "./layout";
import {edgeOf, EDGE_WIDTH, setEdge, SHOULDER_WIDTH, type Edge} from "./edges";
import {BANK, CORNER, WIDTH} from "./project";
import {edgeShoulder, edgeWidth, edgeWorld} from "./roadEdges";
import {worlds} from "../designCatalog";
import {selectionInfo, trackInfo} from "./selectionInfo";
import {setLength, setRadius} from "./sizes";
import {Pick, Reset, Shape, shapes, switches} from "./StudioPanel";
import {NumberBox} from "./StudioFields";
import {Icon} from "./StudioIcons";
import {canReshape, reshape, toCorner, toCurve} from "./useShapeKeys";
import {type Studio} from "./useStudio";
import styles from "./SelectionPanel.module.css";

const sides = [["left","Left"],["right","Right"],["both","Both"]] as const;
const surfaces = [["auto","Auto"],["asphalt","Asphalt"],["gravel","Gravel"],["grass","Grass"]] as const;
const structures = [["ground","Ground","The ground follows the road"],["bridge","Bridge","The road runs on a bridge and the ground stays below"],
  ["tunnel","Tunnel","The road runs in a tunnel and the ground stays above"]] as const;

const pickHint = "Click the road to select a section or a point";
/** A titled group of fields. While it is off it says how to turn it on. */
function Block({title,off=false,className,children}: {title:string; off?:boolean; className?:string; children:ReactNode}) {
  return <section className={styles.block} aria-label={title}><h3>{title}</h3>
    <fieldset disabled={off} title={off ? pickHint : undefined} className={styles.fields+(className ? " "+className : "")}>{children}</fieldset></section>;
}
const Tiles = ({rows}: {rows:(readonly [string,string])[]}) => <dl className={styles.tiles}>
  {rows.map(([label,value],i)=><div key={i}><dt>{label}</dt><dd title={value}>{value}</dd></div>)}</dl>;
/** A name with its field. Two of them share a line. */
const Field = ({name,off,title,children}: {name:string; off?:boolean; title?:string; children:ReactNode}) =>
  <fieldset className={styles.field} disabled={off} title={title}><span>{name}</span>{children}</fieldset>;

/** What carries the selected section. */
function Carrier({model,on}: {model:Studio; on:boolean}) {
  const {plan,road,elevation,surface,section:i,selectedNode:point,change} = model, p = plan.nodes[point];
  const built = on && !p ? plan.nodes[i].structure : undefined;
  const deck = useMemo(()=>built ? deckValues(plan,road,elevation,i,crossings(surface)) : null,[built,plan,road,elevation,i,surface]);
  const most = plan.maxGrade ?? 25, off = built ? undefined : "For a bridge or a tunnel";
  const field = (name:string,label:string,hint:string,value:number,[min,max]:readonly [number,number],suffix:string,key:"height"|"slope"|"ramps") =>
    <Field name={name} off={!built} title={off ?? hint}><NumberBox label={label} value={Number(value.toFixed(1))} min={min} max={max} step={.5} suffix={suffix}
      set={v=>model.reshapeDeck(i,{[key]:v})}/></Field>;
  return <Block title="Structure" off={!on}>
    <fieldset className={styles.thirds} disabled={!!p} title={p ? "For a section" : undefined}>
      {structures.map(([value,name,hint])=><Pick key={value} name={name} title={hint} on={on && !p && (plan.nodes[i].structure ?? "ground")===value}
        onClick={()=>value==="ground" ? change(setStructure(plan,i,undefined)) : model.build(i,value)}/>)}
    </fieldset>
    <div className={styles.two}>
      {field("Height","Structure height","Height of its middle. The road beside it follows with ramps",deck?.height ?? 0,[-10000,10000],"m","height")}
      {field("Slope","Structure slope","Climb from one end to the other in driving direction. Below zero it falls",deck?.slope ?? 0,[-most,most],"%","slope")}
      {field("Ramps","Ramp grade","Steepest grade of the road up to it and down again. Less makes the ramps longer",deck?.ramps ?? 0,[0,most],"%","ramps")}
      <Field name={built==="tunnel" ? "Below road" : "Above road"} off={deck?.apart==null} title="Height between both road surfaces where it crosses the road">
        <output>{deck?.apart==null ? "–" : deck.apart.toFixed(1)+" m"}</output></Field>
    </div>
  </Block>;
}

/** Without a selection the width is that of the whole track. */
function Road({model,on,free}: {model:Studio; on:boolean; free:boolean}) {
  const {plan,section:i,selectedNode:point,change} = model, p = plan.nodes[point];
  const {width,bank} = !on ? {width:plan.width,bank:0} : p ? sectionAtPoint(plan,point) : crossSection(plan,i,.5);
  const own = on && (p ? p.width!==undefined : plan.nodes[i].span?.width!==undefined || [i,next(plan,i)].some(k=>plan.nodes[k].width!==undefined));
  const patch = (value:{width?:number; bank?:number}) => change(p ? patchPoint(plan,point,value) : patchSection(plan,i,value));
  return <Block title="Road" off={!on && !free}>
    <div className={styles.row} title={free ? "The width of the whole track. Select a section or a point to change only that" : undefined}><span className={styles.name}>Width</span>
      <Reset title="Use the width of the whole track" disabled={!own} onClick={()=>patch({width:undefined})}/>
      <NumberBox label="Width" value={width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={v=>free ? change(setRoadWidth(plan,v)) : patch({width:v})}/></div>
    <fieldset disabled={!on} title={on ? "Above zero the left side is higher in driving direction, below zero the right side" : pickHint} className={styles.row}>
      <span className={styles.name}>Bank</span>
      <svg className={styles.tilt} viewBox="0 0 44 24" aria-hidden="true"><path d="M4 12H40"/><path d="M4 12H40M22 12V6" transform={"rotate("+bank+" 22 12)"}/></svg>
      <NumberBox label="Bank angle" value={bank} min={-BANK} max={BANK} step={.5} suffix="°" set={v=>patch({bank:v || 0})}/></fieldset>
  </Block>;
}

function SectionShape({model,on}: {model:Studio; on:boolean}) {
  const {plan,section:i,road,surface,change} = model, part = road.sections[i];
  const shape = on ? plan.nodes[i].curve : undefined;
  const bent = shape?.kind==="arc" || shape?.kind==="spiral" ? shape : null, spiral = shape?.kind==="spiral" ? shape : null;
  const straight = shape?.kind==="line", radius = on ? surface.parts[i].radius : 0;
  const turn = (value:number) => {
    if (!bent) return;
    if (bent.kind==="spiral") return void change(applyCurve(plan,i,{...bent,sweep:value}));
    const free = fitArc(applyCurve(plan,i,{kind:"arc",sweep:value,fit:{ratio:1}}),i).nodes[i].curve;
    change(applyCurve(plan,i,"sweep" in free && Math.abs(free.sweep-value)<1e-6 ? free : {kind:"arc",sweep:value}));
  };
  const opening = !!spiral && spiral.ratio>1, factor = spiral ? opening ? spiral.ratio : 1/spiral.ratio : PHI;
  const wind = (ratio:number) => spiral && change(applyCurve(plan,i,{...spiral,ratio}));
  const golden = !!spiral && Math.abs(factor-PHI)<1e-6;
  const resize = (step:(plan:Layout,i:number,v:number)=>Layout | null) => (v:number) => { const done = step(plan,i,v); if (done) change(done); };
  return <Block title="Shape" off={!on} className={styles.shape}>
    <fieldset disabled={!canReshape(plan,i)} title={!on || canReshape(plan,i) ? undefined : "Cut out the piece that should get another shape"} className={styles.shapes}>{shapes.map(([kind,name,path],k)=><Pick key={kind} name={name} icon={<Shape path={path}/>} title={name+" ("+(k+1)+")"}
      on={shape?.kind===kind} onClick={()=>reshape(model,kind)}/>)}</fieldset>
    <div className={styles.two}>
      {straight ? <Field name="Length"><NumberBox label="Section length" value={part.length} min={1} max={1e5} step={1} suffix="m" set={resize(setLength)}/></Field> :
        <Field name={bent && twoRadii(bent,part) ? "Start radius" : bent || !on ? "Radius" : "Min radius"} off={!bent} title={bent ? undefined : "Can be set for Arc and Spiral"}>
          <NumberBox label="Section radius" value={bent ? curveAt(part,0).radius : Number.isFinite(radius) && radius<1e5 ? radius : 0} min={1} max={1e5} step={1} suffix="m"
            set={resize(setRadius)}/></Field>}
      <Field name="Sweep" off={!bent} title={bent ? undefined : "For Arc and Spiral"}>
        <button type="button" className={styles.icon} title="Flip bend" aria-label="Flip bend" onClick={()=>bent && turn(-bent.sweep)}><Icon name="flip" size={15}/></button>
        <NumberBox label="Sweep angle" value={Math.abs(bent?.sweep ?? 90)} min={1} max={330} step={1} suffix="°" set={v=>turn(v*Math.sign(bent!.sweep))}/></Field>
    </div>
    <fieldset className={styles.row} disabled={!spiral} title={spiral ? undefined : "For Spiral"}>
      <div className={styles.pair}>
        <Pick name="Tighten" on={!!spiral && !opening} onClick={()=>wind(1/factor)}/>
        <Pick name="Open out" on={opening} onClick={()=>wind(factor)}/></div>
      <button type="button" className={styles.icon} aria-label="Golden spiral" aria-pressed={golden} title="Golden spiral" onClick={()=>wind(opening ? PHI : 1/PHI)}>φ</button>
      <NumberBox label="Radius factor" value={factor} min={1.01} max={3} step={.001} suffix="×" set={v=>wind(opening ? v : 1/v)}/>
    </fieldset>
  </Block>;
}

function PointShape({model}: {model:Studio}) {
  const {plan,road,change,selectedNode:i} = model, p = plan.nodes[i];
  const corner = p.curve.kind==="corner" ? p.curve : null, info = cornerInfo(plan,i), at = corner?.at ?? p, draft = corner ? null : makeCorner(plan,i);
  const h = plan.levels.find(key=>key.node===p.id && !key.t)?.h ?? model.elevation.at(road.sections[i]?.s ?? road.length).height;
  const move = (x:number,y:number) => change(movePoint(plan,i,{x:p.x+x-at.x,y:p.y+y-at.y}));
  return <Block title="Shape" className={styles.shape}>
    <div className={styles.shapes+" "+styles.kinds}>
      <Pick name="Curve" icon={<Shape path="M3 17C14 17 15 3 27 3"/>} on={!corner} title="The road bends through this point (1)" onClick={()=>toCurve(model)}/>
      <Pick name="Corner" icon={<Shape path="M4 17H17Q21 17 21 13V3"/>} on={!!corner} disabled={!corner && !draft}
        title={corner || draft ? "Turn sharply, as at a street corner (2)" : "A corner needs road on both sides and a turn between 5° and 150°"} onClick={()=>toCorner(model)}/>
    </div>
    <div className={styles.two}>
      <Field name="Elevation"><NumberBox label="Point elevation" value={h} min={-10000} max={10000} suffix="m" set={v=>change(model.raise(i,0,v))}/></Field>
      <Field name="Inside radius" off={!corner} title={corner ? undefined : "For Corner"}><NumberBox label="Inside radius" min={CORNER[0]} max={CORNER[1]} step={.5} suffix="m"
        value={corner ? info?.reduced ? Math.max(0,info.radius) : corner.radius : CORNER_RADIUS} set={v=>change(setCornerRadius(plan,i,v))}/></Field>
      <Field name="X"><NumberBox label="Point X" value={at.x} min={-1e7} max={1e7} suffix="m" set={x=>move(x,at.y)}/></Field>
      <Field name="Y"><NumberBox label="Point Y" value={at.y} min={-1e7} max={1e7} suffix="m" set={y=>move(at.x,y)}/></Field>
    </div>
  </Block>;
}

/** The edges of the selected section on the chosen side, and how to change them. */
function chosenEdge({plan,section:i,selectedNode,edgeSide:side,change}: Studio) {
  const on = i>=0 && !!plan.nodes[i] && !plan.nodes[i].gap && (selectedNode<0 || plan.nodes[selectedNode].curve.kind==="corner");
  const {left={},right={}} = on ? plan.nodes[i].edges ?? {} : {}, edge = on ? edgeOf(plan,i,side) : {};
  const mixed = (key:keyof Edge) => side==="both" && left[key]!==right[key];
  const entered = (key:keyof Edge) => side!=="right" && left[key]!==undefined || side!=="left" && right[key]!==undefined;
  const set = (patch:Edge) => change(setEdge(plan,i,side,patch));
  return {on,edge,mixed,entered,set};
}

const SideChoice = ({model}: {model:Studio}) =>
  <div className={styles.thirds}>{sides.map(([value,name])=><Pick key={value} name={name} on={model.edgeSide===value} onClick={()=>model.setEdgeSide(value)}/>)}</div>;
/** What an edge without a value of its own does. */
const automatic = ({plan}: Studio) => {
  const world = edgeWorld(plan.fastDesign);
  return world ? "Automatic follows the "+worlds[world].name+" design." : "Automatic adds nothing until a design brings edges.";
};

/** Kerb and barrier of the section selected in Design. */
export function Equipment({model}: {model:Studio}) {
  const {on,edge,mixed,set} = chosenEdge(model);
  const toggle = (key:"kerb"|"barrier",name:string,hint:string) => <div className={styles.row} role="group" aria-label={name} title={hint}>
    <span className={styles.name}>{name}</span>
    <Seg className={styles.switch} choices={switches} value={!on || mixed(key) ? null : edge[key]===undefined ? "auto" : edge[key] ? "on" : "off"}
      onChoose={value=>set({[key]:value==="auto" ? undefined : value==="on"})}/></div>;
  return <Block title="Kerb & barrier" off={!on}>
    <SideChoice model={model}/>
    {toggle("kerb","Kerb","Red and white kerb along the road")}
    {toggle("barrier","Barrier","Guard rail or wall at the outside of the runoff")}
    <p className={styles.note}>{on ? automatic(model) : "Click a section of the road to change its kerb and barrier."}</p>
  </Block>;
}

/** The strips beside the road. */
function Edges({model}: {model:Studio}) {
  const {plan,section:i,edgeSide:side} = model, {on,edge,mixed,entered,set} = chosenEdge(model);
  const size = (key:"shoulder"|"width",name:string,hint:string,value:number,[min,max]:readonly [number,number]) =>
    <div className={styles.row} title={hint}><span className={styles.name}>Width</span>
      <Reset title="Use the automatic width" disabled={!entered(key)} onClick={()=>set({[key]:undefined})}/>
      <NumberBox label={name+" width"} value={value} min={min} max={max} step={.5} suffix="m" set={v=>set({[key]:v})}/></div>;
  const made = (key:"surface"|"shoulderSurface",name:string) => <div className={styles.row} role="group" aria-label={name}>
    <span className={styles.name}>Surface</span>
    <Seg className={styles.switch} choices={surfaces} value={!on || mixed(key) ? null : edge[key] ?? "auto"}
      onChoose={value=>set({[key]:value==="auto" ? undefined : value})}/></div>;
  const tight = on && model.strips.some(s=>s.section===i && s.tight.length && (side==="both" || s.side===side));
  return <><Block title="Road edges" off={!on}>
    <SideChoice model={model}/>
  </Block>
  <Block title="Shoulder" off={!on}>
    {size("shoulder","Shoulder","The strip directly beside the road",on ? edgeShoulder(plan,i,side) : 0,SHOULDER_WIDTH)}
    {made("shoulderSurface","Shoulder surface")}
  </Block>
  <Block title="Runoff" off={!on}>
    {size("width","Runoff","The strip behind the shoulder",on ? edgeWidth(plan,i,side) : 0,EDGE_WIDTH)}
    {made("surface","Runoff surface")}
    <p className={styles.note} data-tight={tight}>{tight ? "Too wide in places. The runoff narrows at the red line." : automatic(model)}</p>
  </Block></>;
}

/** Everything about the selected section or point: its values and the fields that change them. Without a selection the values are those of
 * the whole track, and the fields of a section stay, off. */
export function SelectionPanel({model,collapse}: {model:Studio; collapse:()=>void}) {
  const {plan,road,section,selectedNode:point,level,select} = model, n = road.sections.length;
  const onPoint = !level && point>=0, on = onPoint || !level && section>=0 && !plan.nodes[section].gap;
  const {title,rows} = selectionInfo(model), value = (name:string) => rows.find(([label])=>label===name)?.[1] ?? "–";
  const step = (delta:number) => {
    if (onPoint) return select({point:(point+delta+plan.nodes.length)%plan.nodes.length});
    let k = section<0 && delta<0 ? 0 : section;
    const from = k;
    do k = (k+n+delta)%n; while (k!==from && plan.nodes[k].curve.kind==="corner");
    select({section:k,t:.5});
  };
  const facts = onPoint ? ["Position","Grade",value("Turn")==="–" ? "Kink" : "Turn"] : ["Length","Turn","Position","Height","Max climb","Max descent"];
  const free = !level && point<0 && section<0;
  return <aside aria-label="Selection" className={styles.panel}>
    <div className={styles.title}><h2>{level ? "Height mark" : free ? "Whole track" : title}</h2>
      <button type="button" className={styles.icon} title="Previous" aria-label="Previous" disabled={!n} onClick={()=>step(-1)}><Icon name="left"/></button>
      <button type="button" className={styles.icon} title="Next" aria-label="Next" disabled={!n} onClick={()=>step(1)}><Icon name="right"/></button>
      <button type="button" className={styles.icon} aria-label="Collapse panel" title="Collapse panel" onClick={collapse}><Icon name="panelClose"/></button></div>
    {on ? <Tiles rows={facts.map(name=>[name,value(name)] as const)}/> : free ? <Tiles rows={trackInfo(model)}/> :
      <p className={styles.hint}>{level ? "Set its height above the graph at the bottom." : "The road is missing here. Press J to close the gap."}</p>}
    <Road model={model} on={on} free={free}/>
    <Carrier model={model} on={on}/>
    {onPoint ? <PointShape key="point" model={model}/> : <SectionShape key="section" model={model} on={on}/>}
    <Edges model={model}/>
  </aside>;
}
