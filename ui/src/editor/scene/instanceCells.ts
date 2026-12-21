// Match the existing 256 m Editor cells. One camera decision covers a small patch of forest.
export const CELL_M=256;

/** Cell address in horizontal world metres. Pure. */
export function cellOf(x:number,z:number) { return `${Math.floor(x/CELL_M)},${Math.floor(z/CELL_M)}`; }
