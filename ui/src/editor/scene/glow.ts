const FACADE = /^(fac|shp|off)_\d+(?:_house_[a-z_]*)?_([0-2])$/;       // (make_obj.BLD_KINDS: <kind>_<colour>_<brightness>; those with windows: facades.GLOWING)
export const WINDOW_COLOUR = "#d9a566";
export const LAMP_COLOUR = "#fff0c0";

/** The file of the glow mask of a material, null for one with no windows. Pure. */
export function glowFile(material: string) {
  const match = FACADE.exec(material);
  return match ? `glow_${match[1]}_${match[2]}.png` : null;
}

/** Whether a material is the glass of a street lamp's head. Pure. */
export function isLampGlass(material: string) { return material === "lamp_glass"; }

const SAME_HEAD_M = 2;                              // all glass within this is one lamp (the track's CLUSTER_THRESHOLD)


/** Group consecutive triangles of each glass head and find the local socket under it. Pure. */
export function glassHeads(index: ArrayLike<number>, coordinate: (i: number, axis: number) => number) {
  const heads: [number, number, number][] = [];
  let n = 0, x = 0, z = 0, top = -Infinity;
  const finish = () => { if (n) heads.push([x / n, top, z / n]); n = 0; x = 0; z = 0; top = -Infinity; };
  for (let t = 0; t + 2 < index.length; t += 3) {
    const corners = [index[t], index[t + 1], index[t + 2]];
    if (corners[0] === corners[1] && corners[1] === corners[2]) continue;
    if (n && Math.hypot(coordinate(corners[0], 0) - x / n, coordinate(corners[0], 2) - z / n) > SAME_HEAD_M) finish();
    for (const corner of corners) {
      x += coordinate(corner, 0); z += coordinate(corner, 2); n++;
      top = Math.max(top, coordinate(corner, 1));
    }
  }
  finish();
  return heads;
}
