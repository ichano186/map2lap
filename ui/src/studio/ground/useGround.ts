import {useState} from "react";
import {project, type Vec} from "../curves";
import type {Layout} from "../layout";
import type {Space} from "../usePlanGesture";
import {MAX_GROUND, MAX_MIX, MAX_PATH, MAX_TEXTURES, paletteOf, textureOf, type GroundStroke} from "./strokes";

type Place = {clientX: number; clientY: number};
type Path = GroundStroke["path"];
/** One press of the mouse with the texture brush. before: what was painted until then. */
export interface GroundPress {path: Path; before: GroundStroke[]; h: number}
/** textures: the one it paints with, or with mix all those that it spreads in patches. */
export interface GroundLook {textures: string[]; mix: boolean; patch: number; size: number; strength: number; soft: number; erase: boolean}

/** Drop points that move the line by less than this. Pure. */
function thinned(path: Path, slack: number): Path {
  if (path.length < 3) return path;
  const vec = ([x, y]: Path[number]): Vec => ({x, y}), a = vec(path[0]), b = vec(path.at(-1)!);
  let worst = 0, at = 0;
  for (let i = 1; i < path.length-1; i++) {
    const p = vec(path[i]), off = a.x === b.x && a.y === b.y ? Math.hypot(p.x-a.x, p.y-a.y) : project(p, a, b).distance;
    if (off > worst) { worst = off; at = i; }
  }
  return worst <= slack ? [path[0], path.at(-1)!] : [...thinned(path.slice(0, at+1), slack).slice(0, -1), ...thinned(path.slice(at), slack)];
}

/** What the texture brush paints with, and the strokes that it adds. Every move is a preview of the layout, and release makes one undo step. */
export function useGround({plan, change, full}: {plan: Layout; change: (draft: Layout, preview?: boolean) => boolean; full: (message: string) => void}) {
  const [look, set] = useState<GroundLook>({textures: ["earth"], mix: false, patch: 4, size: 8, strength: 1, soft: .5, erase: false});
  const lay = ({path, before}: GroundPress, finish: boolean) => {
    const round = (v: number) => Math.round(100*v)/100, line = finish ? thinned(path, look.size/40) : path;
    change({...plan, ground: [...before, {texture: look.erase ? null : look.textures[0], ...!look.erase && look.textures.length > 1 && {mix: look.textures, patch: look.patch}, size: look.size, strength: look.strength, soft: look.soft,
      path: line.map(([x, z]) => [round(x), round(z)])}]}, !finish);
  };
  // Textures taken from the Library stay at hand until the page is closed, those on the track with the track.
  const [picked, setPicked] = useState<string[]>([]);
  return {look, choices: [...new Set([...paletteOf(plan.ground ?? []), ...picked])].filter(id => id !== textureOf(id).ground),
    /** In a mix a texture joins the others, or leaves them when it is there already and may go. The last one stays. */
    pick: (texture: string, leave = false) => {
      const {mix, textures} = look, {base, ground} = textureOf(texture), same = textures.find(id => textureOf(id).base === base);
      if (mix && !same && textures.length >= MAX_MIX) { full("A mix has "+MAX_MIX+" textures at most. Take one out first."); return; }
      const left = textures.filter(id => id !== same);
      set(now => ({...now, erase: false, textures: !mix ? [texture] : !same ? [...textures, texture] : leave && left.length ? left : [...left, texture]}));
      if (!ground) setPicked(now => now.includes(texture) ? now : [...now, texture]);
    },
    /** Give the texture that was chosen last another colour. */
    dye: (colour: string) => set(now => ({...now, erase: false, textures: [...now.textures.slice(0, -1), textureOf(now.textures.at(-1)!).base+colour]})),
    setMix: (mix: boolean) => set(now => ({...now, mix, erase: false, textures: mix ? now.textures : now.textures.slice(0, 1)})),
    setLook: (patch: Partial<GroundLook>) => set(now => ({...now, ...patch})), lay,
    begin: (at: Vec, h: number): GroundPress | null => {
      const before = plan.ground ?? [];
      if (before.length >= MAX_GROUND) { full("Undo some painted textures first."); return null; }
      const used = paletteOf(before);
      if (!look.erase && new Set([...used, ...look.textures]).size > Math.max(MAX_TEXTURES, used.length)) { full("A track can have "+MAX_TEXTURES+" painted textures. Use one of them."); return null; }
      return {path: [[at.x, at.y]], before, h};
    }};
}
export type Ground = ReturnType<typeof useGround>;

/** Where a brush is held over the land, in the plan and the 3D view alike. spot: the place under the mouse and its height. */
export function useRing(size: number, space: Space) {
  const [held, setRing] = useState<Vec | null>(null);
  const spot = (e: Place): (Vec & {h: number}) | null => {
    const land = space.land?.(e);
    if (land !== undefined) return land;
    const p = space.world(e, 0);
    return p && {...p, h: space.height?.(p) ?? 0};
  };
  return {ring: held && {at: held, size}, setRing, spot, hover: (e: Place) => setRing(spot(e)), hide: () => setRing(null)};
}
/** Painting textures in the plan and the 3D view alike. */
export function useGroundGesture(ground: Ground, space: Space) {
  const {ring, setRing, spot, hover, hide} = useRing(ground.look.size, space);
  const press = (e: Place) => {
    const at = spot(e), started = at && ground.begin(at, at.h);
    if (started) ground.lay(started, false);
    return started;
  };
  const move = (e: Place, g: GroundPress, finish: boolean) => {
    const at = spot(e), last = g.path.at(-1)!;
    setRing(at);
    const far = !!at && Math.hypot(at.x-last[0], at.y-last[1]) > Math.max(.2, ground.look.size/24);
    if (far) g.path = [...g.path.length < MAX_PATH ? g.path : thinned(g.path, ground.look.size/40).slice(0, MAX_PATH-1), [at.x, at.y]];
    if (far || finish) ground.lay(g, finish);
  };
  return {ring, press, move, hover, hide};
}
