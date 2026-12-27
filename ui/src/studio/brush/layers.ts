import {BRUSH_SIZE} from "./size";

/** What a brush can lay. The brush itself knows nothing of runoff: another thing to paint is another entry here, and whoever builds it
 * asks for the areas of its layer. */
export interface BrushLayer {
  title: string;
  fills: readonly {id: string; label: string; colour: number}[];
  width: readonly [number, number]; // metres from the road for Along road
}
export const LAYERS = {
  runoff: {title: "Runoff", width: [1, 40], fills: [{id: "asphalt", label: "Asphalt", colour: 0x67757c}, {id: "gravel", label: "Gravel", colour: 0xbfa470},
    {id: "grass", label: "Grass", colour: 0x64964c}]},
} as const satisfies Record<string, BrushLayer>;
export type LayerId = keyof typeof LAYERS;
export const layerOf = (id: LayerId): BrushLayer => LAYERS[id];
/** Width counts from the road for Along road and across the brush for free strokes and erasing. Pure. */
export const widthLimits = (id: LayerId, kind: "along" | "free"): readonly [number, number] => kind === "along" ? layerOf(id).width : BRUSH_SIZE;
