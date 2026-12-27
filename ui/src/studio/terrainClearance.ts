import {BANK_RUN,COVER,DECK,HEADROOM} from "./bridges";
import type {HeightMap} from "./measured/map";
import {changes,reach,reaches} from "./measured/reuse";
import type {TerrainSites} from "./terrain";

/** The half metre of soil over the roof falls away on a 1:2 bank beside the tube. Pure. */
export function coverHeight(at:{h:number;d:number},lean:number) {
  return at.h+COVER+lean-Math.max(0,at.d)/2;
}

interface Limits {floor?:Float32Array; roof?:Float32Array}
interface Previous extends Pick<TerrainSites,"structures"|"lean"|"pieces">,Limits {
  landform?:Float32Array;
}

// Just the last result of an immutable survey or an ordinary triangulation.
// Store no references to older results when copying individual ranges.
const cache=new WeakMap<HeightMap|Float32Array,Previous>();

/** The measured landform caps the structural limits. Its hills can change
 * without a new cut, so compare those heights before copying any results. Pure. */
function sameHeights(a:Float32Array|undefined,b:Float32Array|undefined,from:number,to:number,old:number) {
  if (!a || !b) return a===b;
  for (let i=from;i<to;i++,old++) if (!Object.is(a[i],b[old])) return false;
  return true;
}

/** Pit lanes have their own signed distance fields. Only a single outline
 * can bound an edit by the absolute distance to its nearest edge. Pure. */
function changed(old:Previous,sites:TerrainSites,key:"deck"|"tube") {
  if (key==="tube" && old.lean!==sites.lean) return;
  const groups=({structures}:Pick<Previous,"structures">)=>structures.flatMap(s=>s[key] ? [s[key]] : []);
  const a=groups(old),b=groups(sites);
  if (a.length!==b.length) return;
  const edits=b.flatMap((edges,i)=>changes(a[i],edges));
  if (!edits.length || b.length===1) return edits;
}

/** Brush limits at the unshaped vertices. Each end of a bridge or tunnel also
 * takes the slope that can be built from the nearest road on the ground. Pure. */
export function clearances(sites:TerrainSites,landform:Float32Array):Limits {
  const {distances,coords,edgeHeight,lean,deck,tube,pieces,structures,survey}=sites;
  const key=survey ?? distances,old=cache.get(key),base=survey ? landform : undefined;
  if (!deck && !tube) { cache.delete(key); return {}; }
  function limit(kind:"deck"|"tube") {
    const field=sites[kind];
    if (!field) return;
    const under=kind==="tube",edits=old && changed(old,sites,kind);
    const previous=under ? old?.floor : old?.roof;
    if (old && previous && edits && !edits.length && pieces===old.pieces &&
        sameHeights(base,old.landform,0,distances.length,0)) return previous;
    const result=new Float32Array(distances.length).fill(under ? -Infinity : Infinity);
    const fill=(from:number,to:number)=>{
      for (let i=from;i<to;i++) {
        const d=distances[i];
        if (d<=0) continue;
        const at=field(coords[i*2],coords[i*2+1]),slope=Math.max(0,at.d)/2;
        if (under) {
          // Cover a tunnel where the hill is too low. The fill falls at 1:2 to both sides and rises no steeper
          // than 1:1.5 from any road on the ground, which also shapes the slope around the portals.
          result[i]=Math.min(coverHeight(at,lean),edgeHeight[i]+d/BANK_RUN);
          if (base) result[i]=Math.min(result[i],base[i]);
        } else {
          // Keep a truck's height free below a bridge and grade it into the surroundings at 1:2.
          // Next to a road on the ground the bank falls no faster than 1:1.5.
          result[i]=Math.max(at.h-DECK-HEADROOM+slope,edgeHeight[i]-d/BANK_RUN);
          if (base) {
            result[i]=Math.max(result[i],base[i]);
            // A moved bridge may now cut through a higher bank. Keep the survey
            // under the original deck and drop only what reaches the new slab.
            if (at.d<0 && sites.guide[at.row]?.movedDeck) result[i]=Math.min(result[i],at.h-Math.min(DECK,d/BANK_RUN));
          }
        }
      }
    };
    if (old?.pieces && previous && edits && pieces) {
      // All off-road vertices are in tile ranges. An appended range keeps
      // its original bounds object even if earlier cuts moved its indices.
      for (const [j,{from,to,bounds}] of pieces.entries()) {
        if (to===from) continue;
        const part=old.pieces[j];
        if (part.bounds===bounds && (!edits.length || !reaches(edits,bounds,reach(bounds,field))) &&
            sameHeights(base,old.landform,from,to,part.from)) {
          result.set(previous.subarray(part.from,part.to),from);
        } else fill(from,to);
      }
    } else fill(0,distances.length);
    return result;
  }
  const limits={floor:limit("tube"),roof:limit("deck")};
  const {floor,roof}=limits;
  if (!base && floor && roof && tube && deck) {
    // At a bridge leading into a tunnel the two sloping banks can overlap.
    // Honour the nearer structure: the bridge's approach is outside the tube
    // and must not lower the ground through its ceiling, even after a stroke.
    for (let i=0;i<floor.length;i++) if (floor[i]>roof[i]) {
      const x=coords[i*2],z=coords[i*2+1];
      if (tube(x,z).d<deck(x,z).d) roof[i]=floor[i];
      else floor[i]=roof[i];
    }
  }
  cache.set(key,{structures,lean,pieces,landform:base,...limits});
  return limits;
}
