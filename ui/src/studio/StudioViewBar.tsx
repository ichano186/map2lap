import {useEffect, useRef, type RefObject} from "react";
import {Seg} from "../components/Seg";
import {Icon} from "./StudioIcons";
import type {Studio} from "./useStudio";
import styles from "./StudioViewBar.module.css";

const views = [["3d","3D"],["plan","2D"]] as const;

/** Which view, the whole track in it, and what it shows, above the view itself. These are preferences outside the layout and its history. A switch that has nothing
 * to show here is greyed out. */
export function StudioViewBar({model,warning}: {model:Studio; warning?:RefObject<HTMLButtonElement|null>}) {
  const {plan,road,showHeights,showGrid,showTerrain,design,preview3D,canPreviewNight} = model;
  const host = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if (!model.active) return;
    // On a narrow stage the problem button moves below the switches. Keep both
    // rows reachable while a persistent notification (e.g. offline saving) is visible.
    const page = document.documentElement.style, bar = host.current!;
    const watch = new ResizeObserver(()=>{
      const bottom=Math.max(bar.getBoundingClientRect().bottom,warning?.current?.getBoundingClientRect().bottom ?? 0);
      page.setProperty("--toast-top",bottom+10+"px");
    });
    watch.observe(bar.parentElement!);
    return () => { watch.disconnect(); page.removeProperty("--toast-top"); };
  },[model.active,warning]);
  const toggle = (name:string,label:string,icon:Parameters<typeof Icon>[0]["name"],hint:string,on:boolean,flip:()=>void,usable=true) =>
    <button type="button" role="switch" aria-label={label} aria-checked={on} title={hint} disabled={!usable} onClick={flip}>
      <Icon name={icon} size={16}/><span>{name}</span></button>;
  return <div ref={host} className={styles.bar} role="toolbar" aria-label="View">
    <div className={styles.group}><Seg className={styles.views} choices={views} value={preview3D ? "3d" : "plan"} onChoose={v=>model.setPreview3D(v==="3d")}/></div>
    <div className={styles.group}><button type="button" aria-label="Fit view" title="Show the whole track (F)" onClick={model.fitView}><Icon name="fit" size={16}/></button></div>
    <div className={styles.group}>
    {toggle("Heights","Elevation colours","heights","Colour the road and profile by elevation",showHeights,model.toggleHeights)}
    {toggle("Terrain","Terrain","terrain",design ? "The terrain always shows in Design" : plan.land ? "Show the land of the opened track" : "Show the terrain from Design while editing the layout",
      showTerrain,()=>model.setTerrainVisible(!showTerrain),!design && !!road.length)}
    {toggle("Vegetation","Vegetation preview","vegetation",showTerrain ? "Show trees and other plants in the view" : "Show the terrain to see vegetation",
      showTerrain && model.objects.showVegetation,model.objects.toggleVegetation,showTerrain)}
    {toggle("Grid","Height grid","grid",showTerrain ? "The ground covers the height grid" : "Show a vertical grid from the 3D road down to ground level",
      showGrid && preview3D,model.toggleGrid,preview3D && !showTerrain)}
    </div>
    <div className={styles.group}>
    {toggle("Night","Night preview","moon",canPreviewNight ? "Preview the lighting after dark. The time of day in the game stays independent." :
      "Show the terrain in 3D to preview the lighting at night",model.night,()=>model.setNight(!model.night),canPreviewNight)}
    </div>
  </div>;
}
