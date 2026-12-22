/** Dimensions in metres. Only this recipe goes into a layout file. */
export interface TerrainSettings {
  form: "flat" | "hills" | "ridges";
  width: number;
  relief: number;
  scale: number;
  blend: number;
  seed: number;
}

export const DEFAULT_TERRAIN: TerrainSettings = {
  form:"hills", width:120, relief:28, scale:140, blend:26, seed:1,
};

// Keep a verge even on narrow layouts. The upper bounds leave room for distant hills without
// spending the preview's sampling budget on kilometres of ground beyond a short route.
export const TERRAIN_LIMITS = {
  width:[20,500], relief:[0,120], scale:[40,500], blend:[5,100], seed:[1,9999],
} as const;

/** Repeatable lattice samples anchored in world metres, independent of the order of the road points. Pure. */
function sample(x:number, z:number, seed:number) {
  let n = Math.imul(x,0x1f123bb5)^Math.imul(z,0x5f356495)^Math.imul(seed,0x6c8e9cf5);
  n = Math.imul(n^(n>>>16),0x7feb352d);
  n = Math.imul(n^(n>>>15),0x846ca68b);
  return (n^(n>>>16))/2147483648;
}

export const smooth = (t:number) => t*t*(3-2*t);

export function noise(x:number, z:number, seed:number) {
  const i=Math.floor(x), j=Math.floor(z);
  const u=smooth(x-i), v=smooth(z-j);
  const a=sample(i,j,seed), b=sample(i+1,j,seed);
  const c=sample(i,j+1,seed), d=sample(i+1,j+1,seed);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}

/** Broad slopes, smaller spurs and fine relief. Rotate each octave to avoid aligned ridges. Pure. */
export function reliefAt(x:number, z:number, {form,scale,relief,seed}:TerrainSettings) {
  if (form==="flat" || !relief) return 0;
  let u=(.8*x+.6*z)/scale, v=(.8*z-.6*x)/scale, total=0, amplitude=.7;
  for (let i=0;i<5;i++) {
    const n=noise(u,v,seed+i*17);
    total+=amplitude*(form==="ridges" ? .66-1.6*Math.abs(n) : n);
    const next=1.62*u+1.31*v;
    v=1.62*v-1.31*u;
    u=next;
    amplitude*=.43;
  }
  return total*relief;
}
