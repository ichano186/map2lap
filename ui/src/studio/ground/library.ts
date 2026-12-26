import {libraryJson, type LibraryMaterial} from "../../editor/library/library";
import {groundPictures} from "../offline";
import {brightness, channels, groundColour, parsed} from "../terrainPalette";
import type {Dye} from "../terrainSkin";
import {textureOf} from "./strokes";

/** One texture as the brush paints it. repeat: how many metres it covers across and along. normal: its relief, with green pointing up, or down as AC
 * has it. dye: another colour. */
export interface GroundScan {repeat: [across: number, along: number]; colour: Blob; normal?: Blob; down?: true; dye?: Dye}

/** Remember answers, so a texture is read once. A failed one is asked for again. */
function kept<T>(read: (id: string) => Promise<T>) {
  const answers = new Map<string, Promise<T>>();
  return (id: string) => {
    let answer = answers.get(id);
    if (!answer) {
      answers.set(id, answer = read(id));
      answer.catch(() => answers.delete(id));
    }
    return answer;
  };
}
const address = (id: string) => "/api/library/materials/"+id;

export const groundMaterial = kept((id: string) => libraryJson<LibraryMaterial>(address(id)));
/** Omit the resolution from a swatch, but keep Snow (painted) distinct from Snow. Pure. */
export const libraryName = (name: string) => name.replace(/ \(1K\)$/, "");
/** The pictures of a texture in its own colour. */
const pictures = kept(async (base: string): Promise<GroundScan> => {
  const {ground} = textureOf(base);
  if (ground) return {...groundPictures(ground), down: true};
  const picture = async (role: "colour" | "normal") => {
    const response = await fetch(address(base)+"/"+role);
    if (!response.ok) throw new Error("Could not read a texture of the Library");
    return response.blob();
  };
  const {repeat, maps} = await groundMaterial(base), [colour, normal] = await Promise.all([picture("colour"), maps.normal && picture("normal")]);
  return {repeat, colour, normal};
});
/** The mean colour of a texture without its dye. */
export const groundMean = kept(async (base: string): Promise<number> => {
  const {ground} = textureOf(base);
  if (ground) return groundColour(ground);
  const image = await createImageBitmap((await pictures(base)).colour, {resizeWidth: 32, resizeHeight: 32, resizeQuality: "high"}), g = new OffscreenCanvas(32, 32).getContext("2d")!;
  g.drawImage(image, 0, 0);
  image.close();
  const {data} = g.getImageData(0, 0, 32, 32), sum = [0, 0, 0];
  for (let i = 0; i < data.length; i++) if (i%4 < 3) sum[i%4] += data[i];
  return sum.reduce((all, v) => 256*all+Math.round(v/1024), 0);
});
export async function groundScan(id: string): Promise<GroundScan> {
  const {base, colour} = textureOf(id), scan = await pictures(base);
  return colour ? {...scan, dye: {colour: channels(parsed(colour)), mean: brightness(channels(await groundMean(base)))}} : scan;
}
