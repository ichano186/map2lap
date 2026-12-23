import type {ReactNode} from "react";
import {Seg} from "../components/Seg";
import {setStructure} from "./bridges";
import {cornerInfo, CORNER_RADIUS, makeCorner, setCornerRadius} from "./corners";
import {fitArc, twoRadii} from "./arcs";
import {curveAt, PHI} from "./curves";
import {applyCurve, crossSection, movePoint, next, patchPoint, patchSection, pointNumber, type Layout} from "./layout";
import {steepest} from "./grades";
import {edgeOf, EDGE_WIDTH, setEdge, SHOULDER_WIDTH, type Edge} from "./edges";
import {BANK, CORNER, WIDTH} from "./project";
import {edgeShoulder, edgeWidth, edgeWorld} from "./roadEdges";
import {worlds} from "../designCatalog";
import {selectionInfo, trackInfo} from "./selectionInfo";
import {setLength, setRadius} from "./sizes";
import {FIRST_BANK, Pick, Reset, Shape, shapes, switches} from "./StudioPanel";
import {NumberBox} from "./StudioFields";
import {Icon} from "./StudioIcons";
import {canReshape, reshape, toCorner, toCurve} from "./useShapeKeys";
import {metres, type Studio} from "./useStudio";
import styles from "./SelectionPanel.module.css";

const sides = [["left","Left"],["right","Right"],["both","Both"]] as const;
const surfaces = [["auto","Auto"],["asphalt","Asphalt"],["gravel","Gravel"],["grass","Grass"]] as const;
const structures = [["ground","Ground","The ground follows the road"],["bridge","Bridge","The road runs on a bridge and the ground stays below"],
  ["tunnel","Tunnel","The road runs in a tunnel and the ground stays above"]] as const;

/** A titled group of fields. While it is off it says how to turn it on. */
function Block({title,off=false,className,children}: {title:string; off?:boolean; className?:string; children:ReactNode}) {
  return <section className={styles.block} aria-label={title}><h3>{title}</h3>
    <fieldset disabled={off} title={off ? "Click the road to select a section or a point" : undefined} className={styles.fields+(className ? " "+className : "")}>{children}</fieldset></section>;
}
const Tiles = ({rows}: {rows:(readonly [string,string])[]}) => <dl className={styles.tiles}>
  {rows.map(([label,value],i)=><div key={i}><dt>{label}</dt><dd title={value}>{value}</dd></div>)}</dl>;
/** A name with its field. Two of them share a line. */
const Field = ({name,off,title,children}: {name:string; off?:boolean; title?:string; children:ReactNode}) =>
  <fieldset className={styles.field} disabled={off} title={title}><span>{name}</span>{children}</fieldset>;

