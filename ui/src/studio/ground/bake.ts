import {maskPng} from "../export/mask";
import {bakePiece, partOf, type GroundGrid, type LandPart, type Piece} from "./pieces";
import type {GroundStroke} from "./strokes";
import {share, type Team} from "../team";

/** What all pieces of a track share: see bakePiece. */
export interface Brushwork {strokes: readonly GroundStroke[]; palette: readonly string[]; grid: GroundGrid; paving?:readonly string[]}
export interface BakeJob extends Brushwork, Pick<LandPart, "pixels" | "mask"> {}
/** What a worker needs for one piece. Its faces stay behind, and of the land's pictures it gets only its part. */
export interface BakeTask {piece: Piece; land: LandPart}
/** The two pictures of a piece as PNG: the light over it and which texture lies where. */
export interface Baked {light: Uint8Array<ArrayBuffer>; mask: Uint8Array<ArrayBuffer>}

/** Pure. */
export function bake({piece, land}: BakeTask, {strokes, palette, grid,paving}: Brushwork): Baked {
  const baked = bakePiece(piece, strokes, palette, grid, land.pixels, land.mask, land,paving);
  return {light: maskPng(baked.lw, baked.lh, baked.light), mask: maskPng(baked.w, baked.h, baked.mask)};
}

/** The pictures of all pieces in their order, drawn by a team where that is faster. drawn: called after each. */
export async function bakeAll(pieces: readonly Piece[], {strokes, palette, grid, pixels, mask,paving}: BakeJob, drawn: () => void, team?: Team): Promise<Baked[]> {
  const brushwork: Brushwork = {strokes, palette, grid,paving}, whole: LandPart = {pixels, mask, left: 0, top: 0, w: grid.w}, out = new Array<Baked>(pieces.length);
  await share<Baked>(pieces.length, {
    first: {brushwork},
    task: i => {
      const land = partOf(whole, pieces[i], grid);
      return {message: {piece: {piece: {...pieces[i], indices: new Uint32Array()}, land}}, transfer: [land.pixels, land.mask].flatMap(data => data ? [data.buffer] : [])};
    },
    alone: i => bake({piece: pieces[i], land: whole}, brushwork),
    done: (i, baked) => { out[i] = baked; drawn(); },
  }, team);
  return out;
}
