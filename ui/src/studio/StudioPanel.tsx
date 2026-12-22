import {useRef, useState, type ReactNode} from "react";
import {Seg} from "../components/Seg";
import {OptionSwitch} from "../components/OptionSwitch";
import {curveAt, PHI, suggestedSweep, type Curve} from "./curves";
import {setStructure} from "./bridges";
import {makeCorner} from "./corners";
import {fitArc, twoRadii} from "./arcs";
import {add, applyCurve, blank, crossSection, dissolve, handles, movePoint, patchPoint, patchSection, next, pointNumber, reverse} from "./layout";
import {edgeOf, EDGE_WIDTH, setEdge, SHOULDER_WIDTH, type Edge} from "./edges";
import {BANK, WIDTH} from "./project";
import {edgeShoulder, edgeWidth, edgeWorld} from "./roadEdges";
import {setLevel} from "./profile";
import {Icon} from "./StudioIcons";
import {NumberBox, Slider} from "./StudioFields";
import {LandscapePicker} from "./LandscapePicker";
import {ExportDialog, type Installation} from "./ExportDialog";
import {DesignPicker} from "./DesignPicker";
import {designLayers, layerLabel} from "./designLayers";
import {DESIGN_LIMITS, type DesignLayer, type FastDesign} from "./fastDesign";
import {chooseWorld,generatedTerrain,LANDSCAPES,setGeneration,TERRAIN_LIMITS,worldDefaults,worldLimits,type TerrainSettings} from "./landscape";
import {worlds} from "../designCatalog";
import {useShortcuts} from "./useShortcuts";
import {metres, type Studio, type Tool} from "./useStudio";
import styles from "./StudioPanel.module.css";

const workspaces = [["layout","Layout"],["design","Design"]] as const;
const terrainModes = [["keep","Keep terrain"],["generate","Generate terrain"]] as const;
const tools = [
  ["select","Select","V","Click a point or the road to change it. Drag the road to bend it"],
  ["move","Move","M","Drag a whole section without bending it (also Shift-drag)"],
  ["points","Points","P","Click to place points"],
  ["freehand","Freehand","H","Drag to sketch the road"],
  ["cut","Cut","C","Click the road to cut it into sections"],
] as const;
const shapes = [
  ["auto", "Auto", "M2 16C8 16 7 4 14 4S21 16 28 16"],
  ["line", "Straight","M2 16 28 4"],
  ["bezier","Bézier","M2 16C3 -2 27 22 28 4 M2 16 3 3 M28 4 27 17"],
  ["arc","Arc","M2 16A13 13 0 0 1 28 16"],
  ["spiral","Spiral","M2 17C2 4 17 0 24 6S25 19 19 16Q15 14 18 11"],
] as const;

const edgeSides = [["left","Left"],["right","Right"],["both","Both"]] as const;
const edgeSurfaces = [["auto","Automatic"],["asphalt","Asphalt"],["gravel","Gravel"],["grass","Grass"]] as const;
const switches = [["auto","Automatic"],["on","On"],["off","Off"]] as const;

/** One titled group of controls, as in the Editor's sidebar. It always keeps its place. While it does not apply it is off. */
function Group({title,label,actions,off=false,children}: {title:ReactNode; label:string; actions?:ReactNode; off?:boolean; children:ReactNode}) {
  return <section className={styles.block} aria-label={label}>
    <div className={styles.row}><h3>{title}</h3>{actions}</div>
    <fieldset disabled={off} className={styles.fields}>{children}</fieldset>
  </section>;
}

