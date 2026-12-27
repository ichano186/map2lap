import type {Kit} from "../model";
import {islets} from "../coast";
import {fitPlacement, stripPose} from "./conform";
import {heightChange, landOf, type Ground, type HeightChange, type Placement} from "../scenery";
import {burial} from "../scenerySites";
import type {TerrainSites} from "../terrain";
import {asphalt, cover, HEADROOM, newAsphalt, obstructs, occupied, reach} from "./clearance";
import {changedSupport, support} from "./footingChanges";
import {goesIntoSlope, isBuilding, kitKeys, membersOf, modelKey, rockModels, type Picked, type Site} from "./generated";
import {rockTunnels} from "./rocks";
import {fittedPanel,panelOf} from "./panel";
import {around, frame} from "./frame";
import {poseOf, RAISE, SCALE, type ObjectRow, type Objects} from "./objects";

/** Resolve kit members only once per model in a distribution. A later call may have a new library. Pure. */
function resolve(id:string,bank:Kit["models"]) {
  const key=modelKey(id),model=bank[key];
  return {key,model:model && !kitKeys(id).some(k=>!bank[k]) ? model : undefined,building:isBuilding(bank,key)};
}

/** The same ground and clearance test for the catalogue, a design and an edited object.
 * At the start every placement needs its own height and visibility, but no draw members or shadows. */
function footing(sites:TerrainSites,mesh:Ground,bank:Kit["models"],change?:HeightChange,models?:Map<string,ReturnType<typeof resolve>>) {
  const positionsOnly=!!models;
  const ground = landOf(mesh), roads = asphalt(sites);
  const tubes=rockTunnels(sites);
  let checked = !!change || positionsOnly;
  const blocked=(x:number,z:number,base:number,top:number)=>roads(x,z).some(road=>obstructs(base,top,road));
  blocked.reaches=roads.reaches;
  const exposed=(x:number,z:number,base:number,top:number)=>roads(x,z,tubes?.ceiling).some(road=>obstructs(base,top,road));
  exposed.reaches=roads.reaches;
  return (id:string,x:number,z:number,turn:number,scale:number,raise=0,number=0,tilt=0,lean=0,panel?:number[])=>{
    let resolved=models?.get(id);
    if (!resolved) {
      resolved=resolve(id,bank);
      models?.set(id,resolved);
    }
    const {key,model,building}=resolved,yaw=turn*Math.PI/180;
    if (!model) return {item:{key,x,z,h:0,yaw,scale} as Placement,hidden:true};
    if (model.conform) {
      // A design may replace every original placement but keep the measured ground.
      // Only a strip that the author kept needs the delta sampler in that case.
      if (!checked) { change = heightChange(sites,mesh); checked = true; }
      const base = stripPose(model, {key, x, z, h: raise, yaw, scale}, ground(x,z), change);
      if (tilt || lean) base.pose = [...frame(base.yaw, tilt, lean).flatMap((v,k) => k%3 === 2 ? [v*base.scale,0] : [v*base.scale]),base.x,base.h,base.z,1];
      // The centre of a long fence or walk says nothing about whether its faces are visible.
      const item = positionsOnly ? base : fitPlacement(model,base,-number,change,sites.limit,newAsphalt(sites,model.conform.road));
      return {item,hidden:!!item.hidden};
    }
    const {size, middle = [0, 0, 0], bottom} = model;
    // There is no land under the road. What hangs high enough above its own foot, such as a footbridge, counts from the asphalt there.
    const below = bottom*scale >= HEADROOM ? roads(x, z) : [], foot = ground(x, z, islets.has(key)) ?? (below.length ? Math.min(...below) : null);
    const heights: number[] = [];
    // The foundation stays level, so a house that is tilted keeps the ground that it has upright.
    if (building) cover({x,z,yaw}, middle[0]*scale, middle[2]*scale, size[0]*scale/2, size[2]*scale/2, (u, v) => { const h = ground(u, v); if (h !== null) heights.push(h); });
    let h = foot ?? 0, foundation: number | undefined;
    if (foot !== null && heights.length) {
      const high = Math.max(foot, ...heights), low = Math.min(foot, ...heights), rise = high-low;
      if (goesIntoSlope(id, key)) {
        // As Fast Design does it, but on a steeper slope the house goes in deeper instead of hanging over the low side.
        const {wall, sink} = burial(model, scale);
        h = Math.min(low+wall, Math.max(high-sink, foot+.15));
      // A lawn is never quite flat. Ten centimetres disappear below the walls.
      } else if (rise > .1) {
        h = high;
        // Some houses bring a base that reaches into the slope, and others were lowered into it.
        if (rise+bottom*scale+Math.min(0, raise) > .1) foundation = rise+.3;
      }
    }
    h += raise;
    const item: Placement = {key, x, z, h, yaw, scale, foundation};
    if (panel) {
      const link=fittedPanel(item,panel,tilt,lean);
      return {item:link,hidden:foot===null || occupied(link,model,blocked,tilt,lean)};
    }
    if (!positionsOnly) {
      const c = Math.cos(yaw), s = Math.sin(yaw), {middle: [mx, , mz], half: [w, , d]} = around(model, scale, tilt, lean);
      item.shade=Math.hypot(w,d);
      item.shadeAt=[x+c*mx+s*mz,z+c*mz-s*mx];
    }
    if (tilt || lean) item.pose = [...frame(yaw, tilt, lean).flatMap((v, k) => k%3 === 2 ? [v*scale, 0] : [v*scale]), x, h, z, 1];
    // A fitted outcrop leaves the tunnel clear. All other levels still test its entire footprint.
    if (tubes && rockModels.has(key) && (model.ready?.length || model.parts.length)) {
      if (foot===null || occupied(item,model,exposed,tilt,lean)) return {item,hidden:true};
      const rock=positionsOnly ? item : fitPlacement(model,item,-number,undefined,undefined,tubes);
      return {item:rock,hidden:!!rock.hidden};
    }
    const hidden=foot===null || occupied(item,model,blocked,tilt,lean);
    return {item,hidden};
  };
}

