/** A number from 0 to 1 for a corner of the lattice, always the same one. Pure. */
function chance(i: number, j: number, seed: number) {
  let h = Math.imul(i, 0x27d4eb2d)^Math.imul(j, 0x165667b1)^seed;
  h = Math.imul(h^h >>> 15, 0x85ebca6b);
  h = Math.imul(h^h >>> 13, 0xc2b2ae35);
  return ((h^h >>> 16) >>> 0)/2**32;
}
/** Wide shapes with a ragged rim: how large each finer layer is beside the one before, and how much it counts. */
const OCTAVES = [[1, 1], [.45, .4], [.17, .2]] as const;
/** The higher, the shorter the way over from one texture to the next. */
const EDGE = 16;

/** Shares out the ground among some textures in patches of about `metres`. Each texture has hills of its own all over the world, and the highest one
 * shows. So the same place has the same patch in every stroke, in the preview and in the export. Returns the shares at n places in a row, the first at
 * x, z and each dx further, texture by texture for every place. A row at a time, since corners of the lattice serve many places. Pure. */
export function patches(textures: readonly string[], metres: number): (x: number, z: number, dx: number, n: number) => Float32Array {
  const seeds = textures.map(id => parseInt(id.slice(0, 8), 16)|0), many = seeds.length;
  return (x, z, dx, n) => {
    const row = new Float32Array(n*many);
    for (let k = 0; k < many; k++) for (let o = 0; o < OCTAVES.length; o++) {
      const [size, weight] = OCTAVES[o], step = metres*size, seed = seeds[k]+Math.imul(o, 0x9e3779b1), j = Math.floor(z/step), t = z/step-j, v = t*t*(3-2*t);
      const corner = (i: number) => chance(i, j, seed)*(1-v)+chance(i, j+1, seed)*v;
      let i = NaN, a = 0, b = 0;
      for (let q = 0; q < n; q++) {
        const at = (x+q*dx)/step, now = Math.floor(at), s = at-now;
        if (now !== i) { a = now === i+1 ? b : corner(now); b = corner(now+1); i = now; }
        row[q*many+k] += weight*(a+(b-a)*s*s*(3-2*s));
      }
    }
    for (let q = 0; q < row.length; q += many) {
      let most = 0, sum = 0;
      for (let k = q; k < q+many; k++) most = Math.max(most, row[k]);
      for (let k = q; k < q+many; k++) { const below = EDGE*(most-row[k]); sum += row[k] = below > 7 ? 0 : Math.exp(-below); }
      for (let k = q; k < q+many; k++) row[k] /= sum;
    }
    return row;
  };
}