/** One button of a group, with its picture and the key that presses it. */
function Pick({name,icon,shortcut,on,title,...rest}: {name:string; icon?:ReactNode; shortcut?:string; on?:boolean; title?:string; disabled?:boolean; onClick:()=>void}) {
  return <button type="button" aria-pressed={on} title={title && shortcut ? title+" ("+shortcut+")" : title} {...rest}>
    {icon}<span>{name}</span>{shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
  </button>;
}
/** A small button that returns a value to the default. */
const Reset = ({title,disabled,onClick}: {title:string; disabled:boolean; onClick:()=>void}) =>
  <button type="button" className={styles.small} title={title} disabled={disabled} onClick={onClick}>Reset</button>;
// The tilt that a side starts with, in degrees: noticeable, and usual for a country road bend.
const FIRST_BANK = 3;

/** How far the road leans, and which side is higher. Neither side is on while the road is level. */
function BankField({label,value,set}: {label:string; value:number; set:(bank:number)=>void}) {
  const [side,setSide] = useState(1);
  const up = Math.sign(value) || side;
  const raise = (way:number) => { setSide(way); set(Math.sign(value)===way ? 0 : way*(Math.abs(value) || FIRST_BANK)); };
  return <div className={styles.stack}>
    <div className={styles.row}>Bank angle
      <NumberBox label={label} value={Math.abs(value)} min={0} max={BANK} suffix="°" set={v=>set(up*v || 0)}/>
    </div>
    <div className={styles.picker} role="group" aria-label={label+" side"}>
      <Pick name="Left up" on={value>0} title="The left side is higher. Click again for a level road" onClick={()=>raise(1)}/>
      <Pick name="Right up" on={value<0} title="The right side is higher. Click again for a level road" onClick={()=>raise(-1)}/>
    </div>
  </div>;
}

const Shape = ({path}: {path:string}) =>
  <svg viewBox="0 0 30 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>;

function LayerControls({design,apply}:{design:FastDesign;apply:(value:FastDesign)=>void}) {
  const {world,roadside,hidden=[],...rest}=design;
  const layers=designLayers(world);
  const showAll=layers.scenery.some(key=>hidden.includes(key));
  function setVisible(keys:DesignLayer[],visible:boolean) {
    const next=hidden.filter(key=>!keys.includes(key));
    if (!visible) next.push(...keys);
    const base={...rest,world,roadside};
    apply(next.length ? {...base,hidden:next} : base);
  }
  function switches(keys:DesignLayer[],disabled=false) {
    return <div className={styles.layers}>{keys.map(key=>{
      const checked=!hidden.includes(key);
      return <button key={key} type="button" className={styles.layer} role="switch" aria-checked={checked && !disabled}
        disabled={disabled} onClick={()=>setVisible([key],!checked)}>
        {layerLabel(world,key)}<span aria-hidden="true"/>
      </button>;
    })}</div>;
  }
  return <>
    <div className={styles.layerGroup} role="group" aria-label="Scenery">
      <div className={styles.row}>
        Scenery
        <button className={styles.all} onClick={()=>setVisible(layers.scenery,showAll)}>
          {showAll ? "Show all" : "Hide all"}</button>
      </div>
      {switches(layers.scenery)}
    </div>
    <div className={styles.layerGroup} role="group" aria-label="Roadside objects">
      <div className={styles.row}>
        Roadside
        <OptionSwitch label="Roadside" checked={roadside} onToggle={()=>apply({...design,roadside:!roadside})}/>
      </div>
      {switches(generatedTerrain(design) ? ["edges",...layers.roadside] : layers.roadside,!roadside)}
    </div>
  </>;
}

function FastDesignControls({model}:{model:Studio}) {
  const {plan,change}=model;
  const active=plan.fastDesign;
  const generating=!!generatedTerrain(active);
  const apply=(fastDesign?:FastDesign,live=false)=>change({...plan,fastDesign},live);
  const [min,max]=DESIGN_LIMITS.density;
  return <section className={styles.block} aria-label="Fast Design">
    <div className={styles.row}>
      <h3>Fast Design</h3>
      {active && <button className={styles.small} aria-label="Remove design" onClick={()=>apply()}>
        <Icon name="trash" size={14}/>Remove</button>}
    </div>
    <DesignPicker world={active?.world} choose={world=>{
      if (world!==active?.world) apply(chooseWorld(active,world));
    }}/>
    {active ? <>
      <div role="group" aria-label="Terrain source" className={styles.stack}>
        <Seg choices={terrainModes} value={generating ? "generate" : "keep"} className={styles.terrainMode}
          onChoose={mode=>{
            const enabled=mode==="generate";
            if (enabled!==generating) apply(setGeneration(active,enabled));
          }}/>
        <p className={styles.note}>{LANDSCAPES[active.world].feature}.
          {generating ? " Your original terrain is saved." : " Generate around your existing road."}</p>
      </div>
      <div className={styles.stack}>
        <div className={styles.row}>Scenery density
          <NumberBox label="Scenery density" value={active.density} min={min} max={max} step={1} suffix="%"
            set={density=>apply({...active,density})}/>
        </div>
        <Slider label="Adjust scenery density" min={min} max={max} value={active.density}
          set={(density,live)=>apply({...active,density},live)}/>
      </div>
      <LayerControls design={active} apply={apply}/>
      <div className={styles.row}>
        <button className={styles.small} onClick={()=>apply({...active,seed:active.seed%DESIGN_LIMITS.seed[1]+1})}>
          <Icon name="cycle" size={14}/>Shuffle scenery</button>
        <span className={styles.metrics}>Variation {active.seed}</span>
      </div>
    </> : <p className={styles.note}>Choose a design, then keep your terrain or generate a landscape around your road.</p>}
  </section>;
}

function TerrainControls({model}:{model:Studio}) {
  const {plan,terrain,change}=model;
  const generated="enabled" in terrain;
  const deck=terrain.form==="space";
  const limits=generated ? worldLimits(terrain.form) : TERRAIN_LIMITS;
  const labels=generated ? LANDSCAPES[terrain.form] : undefined;
  const update=(patch:Partial<Omit<TerrainSettings,"form">>,preview=false)=>{
    if (generated) change({...plan,fastDesign:{...plan.fastDesign!,generated:{...terrain,...patch}}},preview);
    else change({...plan,terrain:{...terrain,...patch}},preview);
  };
  const reset=()=>generated ? update(worldDefaults(terrain.form)) : change({...plan,terrain:undefined});
  const dimension=(key:"width"|"relief"|"scale"|"blend",label:string)=>{
    const [min,max]=limits[key];
    const set=(value:number,live=false)=>update({[key]:value},live);
    return <div className={styles.stack}>
      <div className={styles.row}>{label}
        <NumberBox label={label} value={terrain[key]} min={min} max={max} step={1} suffix="m" set={set}/>
      </div>
      <Slider label={"Adjust "+label.toLowerCase()} min={min} max={max} value={terrain[key]} set={set}/>
    </div>;
  };
  return <>
    <section className={styles.block} aria-label="Terrain">
      <div className={styles.row}>
        <h3>{generated ? worlds[terrain.form].name+(deck ? " deck" : " terrain") : "Terrain"}</h3>
        <button type="button" className={styles.small} aria-label="Reset terrain" disabled={!generated && !plan.terrain}
          onClick={reset}><Icon name="cycle" size={14}/>Reset</button>
      </div>
      {!generated && <LandscapePicker value={terrain.form}
        choose={form=>{if (terrain.form!==form) change({...plan,terrain:{...terrain,form}});}}/>}
      {dimension("width",deck ? "Deck shoulder" : "Terrain width")}
      {dimension("blend",deck ? "Deck depth" : "Slope width")}
      <p className={styles.note}>{deck ? "The shoulder extends past each road edge. Depth sets the thickness of the deck."
        : "Width extends past the road on both sides. A wider slope softens cuts and embankments."}</p>
    </section>
    {terrain.form!=="flat" && <section className={styles.block} aria-label="Landform">
      <div className={styles.row}>
        <h3>{deck ? "Asteroid belt" : "Relief"}</h3>
        <button className={styles.icon} aria-label="Previous variation" onClick={()=>update({seed:terrain.seed===1 ? TERRAIN_LIMITS.seed[1] : terrain.seed-1})}>
          <Icon name="left"/></button>
        <span className={styles.metrics}>Variation {terrain.seed}</span>
        <button className={styles.icon} aria-label="Next variation" onClick={()=>update({seed:terrain.seed%TERRAIN_LIMITS.seed[1]+1})}>
          <Icon name="right"/></button>
      </div>
      {dimension("relief",labels?.height ?? "Hill height")}
      {dimension("scale",labels?.spacing ?? "Hill size")}
    </section>}
  </>;
}

const QUARTER = {kind:"arc",sweep:90} as const;
/** The angle of an arc or spiral, and how fast a spiral tightens. */
function Turn({model, shape:own}: {model:Studio; shape?:Curve}) {
  const {plan, section, change} = model;
  const turning = own?.kind==="arc" || own?.kind==="spiral", winding = own?.kind==="spiral";
  const shape: Extract<Curve,{kind:"arc"|"spiral"}> = turning ? own : QUARTER;
  // An angle entered by hand holds, even where it breaks the joint to a fixed neighbour.
  const bend = (value:number):Curve => {
    if (shape.kind === "spiral") return {...shape,sweep:value};
    const free = fitArc(applyCurve(plan,section,{kind:"arc",sweep:value,fit:{ratio:1}}),section).nodes[section].curve;
    return "sweep" in free && Math.abs(free.sweep-value)<1e-6 ? free : {kind:"arc",sweep:value};
  };
  const apply = (curve:Curve, preview=false) => change(applyCurve(plan,section,curve),preview);
  const sweep = (value:number, preview=false) => apply(bend(value*Math.sign(shape.sweep)),preview);
  const wind = (ratio:number, preview=false) => apply({kind:"spiral",sweep:shape.sweep,ratio},preview);
  const ratio = shape.kind === "spiral" ? shape.ratio : 1/PHI;
  const opening = ratio > 1, factor = opening ? ratio : 1/ratio;
  const golden = winding && Math.abs(factor - PHI) < 1e-6;
  return <>
    <fieldset className={styles.stack} disabled={!turning} title={turning ? undefined : "For Arc and Spiral"}>
      <div className={styles.row}>
        <button className={styles.small} type="button" aria-label="Flip bend" title="Flip bend"
          onClick={() => apply(bend(-shape.sweep))}><Icon name="flip"/>{shape.sweep > 0 ? "Right" : "Left"}</button>
        <span className={styles.caption}>Sweep</span>
        <NumberBox label="Sweep angle" min={1} max={330} step={1} value={Math.abs(shape.sweep)} suffix="°" set={sweep}/>
      </div>
      <Slider label="Adjust sweep" min={1} max={330} value={Math.abs(shape.sweep)} set={sweep}/>
    </fieldset>
    <fieldset className={styles.stack} disabled={!winding} title={winding ? undefined : "For Spiral"}>
      <div className={styles.picker}>
        <Pick name="Tighten" on={winding && !opening} onClick={()=>wind(1/factor)}/>
        <Pick name="Open out" on={winding && opening} onClick={()=>wind(factor)}/>
      </div>
      <div className={styles.row}>
        <button type="button" className={styles.gold} aria-label="Golden spiral" aria-pressed={golden}
          title="Golden spiral · radius changes by the golden ratio per 90°"
          onClick={() => wind(opening ? PHI : 1/PHI)}>φ Golden</button>
        <span className={styles.caption}>Ratio / 90°</span>
        <NumberBox label="Radius factor" value={factor} min={1.01} max={3} step={.001} suffix="×"
          set={v => wind(opening ? v : 1/v)}/>
      </div>
      <Slider label="Adjust spiral ratio" min={1.01} max={3} step={.01} value={factor}
        set={(v,preview) => wind(opening ? v : 1/v,preview)}/>
    </fieldset>
  </>;
}

function SectionSettings({model}: {model:Studio}) {
  const {plan, section, selectedNode, road, surface, select} = model;
  const n = road.sections.length, i = selectedNode<0 ? section : -1;
  const on = i>=0 && !plan.nodes[i].gap;
  const part = road.sections[i], shape = on ? plan.nodes[i].curve : undefined;
  // Corners are edited as points. Step over them from one stretch of road to the next.
  const step = (delta:number) => {
    let k = section<0 && delta<0 ? 0 : section;
    const from = k;
    do k = (k+n+delta)%n; while (k!==from && plan.nodes[k].curve.kind==="corner");
    select({section:k, t:.5});
  };
  const radius = on ? surface.parts[i].radius : Infinity;
  const {width,bank} = on ? crossSection(plan,i,.5) : {width:plan.width,bank:0};
  const choose = (kind: (typeof shapes)[number][0]) => {
    // Arc once more brings an angle entered by hand back to the neighbours.
    if (!shape || kind === shape.kind && kind !== "arc") return;
    const sweep = "sweep" in shape ? shape.sweep : suggestedSweep(part);
    const curve: Curve = kind === "bezier" ? handles(part) :
      kind === "spiral" ? {kind,sweep,ratio:1/PHI} : kind === "arc" ? {kind,sweep,fit:{ratio:1}} : {kind};
    model.change(fitArc(applyCurve(plan,i,curve),i));
  };
  useShortcuts(model.active && on,Object.fromEntries(shapes.map(([kind],k)=>[k+1,()=>choose(kind)])));
  return <Group label="Section settings" off={!on} title={i<0 ? "Section" : <>{on ? "Section" : "Gap"} {i+1} <span>/ {n}</span></>} actions={<>
      <button className={styles.icon} title="Previous section" aria-label="Previous section" disabled={n < (i<0 ? 1 : 2)}
        onClick={() => step(-1)}><Icon name="left"/></button>
      <button className={styles.icon} title="Next section" aria-label="Next section" disabled={n < (i<0 ? 1 : 2)}
        onClick={() => step(1)}><Icon name="right"/></button>
    </>}>
    <div className={styles.picker}>
      {shapes.map(([kind,name,path],k) => <Pick key={kind} name={name} icon={<Shape path={path}/>} shortcut={String(k+1)}
        on={shape?.kind===kind} onClick={()=>choose(kind)}/>)}
    </div>
    <Turn model={model} shape={shape}/>
    <span className={styles.metrics}>{!on ? "Select a stretch of road" : metres(part.length)+(shape && twoRadii(shape,part) ?
      " · R "+metres(curveAt(part,0).radius)+" → "+metres(curveAt(part,1).radius) :
      Number.isFinite(radius) && radius < 1e6 ? " · Min R "+metres(radius) : "")}</span>
    <div className={styles.row}>Width
      <Reset title="Use the width of the whole track" disabled={!on || [i,next(plan,i)].every(k=>plan.nodes[k].width===undefined)}
        onClick={()=>model.change(patchSection(plan,i,{width:undefined}))}/>
      <NumberBox label="Section width" value={width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m"
        set={value=>model.change(patchSection(plan,i,{width:value}))}/>
    </div>
    <div className={styles.thirds} role="group" aria-label="Runs on">
      <Pick name="Ground" on={on && !plan.nodes[i].structure} title="The ground follows the road" onClick={()=>model.change(setStructure(plan,i,undefined))}/>
      <Pick name="Bridge" on={on && plan.nodes[i].structure==="bridge"} title="The road runs on a bridge and the ground stays below. Cut the road first for a shorter one"
        onClick={()=>model.change(setStructure(plan,i,"bridge"))}/>
      <Pick name="Tunnel" on={on && plan.nodes[i].structure==="tunnel"} title="The road runs in a tunnel and the ground stays above. Cut the road first for a shorter one"
        onClick={()=>model.change(setStructure(plan,i,"tunnel"))}/>
    </div>
    <BankField label="Section bank angle" value={bank} set={value=>model.change(patchSection(plan,i,{bank:value}))}/>
  </Group>;
}

/** Shoulder, runoff, kerb and barrier beside the selected section, for one side or both. */
function EdgeSettings({model}: {model:Studio}) {
  const {plan,section:i,selectedNode,edgeSide:sides,change} = model;
  const world = edgeWorld(plan.fastDesign);
  // The road beside a plain point belongs to its two sections.
  const on = i>=0 && !plan.nodes[i].gap && (selectedNode<0 || plan.nodes[selectedNode].curve.kind==="corner");
  const {left={},right={}} = on ? plan.nodes[i].edges ?? {} : {}, edge = on ? edgeOf(plan,i,sides) : {};
  // Both sides together show a value only where they agree.
  const mixed = (key:keyof Edge) => sides==="both" && left[key]!==right[key];
  const entered = (key:keyof Edge) => sides!=="right" && left[key]!==undefined || sides!=="left" && right[key]!==undefined;
  const set = (patch:Edge,live=false) => change(setEdge(plan,i,sides,patch),live);
  const size = (key:"shoulder"|"width",name:string,label:string,hint:string,value:number,range:readonly [number,number]) => {
    const resize = (v:number,live=false) => set({[key]:v},live);
    return <div className={styles.stack} title={hint}>
      <div className={styles.row}>{name}
        <Reset title="Use the automatic width" disabled={!entered(key)} onClick={()=>set({[key]:undefined})}/>
        <NumberBox label={label} value={value} min={range[0]} max={range[1]} step={.5} suffix="m" set={resize}/>
      </div>
      <Slider label={"Adjust "+label.toLowerCase()} value={value} min={range[0]} max={range[1]} step={.5} set={resize}/>
    </div>;
  };
  const toggle = (key:"kerb"|"barrier",label:string,hint:string) => <div className={styles.row} role="group" aria-label={label} title={hint}>
    <span className={styles.name}>{label}</span>
    <Seg className={styles.switch} choices={switches} value={!on || mixed(key) ? null : edge[key]===undefined ? "auto" : edge[key] ? "on" : "off"}
      onChoose={value=>set({[key]:value==="auto" ? undefined : value==="on"})}/>
  </div>;
  const tight = on && model.strips.some(s=>s.section===i && s.tight.length && (sides==="both" || s.side===sides));
  return <Group title="Road edges" label="Road edges" off={!on}>
    <div className={styles.thirds} role="group" aria-label="Side">
      {edgeSides.map(([value,name])=><Pick key={value} name={name} on={sides===value} onClick={()=>model.setEdgeSide(value)}/>)}
    </div>
    {size("shoulder","Shoulder","Shoulder width","Asphalt directly beside the road",on ? edgeShoulder(plan,i,sides) : 0,SHOULDER_WIDTH)}
    {size("width","Runoff","Runoff width","The strip behind the shoulder",on ? edgeWidth(plan,i,sides) : 0,EDGE_WIDTH)}
    <div className={styles.picker} role="group" aria-label="Runoff surface">
      {edgeSurfaces.map(([value,name])=><Pick key={value} name={name} on={on && !mixed("surface") && (edge.surface ?? "auto")===value}
        onClick={()=>set({surface:value==="auto" ? undefined : value})}/>)}
    </div>
    {toggle("kerb","Kerb","Red and white kerb along the road")}
    {toggle("barrier","Barrier","Guard rail or wall at the outside of the runoff")}
    {tight && <p className={styles.tight}>Too wide in places. The runoff narrows where the plan shows a red line.</p>}
    <p className={styles.note}>{world ? "Automatic follows the "+worlds[world].name+" design." :
      "Automatic adds nothing here. A design with generated terrain brings its own edges."}</p>
  </Group>;
}

function PointSettings({model}: {model:Studio}) {
  const {plan, road, change, select, selectedNode:i} = model;
  const on = i>=0, p = plan.nodes[i], corner = p?.curve.kind==="corner" ? p.curve : null, at = corner?.at ?? p ?? {x:0,y:0};
  const h = !on ? 0 : plan.levels.find(key => key.node === p.id && !key.t)?.h ?? model.elevation.at(road.sections[i]?.s ?? road.length).height;
  const draft = !on || corner ? null : makeCorner(plan,i);
  const move = (x:number,y:number) => change(movePoint(plan,i,{x:p.x+x-at.x,y:p.y+y-at.y}));
  const curve = () => {
    if (!corner) return;
    const next = dissolve(plan,i);
    if (change(next)) select({point:next.nodes.findIndex(node=>node.id===p.id)});
  };
  const sharpen = () => { if (draft) change(draft); };
  useShortcuts(model.active && on,{1:curve,2:sharpen});
  return <Group label="Point settings" off={!on} title={on ? (corner ? "Corner " : "Point ")+pointNumber(plan,i) : "Point"}>
    <div className={styles.picker}>
      <Pick name="Curve" icon={<Shape path="M3 17C14 17 15 3 27 3"/>} shortcut="1" on={on && !corner} title="The road bends through this point" onClick={curve}/>
      <Pick name="Corner" icon={<Shape path="M4 17H17Q21 17 21 13V3"/>} shortcut="2" on={!!corner} disabled={!corner && !draft}
        title={corner || draft ? "Turn sharply, as at a street corner" : "A corner needs road on both sides and a turn between 5° and 150°"} onClick={sharpen}/>
    </div>
    <div className={styles.row}>
      X <NumberBox label="Point X" value={at.x} min={-1e7} max={1e7} suffix="m" set={x => move(x,at.y)}/>
      Y <NumberBox label="Point Y" value={at.y} min={-1e7} max={1e7} suffix="m" set={y => move(at.x,y)}/>
    </div>
    <div className={styles.row}>Width
      <Reset title="Use the width of the whole track" disabled={p?.width===undefined} onClick={() => change(patchPoint(plan,i,{width:undefined}))}/>
      <NumberBox label="Point width" value={p?.width ?? plan.width} min={WIDTH[0]} max={WIDTH[1]} suffix="m"
        set={width => change(patchPoint(plan,i,{width}))}/>
    </div>
    <BankField label="Bank angle" value={p?.bank ?? 0} set={bank => change(patchPoint(plan,i,{bank}))}/>
    <div className={styles.row}>Elevation
      <NumberBox label="Point elevation" value={h} min={-10000} max={10000} suffix="m" set={height => change(model.raise(i,0,height))}/>
    </div>
  </Group>;
}

/** The selected mark in the elevation profile. */
function LevelSettings({model}: {model:Studio}) {
  const {plan,level,change,select} = model;
  return <Group title="Height mark" label="Height mark" off={!level} actions={
    <button className={styles.icon} title="Remove height" aria-label="Remove height" disabled={!level} onClick={model.erase}><Icon name="trash"/></button>}>
    <div className={styles.row}>Height
      <NumberBox label="Elevation height" value={level?.h ?? 0} min={-10000} max={10000} suffix="m" set={h => {
        const i = plan.nodes.findIndex(p => p.id === level!.node);
        const draft = model.raise(i,level!.t,h);
        if (change(draft)) select({level:draft.levels.at(-1)!});
      }}/>
    </div>
    <p className={styles.note}>Drag in the profile below to change height or distance. Right-click a mark to remove it.</p>
  </Group>;
}

function TrackGroup({model}: {model:Studio}) {
  const {plan,change,select} = model;
  const close = (closed:boolean) => {
    if (closed===plan.closed) return;
    if (change({...plan,closed}) && closed) model.setTool("select");
    select(null);
  };
  return <Group title="Track" label="Track">
    <div className={styles.picker}>
      <Pick name="Route" on={!plan.closed} title="A road from start to finish" onClick={()=>close(false)}/>
      <Pick name="Circuit" on={plan.closed} title="A closed lap" onClick={()=>close(true)}/>
      <Pick name="Reverse" icon={<Icon name="reverse" size={16}/>} title="Reverse driving direction" disabled={plan.nodes.length<2}
        onClick={()=>{change(reverse(plan));select(null);}}/>
    </div>
    <div className={styles.stack}>
      <div className={styles.row}>Road width <span className={styles.metrics}>Whole track</span>
        <NumberBox label="Road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5} suffix="m" set={width => change({...plan,width})}/>
      </div>
      <Slider label="Adjust road width" value={plan.width} min={WIDTH[0]} max={WIDTH[1]} step={.5}
        set={(width,live) => change({...plan,width},live)}/>
    </div>
  </Group>;
}

/** What can be done with the road, whatever is selected. */
function DrawGroup({model}: {model:Studio}) {
  const {plan,tool} = model;
  const empty = !plan.nodes.length, short = plan.nodes.length<2;
  const take = (value:Tool) => {
    if (value==="cut" && short) return;
    // The same key or button puts a tool down again.
    model.setTool(value===tool && !empty ? "select" : value);
    if (value==="cut") model.select(null);
  };
  useShortcuts(model.active,{...Object.fromEntries(tools.map(([value,,key])=>[key.toLowerCase(),()=>take(value)])),j:model.canMerge && model.join});
  return <Group title="Draw" label="Draw">
    <div className={styles.picker}>
      {tools.map(([value,name,key,hint]) => <Pick key={value} name={name} icon={<Icon name={value} size={16}/>} shortcut={key} title={hint}
        on={tool===value} disabled={value==="cut" && short} onClick={()=>take(value)}/>)}
      <Pick name="Merge" icon={<Icon name="merge" size={16}/>} shortcut="J" disabled={!model.canMerge} onClick={model.join}
        title="Join the selected section with the next one, or close a gap"/>
      <Pick name="Delete" icon={<Icon name="trash" size={16}/>} shortcut="X" disabled={!model.erasable} onClick={model.erase}
        title="Delete the selected section or point"/>
    </div>
    <div className={styles.stack} title="Simplifies the next Freehand line when you release the mouse">
      <div className={styles.row}>Freehand smoothing <span className={styles.metrics}>{model.smoothing}</span></div>
      <Slider label="Freehand smoothing" value={model.smoothing} min={1} max={16} set={model.setSmoothing}/>
      <div className={styles.ends}><span>Every wiggle</span><span>Fewer points</span></div>
    </div>
    <p className={styles.note}>{tool === "freehand" ? "Drag to sketch. Release to turn your line into editable points." :
      tool === "cut" ? "Click the road to cut it into sections. Then delete a piece with X, or join pieces again with J." :
      tool === "points" ? "Click to place points. Press Esc when you are done." :
      tool === "move" ? "Drag a section to move it with both its points." : empty ? "Choose Points or Freehand to draw." :
      "Drag the road to bend it. Alt frees a paired handle. Drag the outer line of a road edge to change its width."}</p>
  </Group>;
}

/** A small editable course for trying out the layout tools. Pure. */
function example() {
  const plan = add({...blank(), closed:true, name:"Summit loop"}, [
    [-310,170],[180,170],[300,80],[230,-35],[340,-170],[70,-220],[-50,-75],[-180,-130],[-335,-20],
  ].map(([x,y])=>({x,y})));
  return setLevel(setLevel(applyCurve(plan,0,{kind:"line"}),4,.3,28),7,.4,-6);
}

export function StudioPanel({model,...installation}: {model:Studio} & Installation) {
  const file = useRef<HTMLInputElement>(null);
  const {plan, change, replace} = model;
  return <div className={styles.panel} data-studio-controls="">
    <div className={styles.row}>
      <Seg choices={workspaces} value={model.design ? "design" : "layout"} className={styles.steps}
        tabs={{label:"Track Studio tools",buttonPrefix:"studio-tab-",panelPrefix:"studio-tools-"}}
        disabledChoice={model.road.length ? undefined : "design"}
        onChoose={step=>model.switchMode(step==="design")}/>
      <button className={styles.icon} aria-label="New layout" title="New layout" onClick={() => replace(blank())}><Icon name="new"/></button>
      <button className={styles.icon} aria-label="Open layout" title="Open layout" onClick={() => file.current?.click()}><Icon name="open"/></button>
      <button className={styles.icon} aria-label="Save layout" title="Save layout file (Ctrl+S)" onClick={model.save}><Icon name="save"/></button>
      <input type="file" ref={file} data-testid="studio-file" hidden accept=".json,application/json"
        onChange={event => {
          const chosen = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (chosen) void model.open(chosen);
        }}/>
    </div>
    <div className={styles.row}>
      <input type="text" aria-label="Layout name" placeholder="Layout name" maxLength={120} value={plan.name}
        onChange={e => change({...plan,name:e.target.value},true)}
        onBlur={() => change(plan)} onKeyDown={e => {if (e.key==="Enter") e.currentTarget.blur();}}/>
      <ExportDialog model={model} {...installation}/>
    </div>
    <div role="tabpanel" className={styles.content} id={"studio-tools-"+(model.design ? "design" : "layout")}
      aria-labelledby={"studio-tab-"+(model.design ? "design" : "layout")}>
    {model.design ? <><FastDesignControls model={model}/><TerrainControls model={model}/></> : <>
    <TrackGroup model={model}/>
    <DrawGroup model={model}/>
    {!plan.nodes.length && <button type="button" className={styles.example} onClick={() => replace(example())}>
      <svg viewBox="0 0 75 50" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 43H56 Q73 42 61 27 Q56 22 67 15 Q76 6 50 5 C42 5 38 24 29 18 Q13 8 6 26 Q1 43 12 43Z" /></svg>
      <span><b>Try an example</b>Summit loop · Circuit</span><Icon name="right" />
    </button>}
    <PointSettings model={model}/>
    <SectionSettings model={model}/>
    <EdgeSettings model={model}/>
    </>}
    <LevelSettings model={model}/>
    </div>
  </div>;
}