/** Puts what the author placed on one landscape, for the view and both exports alike. Objects without support or road clearance stay in the
 * drawing, hidden. poses: x, height, z, angle and size of every row, hidden ones too, and tilts: its tilt and lean in radians.
 * An object tips over its foot and stays at its height. While one object is dragged, the others are looked up from the time before. */
export function objectPlacer(sites: TerrainSites, mesh: Ground, bank: Kit["models"], change?: HeightChange) {
  let probe:ReturnType<typeof footing>|undefined;
  type Stood = {row: ObjectRow; id: string; item: Placement; members: Placement[]; hidden: boolean};
  let before = new Map<number, Stood>();
  function stand(row:ObjectRow,id:string):Stood {
    const {x,y,turn,raise,scale,tilt=0,lean=0,panel}=poseOf(row);
    probe ??= footing(sites,mesh,bank,change);
    const {item,hidden}=probe(id,x,y,turn,scale,raise,row[0],tilt*Math.PI/180,lean*Math.PI/180,panel);
    const members=hidden ? [] : item.fitted ? [item] : membersOf(id,item,bank);
    return {row,id,item,members,hidden};
  }
  return ({models, rows}: Objects) => {
    const items: Placement[] = [], poses = new Float32Array(5*rows.length), tilts = new Float32Array(2*rows.length), hidden = new Uint8Array(rows.length), now: typeof before = new Map();
    const fitted = new Map<number,string>();
    rows.forEach((row, i) => {
      const {id} = models[row[1]], last = before.get(row[0]);
      const stood = last?.id === id && last.row.length === row.length && last.row.every((v, k) => k === 1 || v === row[k]) ? last : stand(row, id), {x, h, z, yaw, scale} = stood.item;
      now.set(row[0], stood);
      if (stood.item.fitted) fitted.set(i,stood.item.key);
      if (stood.hidden) hidden[i] = 1; else items.push(...stood.members);
      poses.set([x, h, z, yaw, scale], 5*i);
      if (row.length > 7) tilts.set(row.slice(7,9).map(v => v*Math.PI/180), 2*i);
    });
    before = now;
    return {items, poses, tilts, hidden, fitted};
  };
}
/** Pure. */
export const placeObjects = (objects: Objects, sites: TerrainSites, mesh: Ground, bank: Kit["models"], change?: HeightChange) => objectPlacer(sites, mesh, bank, change)(objects);

/** The names of placed models that the library no longer has. Pure. */
export const missingModels = ({models}: Objects, bank: Kit["models"]) => models.filter(({id}) => { const keys = kitKeys(id); return keys.length ? keys.some(k => !bank[k]) : bank[modelKey(id)]?.guest?.missing ?? true; }).map(m => m.name);

type Seen=Picked & {loose:boolean};
interface Survey {
  surface:NonNullable<ReturnType<typeof support>>;
  models:Map<string,ReturnType<typeof resolve>>;
  items:readonly Placement[]; all:readonly Site[]; seen:Seen[];
}

/** Every object that a design placed, as the author would have placed it. loose: one that stays as it is when it becomes the author's; what
 * hangs over the road, floats or leans does not. Keep one previous distribution in the worker. */
export function standingSurvey() {
  let last:Survey|undefined;
  return (items:readonly Placement[],all:readonly Site[],sites:TerrainSites,mesh:Ground,bank:Kit["models"])=>{
    const surface=support(sites,mesh),before=last;
    const touched=before && surface && changedSupport(before.surface,surface);
    const models=new Map<string,ReturnType<typeof resolve>>();
    let probe:ReturnType<typeof footing>|undefined;
    const seen=all.map(({id,from,loose},i)=>{
      const p=items[from],{x,z,h,yaw,scale}=p,former=before?.all[i];
      if (touched && before && former?.id===id && former.loose===loose && before.items[former.from]===p && !p.guard) {
        if (!models.has(id)) models.set(id,resolve(id,bank));
        const {model,building}=models.get(id)!;
        if (model && model===before.models.get(id)?.model) {
          const {size,middle=[0,0,0]}=model;
          const foundation=building ? Math.hypot(Math.abs(middle[0])+size[0]/2,Math.abs(middle[2])+size[2]/2) : 0;
          if (!touched(x,z,Math.max(reach(model),foundation)*scale)) return before.seen[i];
        }
      }
      probe ??= footing(sites,mesh,bank,undefined,models);
      const turn=yaw*180/Math.PI,panel=panelOf(p);
      const {item,hidden}=probe(id,x,z,turn,scale,0,0,0,0,panel);
      // Match the Float32 pose that Studio will actually place when this site is taken up.
      const raise=h-Math.fround(item.h);
      return {id,pose:{x,y:z,turn,raise,scale,...panel && {panel}},loose:loose && !hidden && Math.abs(raise)<=RAISE && scale>=SCALE[0] && scale<=SCALE[1]};
    });
    last=surface ? {surface,models,items,all,seen} : undefined;
    return seen;
  };
}

/** A fresh distribution without an earlier landscape. Pure. */
export const standings=(...args:Parameters<ReturnType<typeof standingSurvey>>)=>standingSurvey()(...args);
