import type {Mesh,Paint} from "../model";
import {splitMesh} from "./kn5";

type Binding=[part:number,mask:number];
/** A lamp uses -1, a separate pane uses 0. Only numbered masks and mesh ordinals are sent to the
 * visibility script. Count pieces exactly as splitMesh does, including large and empty parts. Pure. */
export function glassSlots() {
  const sheets=new Map<string,number>();
  function slot({night}:Paint) {
    if (night?.kind==="lamp") return -1;
    if (night?.kind==="pane") return 0;
    if (night?.kind!=="windows" || !night.mask) return;
    if (!sheets.has(night.mask)) sheets.set(night.mask,sheets.size+1);
    return sheets.get(night.mask);
  }
  function bindings({parts}:Mesh) {
    const numbers:Binding[]=[];
    if (!parts.some(p=>p.material.night)) return numbers;
    let number=0;
    for (const part of parts) {
      if (!part.indices.length) continue;
      const finish=slot(part.material);
      // splitMesh opens a new piece when fewer than three unused 16-bit indices remain.
      const count=part.position.length/3<=65532 ? 1 : [...splitMesh(part,"nocol_studio_")].length;
      if (finish!==undefined) for (let i=0;i<count;i++) numbers.push([number+i,finish]);
      number+=count;
    }
    return numbers;
  }
  return {bindings,masks:()=>[...sheets.keys()]};
}

export function glassOf(models:Mesh[]) {
  const bank=glassSlots();
  return {glow:models.map(bank.bindings),masks:bank.masks()};
}

/** CSP's room shader loads its PNGs beside the model bank. Keep the masked pixels exactly. */
export async function windowSheets(masks:string[],sheets:Record<string,Blob>|undefined,add:(file:string,data:Uint8Array<ArrayBuffer>)=>void) {
  for (const [i,key] of masks.entries()) {
    const sheet=sheets?.[key];
    if (!sheet) throw new Error("A window mask is missing from this blueprint.");
    add("extension/studio_window_"+(i+1)+".png",new Uint8Array(await sheet.arrayBuffer()));
  }
}
