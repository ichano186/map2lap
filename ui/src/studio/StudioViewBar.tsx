import {useEffect, useRef} from "react";
import {Seg} from "../components/Seg";
import {Icon} from "./StudioIcons";
import type {Studio} from "./useStudio";
import styles from "./StudioViewBar.module.css";

const views = [["3d","3D"],["plan","2D"]] as const;

/** What the view shows, above the view itself. These are preferences outside the layout and its history. A switch that has nothing
 * to show here is greyed out. */
export function StudioViewBar({model}: {model:Studio}) {
  const {plan,road,showHeights,showGrid,showTerrain,design,preview3D,imported} = model;
  const host = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!model.active) return;
    // A notification that stays would cover the switches. Let the page's stack begin below them.
    const page = document.documentElement.style, bar = host.current!;
    const watch = new ResizeObserver(()=>page.setProperty("--toast-top",bar.getBoundingClientRect().bottom+10+"px"));
    watch.observe(bar.parentElement!);
    return () => { watch.disconnect(); page.removeProperty("--toast-top"); };
  },[model.active]);
  const lit = preview3D && showTerrain && !!plan.fastDesign;
  const toggle = (name:string,label:string,icon:Parameters<typeof Icon>[0]["name"],hint:string,on:boolean,flip:()=>void,usable=true) =>
    <button type="button" role="switch" aria-label={label} aria-checked={on} title={hint} disabled={!usable} onClick={flip}>
      <Icon name={icon} size={16}/><span>{name}</span></button>;
  return <div ref={host} className={styles.bar} role="toolbar" aria-label="View">
    <Seg className={styles.views} choices={views} value={preview3D ? "3d" : "plan"} onChoose={v=>model.setPreview3D(v==="3d")}/>
    {toggle("Heights","Elevation colours","heights","Colour the road and profile by elevation",showHeights,model.toggleHeights)}
    {toggle("Terrain","Terrain","terrain",imported ? "An opened track shows its own ground" : design ? "The terrain always shows in Design" : "Show the terrain from Design while editing the layout",
      showTerrain || !!imported,()=>model.setTerrainVisible(!showTerrain),!design && !imported && !!road.length)}
    {toggle("Grid","Height grid","grid",showTerrain || imported ? "The ground covers the height grid" : "Show a vertical grid from the 3D road down to ground level",
      showGrid && preview3D && !imported,model.toggleGrid,preview3D && !showTerrain && !imported)}
    {toggle("Night","Night preview","moon",lit ? "Preview the lighting after dark. The time of day in the game stays independent." :
      "For the 3D view of a design with its terrain",model.night && lit,()=>model.setNight(!model.night),lit)}
  </div>;
}