function Road({model,on}: {model:Studio; on:boolean}) {
  const built = !!model.imported;
  const {plan,section:i,selectedNode:point,change} = model, p = plan.nodes[point];
  const {width,bank} = !on ? {width:plan.width,bank:0} : p ? {width:p.width ?? plan.width,bank:p.bank ?? 0} : crossSection(plan,i,.5);
  const own = on && (p ? p.width!==undefined : [i,next(plan,i)].some(k=>plan.nodes[k].width!==undefined));
  const patch = (value:{width?:number; bank?:number}) => change(p ? patchPoint(plan,point,value) : patchSection(plan,i,value));
  const raise = (way:number) => patch({bank:Math.sign(bank)===way ? 0 : way*(Math.abs(bank) || FIRST_BANK)});
  return <Block title="Road" off={!on}>
    <div className={styles.row}><span className={styles.name}>Width</span>
      <Reset title="Use the width of the whole track" disabled={!own} onClick={()=>patch({width:undefined})}/>
      <NumberBox label="Width" value={width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={v=>patch({width:v})}/></div>
    <div className={styles.row}><span className={styles.name}>Bank</span>
      <div className={styles.pair}>
        <Pick name="Left up" on={bank>0} title="The left side is higher. Click again for a level road" onClick={()=>raise(1)}/>
        <Pick name="Right up" on={bank<0} title="The right side is higher. Click again for a level road" onClick={()=>raise(-1)}/></div>
      <NumberBox label="Bank angle" value={Math.abs(bank)} min={0} max={BANK} suffix="°" set={v=>patch({bank:(Math.sign(bank) || 1)*v || 0})}/></div>
    <fieldset className={styles.thirds} disabled={!!p || built} title={p ? "For a section" : built ? "An opened track keeps its bridges and tunnels" : undefined}>
      {structures.map(([value,name,hint])=><Pick key={value} name={name} title={hint} on={on && !p && (plan.nodes[i].structure ?? "ground")===value}
        onClick={()=>change(setStructure(plan,i,value==="ground" ? undefined : value))}/>)}
    </fieldset>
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

function Edges({model}: {model:Studio}) {
  const {plan,section:i,selectedNode,edgeSide:side,change} = model, world = edgeWorld(plan.fastDesign);
  const on = !model.imported && i>=0 && !!plan.nodes[i] && !plan.nodes[i].gap && (selectedNode<0 || plan.nodes[selectedNode].curve.kind==="corner");
  const {left={},right={}} = on ? plan.nodes[i].edges ?? {} : {}, edge = on ? edgeOf(plan,i,side) : {};
  const mixed = (key:keyof Edge) => side==="both" && left[key]!==right[key];
  const entered = (key:keyof Edge) => side!=="right" && left[key]!==undefined || side!=="left" && right[key]!==undefined;
  const set = (patch:Edge) => change(setEdge(plan,i,side,patch));
  const size = (key:"shoulder"|"width",name:string,hint:string,value:number,[min,max]:readonly [number,number]) =>
    <div className={styles.row} title={hint}><span className={styles.name}>{name}</span>
      <Reset title="Use the automatic width" disabled={!entered(key)} onClick={()=>set({[key]:undefined})}/>
      <NumberBox label={name+" width"} value={value} min={min} max={max} step={.5} suffix="m" set={v=>set({[key]:v})}/></div>;
  const made = (key:"surface"|"shoulderSurface",name:string) => <div className={styles.made} role="group" aria-label={name} title={name}>
    <Seg className={styles.switch} choices={surfaces} value={!on || mixed(key) ? null : edge[key] ?? "auto"}
      onChoose={value=>set({[key]:value==="auto" ? undefined : value})}/></div>;
  const toggle = (key:"kerb"|"barrier",name:string,hint:string) => <div className={styles.row} role="group" aria-label={name} title={hint}>
    <span className={styles.name}>{name}</span>
    <Seg className={styles.switch} choices={switches} value={!on || mixed(key) ? null : edge[key]===undefined ? "auto" : edge[key] ? "on" : "off"}
      onChoose={value=>set({[key]:value==="auto" ? undefined : value==="on"})}/></div>;
  const tight = on && model.strips.some(s=>s.section===i && s.tight.length && (side==="both" || s.side===side));
  return <Block title="Road edges" off={!on}>
    <div className={styles.thirds}>{sides.map(([value,name])=><Pick key={value} name={name} on={side===value} onClick={()=>model.setEdgeSide(value)}/>)}</div>
    {size("shoulder","Shoulder","The strip directly beside the road",on ? edgeShoulder(plan,i,side) : 0,SHOULDER_WIDTH)}
    {made("shoulderSurface","Shoulder surface")}
    {size("width","Runoff","The strip behind the shoulder",on ? edgeWidth(plan,i,side) : 0,EDGE_WIDTH)}
    {made("surface","Runoff surface")}
    {toggle("kerb","Kerb","Red and white kerb along the road")}
    {toggle("barrier","Barrier","Guard rail or wall at the outside of the runoff")}
    <p className={styles.note} data-tight={tight}>{tight ? "Too wide in places. The runoff narrows at the red line." :
      world ? "Automatic follows the "+worlds[world].name+" design." : "Automatic adds nothing until a design brings edges."}</p>
  </Block>;
}

/** Everything about the selected section or point: its values and the fields that change them. Without a selection the values are those of
 * the whole track, and the fields of a section stay, off. */
export function SelectionPanel({model,collapse}: {model:Studio; collapse:()=>void}) {
  const {plan,road,surface,section,selectedNode:point,level,select} = model, n = road.sections.length;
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
  const free = !level && point<0 && section<0, top = steepest(surface);
  const length = surface.parts.reduce((sum,{gap,rows})=>gap ? sum : sum+rows.at(-1)!.s-rows[0].s,0);
  return <aside aria-label="Selection" className={styles.panel}>
    <div className={styles.title}><h2>{level ? "Height mark" : free ? "Whole track" : title}</h2>
      <button type="button" className={styles.icon} title="Previous" aria-label="Previous" disabled={!n} onClick={()=>step(-1)}><Icon name="left"/></button>
      <button type="button" className={styles.icon} title="Next" aria-label="Next" disabled={!n} onClick={()=>step(1)}><Icon name="right"/></button>
      <button type="button" className={styles.icon} aria-label="Collapse panel" title="Collapse panel" onClick={collapse}><Icon name="panelClose"/></button></div>
    {on ? <Tiles rows={facts.map(name=>[name,value(name)] as const)}/> : free ? <Tiles rows={trackInfo(model)}/> :
      <p className={styles.hint}>{level ? "Set its height above the graph at the bottom." : "The road is missing here. Press J to close the gap."}</p>}
    <Road model={model} on={on}/>
    {onPoint ? <PointShape key="point" model={model}/> : <SectionShape key="section" model={model} on={on}/>}
    <Edges model={model}/>
    <section className={styles.block+" "+styles.track} aria-label="Track statistics"><h3>Whole track</h3>
      <Tiles rows={[["Length",metres(length)],["Sections",String(n-model.missing.length)],["Points",String(pointNumber(plan,plan.nodes.length)-1)]]}/>
      <button type="button" className={styles.jump} title="Show the steepest place" disabled={!top} onClick={()=>model.show(top!.s)}>
        Max grade {(Math.abs(top?.grade ?? 0)*100).toFixed(1)}%<Icon name="location" size={14}/></button></section>
  </aside>;
}
