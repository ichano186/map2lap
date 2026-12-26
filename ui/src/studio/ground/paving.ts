import type {ShapedLand} from "../terrainCliffs";
import type {RoadTile,SurfaceTile} from "../terrainSkin";
import type {Photo} from "./pictures";

/** One Studio scan on the paved faces of the ground, before the ordinary ground and cliffs. */
export interface GroundPaving {end:number;tile:SurfaceTile;photo:Photo}

/** The same road scan can lie in the paint mask or on a whole ground face. Pure. */
export function asphaltTile({texture,metres,normal,across=metres}:RoadTile):SurfaceTile {
  return {texture,normal,metres:across,along:metres};
}

/** When no finer outline is available, match the tyre surface exactly. Move indices only.
 * The ordinary terrain shader can then draw the entire pavement in one group, including
 * the steep edges of side streets. Brush subdivision inherits the same groups. Pure. */
export function pavedLand<T extends ShapedLand>(land:T,scan?:RoadTile):{mesh:T;asphalt?:GroundPaving} {
  const {triangles:t,grip:g,cliffStart,bedStart}=land;
  if (!scan || !g) return {mesh:land};
  let end=0,cliff=cliffStart;
  for (let i=0;i<g.length;i++) if (g[i]===1) {
    end+=3;
    if (i*3>=cliffStart) cliff+=3;
  }
  if (!end) return {mesh:land};
  const triangles=new Uint32Array(t.length),grip=new Uint8Array(g.length);
  let street=0,other=end;
  for (let i=0;i<bedStart;i+=3) {
    const surface=g[i/3],j=surface===1 ? street : other;
    triangles[j]=t[i]; triangles[j+1]=t[i+1]; triangles[j+2]=t[i+2];
    grip[j/3]=surface;
    if (surface===1) street+=3;
    else other+=3;
  }
  triangles.set(t.subarray(bedStart),bedStart);
  const {texture,metres,across=metres}=scan;
  const tile=asphaltTile(scan);
  const photo:Photo={material:0,texture,uv:[1/across,1/metres,0,0]};
  return {mesh:{...land,triangles,grip,cliffStart:cliff,tileEnds:undefined},asphalt:{end,tile,photo}};
}
