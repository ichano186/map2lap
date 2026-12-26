import type {Area} from "../brush/area";
import {faceEdges, splitFace, upward, type Face} from "../surfaceClip";
import {link, type Bounds, type Edge, type GroundPoint} from "../terrainField";
import {changes, reaches} from "./reuse";
import type {mesh} from "./tileMesh";
import {wallSlices} from "./wall";

/** World-space borders of the painted areas. Keep each loop together so an eraser
 * or a second paint can cross a triangle already split by another loop. Pure. */
export function paintEdges(areas?: Area[]) {
  if (!areas?.length) return [];
  return areas.flatMap(a => a.loops).flatMap((loop, row) => {
    const points = loop.map(({x, y}) => ({x, z: y, h: 0}));
    return points.map((a, i) => link(a, points[(i+1)%points.length], row)).filter(e => e.length2);
  });
}

/** Three points on a nearly straight border can round to a line. Test all
 * three planes so that a vertical rock face still has both contacts. Pure. */
function collapsed([a,b,c]: Face) {
  const r = Math.fround, x = r(a.x), y = r(a.h), z = r(a.z);
  const u = r(b.x)-x, v = r(b.h)-y, w = r(b.z)-z;
  const i = r(c.x)-x, j = r(c.h)-y, k = r(c.z)-z;
  if (u*k !== w*i) return false;
  // Each difference can carry a Float32 rounding error from either end.
  const unit = 2**-23 * Math.max(Math.abs(y), Math.abs(b.h), Math.abs(c.h));
  return Math.abs(v*k-w*j) <= unit*(Math.abs(k)+Math.abs(w)) &&
    Math.abs(u*j-v*i) <= unit*(Math.abs(u)+Math.abs(i));
}

/** Cut the final ground faces on both sides of each paint border. A new point
 * belongs to the plane of the face, including where the road has already cut it.
 * The two surfaces share the same vertices for lighting, brush edits and fringes. */
export function paintCuts(edges: Edge[], out: ReturnType<typeof mesh>, add: (p: GroundPoint, cut: boolean) => number) {
  const near = faceEdges(edges), regions = changes([], edges);
  function divide(a: number, b: number, c: number, grip: number) {
    const face: Face = [out.at(a), out.at(b), out.at(c)], touching = near(face);
    if (!touching.length) return out.triangle(a, b, c, grip);
    const loops = new Map<number, Edge[]>();
    for (const edge of touching) {
      if (!loops.has(edge.row)) loops.set(edge.row, []);
      loops.get(edge.row)!.push(edge);
    }
    let faces = [face];
    for (const loop of loops.values()) faces = faces.flatMap(part => {
      // These faces are already clipped. At a steep bank, joins at the road
      // cutter's tolerance can merge the uphill and downhill ends. Allow only
      // double-precision roundoff in the three side intersections.
      const roundoff = 32*Number.EPSILON*Math.max(1, ...part.flatMap(p => [Math.abs(p.x), Math.abs(p.z)]));
      const split = splitFace(part, loop, true, roundoff);
      return split ? split.inside.concat(split.outside) : wallSlices(part, loop) ?? [part];
    });
    if (faces.length === 1 && faces[0] === face) return out.triangle(a, b, c, grip);
    const index = (p: GroundPoint) => {
      if (p === face[0]) return a;
      if (p === face[1]) return b;
      if (p === face[2]) return c;
      // Opposite traversals of a common side meet at render precision.
      return add({x: Math.fround(p.x), z: Math.fround(p.z), h: Math.fround(p.h)}, true);
    };
    for (const part of faces) {
      if (collapsed(part)) continue;
      const [u, v, w] = upward(part);
      const i = index(u), j = index(v), k = index(w);
      if (i !== j && j !== k && k !== i) out.triangle(i, j, k, grip);
    }
  }
  return (extent: Bounds) => reaches(regions, extent, 0) ? divide : out.triangle;
}
