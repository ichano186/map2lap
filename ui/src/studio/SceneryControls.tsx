import type {CSSProperties} from "react";
import {designLayers, layerLabel} from "./designLayers";
import {DEFAULT_DESIGN, DESIGN_LIMITS, setLayerDensity, setSceneryDensity, type DesignLayer, type FastDesign, type SceneryLayer} from "./fastDesign";
import {generatedTerrain} from "./landscape";
import {NumberBox, Slider} from "./StudioFields";
import {Icon} from "./StudioIcons";
import styles from "./SceneryControls.module.css";

type Props={design:FastDesign;apply:(value:FastDesign,preview?:boolean)=>void};
type Density={label:string;value:number;set:(value:number,preview?:boolean)=>void};
const [min,max]=DESIGN_LIMITS.density;
const [first,last]=DESIGN_LIMITS.seed;

/** Mark the default on the overall scale and the overall value on each layer. */
function DensityRange({label,value,set,reference=DEFAULT_DESIGN.density,linked}:Density & {reference?:number;linked?:boolean}) {
  const position=(v:number)=>100*(v-min)/(max-min)+"%";
  const style={"--fill":position(value),"--mark":position(reference)} as CSSProperties;
  const state=linked===undefined ? "" : linked ? ", linked to overall density" : ", custom density";
  return <div className={styles.range} style={style}>
    <Slider label={"Adjust "+label} min={min} max={max} value={value} set={set} valueText={value+"%"+state}/>
  </div>;
}

function DensityBox({label,value,set}:Density) {
  return <NumberBox label={label} min={min} max={max} value={value} step={1} suffix="%" set={set}/>;
}

function DensityLayer({design,apply,layer,setVisible}:Props & {layer:SceneryLayer;setVisible:(shown:boolean)=>void}) {
  const name=layerLabel(design.world,layer),shown=!design.hidden?.includes(layer);
  const level=design.layerDensity?.[layer],linked=level===undefined;
  const field:Density={label:name+" density",value:level ?? design.density,
    set:(value,live)=>apply(setLayerDensity(design,layer,value),live)};
  return <div className={styles.layer} data-linked={linked}>
    <button type="button" className={styles.visibility} role="switch" aria-checked={shown}
      title={(shown ? "Hide " : "Show ")+name} onClick={()=>setVisible(!shown)}>
      <Icon name={shown ? "eye" : "eyeOff"} size={17}/>{name}
    </button>
    <fieldset disabled={!shown} className={styles.density}>
      <DensityRange {...field} reference={design.density} linked={linked}/>
      <DensityBox {...field}/>
      <button type="button" className={styles.link} aria-label={(linked ? "Unlink " : "Reset ")+field.label}
        title={linked ? "Keep "+name+" at "+design.density+"% when overall density changes"
          : "Link "+name+" to overall density ("+design.density+"%)"}
        onClick={()=>apply(setLayerDensity(design,layer,linked ? design.density : undefined))}>
        <Icon name={linked ? "link" : "unlink"} size={16}/>
      </button>
    </fieldset>
  </div>;
}

export function SceneryControls({design,apply}:Props) {
  const {world,roadside,hidden=[],...rest}=design;
  const {scenery,roadside:fixtures}=designLayers(world);
  const road:DesignLayer[]=generatedTerrain(design) ? ["edges",...fixtures] : fixtures;
  const custom=scenery.filter(key=>design.layerDensity?.[key]!==undefined);
  const linked=scenery.length-custom.length;
  const showAll=scenery.some(key=>hidden.includes(key));
  const overall:Density={label:"Scenery density",value:design.density,
    set:(value,live)=>apply(setSceneryDensity(design,value),live)};
  function setVisible(keys:DesignLayer[],visible:boolean) {
    const next=hidden.filter(key=>!keys.includes(key));
    if (!visible) next.push(...keys);
    const base={...rest,world,roadside};
    apply(next.length ? {...base,hidden:next} : base);
  }
  // Other designs can have additional custom layers. Only relink those offered here.
  const linkAll=()=>apply(custom.reduce((next,key)=>setLayerDensity(next,key),design));
  const vary=(seed:number)=>apply({...design,seed:Math.round(seed)});
  return <div className={styles.controls}>
    <div role="group" aria-label="Scenery" className={styles.scenery}>
      <div className={styles.heading}>
        Scenery density
        <DensityBox {...overall}/>
        <button type="button" className={styles.link} aria-label="Reset overall density"
          title="Reset overall density to 100%" disabled={design.density===DEFAULT_DESIGN.density}
          onClick={()=>overall.set(DEFAULT_DESIGN.density)}>
          <Icon name="cycle" size={16}/>
        </button>
      </div>
      <DensityRange {...overall}/>
      <div className={styles.toolbar}>
        <span className={styles.summary} title="Linked layers follow the overall density">
          {scenery.length===1 ? (linked ? "Layer linked" : "Layer unlinked") : linked+" of "+scenery.length+" layers linked"}
        </span>
        <button type="button" className={styles.action} disabled={!custom.length} onClick={linkAll}
          title={"Set all layers in this design to the overall density ("+design.density+"%)"}>
          <Icon name="link" size={15}/>Link all
        </button>
        <button type="button" className={styles.action} onClick={()=>setVisible(scenery,showAll)}>
          <Icon name={showAll ? "eye" : "eyeOff"} size={16}/>{showAll ? "Show all" : "Hide all"}
        </button>
      </div>
      <div className={styles.layers}>
        {scenery.map(key=><DensityLayer key={key} layer={key} design={design} apply={apply}
          setVisible={shown=>setVisible([key],shown)}/>)}
      </div>
    </div>
    <div className={styles.roadside} role="group" aria-label="Roadside objects">
      <button type="button" className={styles.mainSwitch} role="switch" aria-label="Roadside" aria-checked={roadside}
        onClick={()=>apply({...design,roadside:!roadside})}>
        Roadside<span>{roadside ? "On" : "Off"}</span>
      </button>
      <div className={styles.objects}>
        {road.map(key=>{
          const checked=!hidden.includes(key);
          return <button key={key} type="button" role="switch" className={styles.object} disabled={!roadside}
            aria-checked={checked} onClick={()=>setVisible([key],!checked)}>
            <span><Icon name="check" size={14}/></span>{layerLabel(world,key)}
          </button>;
        })}
      </div>
    </div>
    <div className={styles.variation}>
      <div>Variation <NumberBox label="Scenery variation" value={design.seed} min={first} max={last} step={1} suffix="" set={vary}/></div>
      <button type="button" className={styles.shuffle} aria-label="Shuffle scenery" title="Shuffle scenery"
        onClick={()=>vary(design.seed===last ? first : design.seed+1)}>
        <Icon name="shuffle" size={16}/><span>Shuffle<span> scenery</span></span>
      </button>
    </div>
  </div>;
}
