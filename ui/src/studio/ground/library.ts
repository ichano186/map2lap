import {libraryJson, type LibraryMaterial} from "../../editor/library/library";

/** One texture of the Library as the brush paints it. repeat: how many metres it covers across and along. normal: its relief, with green
 * pointing up. */
export interface GroundScan {repeat: [across: number, along: number]; colour: Blob; normal?: Blob}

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
export const groundScan = kept(async (id: string): Promise<GroundScan> => {
  const picture = async (role: "colour" | "normal") => {
    const response = await fetch(address(id)+"/"+role);
    if (!response.ok) throw new Error("Could not read a texture of the Library");
    return response.blob();
  };
  const {repeat, maps} = await groundMaterial(id), [colour, normal] = await Promise.all([picture("colour"), maps.normal && picture("normal")]);
  return {repeat, colour, normal};
});
