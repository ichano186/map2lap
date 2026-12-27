import {useEffect, useRef, useState} from "react";
import {stepped} from "../../editor/tools/useBrush";
import type {GroupEntry, ScatterOptions} from "../../editor/tools/scatter";
import type {WheelKeys} from "../../editor/types";
import {BRUSH_RADIUS} from "../brush/size";
import type {Vec} from "../curves";
import type {Layout} from "../layout";
import {forgetGuest} from "./modelStore";
import type {ModelRef, Objects} from "./objects";
import {planted} from "./strew";

/** Least, most and step for each wheel adjustment. */
export const GROUP = {radius: [...BRUSH_RADIUS, .5], density: [1, 1000, 1], spacing: [.1, 100, .1]} as const;
export interface Mixture {name: string; entries: GroupEntry[]; randomPosition?: boolean; models: ModelRef[]}
/** What a stroke would plant. gone: names of models that the library no longer has. */
export interface Strewn {objects: Objects; limited: boolean; gone: string[]}
export interface GroupView {
  /** Show what a stroke plants. models: those of the mixture. last: the stroke is finished, and what it planted stays in view until the author's objects are shown again. */
  strew: (path: readonly Vec[], options: ScatterOptions, models: readonly ModelRef[], last: boolean) => Promise<Strewn | null>;
  /** Take the plants out of view. all: forget a finished stroke too. Returns whether there was one without an answer. */
  unstrew: (all?: boolean) => boolean;
}
interface Session {plan: Layout; active: boolean; view: {readonly current: GroupView | null}; change: (draft: Layout) => boolean; full: () => void}

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/** The brush that paints a mixture of the library. The plants of a stroke become ordinary objects of the author. */
export function useGroupBrush({plan, active, view, change, full}: Session) {
  const [mixture, setMixture] = useState<Mixture | null>(null), [note, setNote] = useState("");
  const [size, setSize] = useState({radius: 10, density: 10, spacing: 2});
  // Drawn before the stroke: a click plants just what the ring showed.
  const seed = useRef(0);
  const options = (): ScatterOptions | null => mixture && {...size, entries: mixture.entries, regular: mixture.randomPosition === false, seed: seed.current};
  // The answer comes a moment later, when the layout may have changed.
  const plant = useRef<(answer: Strewn) => void>(() => {});
  useEffect(() => {
    plant.current = ({objects, limited, gone}) => {
      const count = objects.rows.length, next = count ? planted(plan, objects, new Map(mixture?.models.map(m => [m.id, m.name]))) : null;
      if (count && !next) full();
      if (count && (!next || !change(next))) view.current?.unstrew(true);
      setNote(gone.length ? "Missing from your object library: "+gone.join(", ") : !count ? "Nothing fits here. Try a larger brush, a higher density or less spacing." :
        !next ? "" : count.toLocaleString("en")+(count === 1 ? " object planted." : " objects planted.")+(limited ? " A stroke holds no more, so it was thinned." : ""));
    };
  });
  const held = active ? mixture : null;
  // What the ring showed belongs to the layout as it was.
  useEffect(() => { view.current?.unstrew(); }, [plan, held, view]);
  return {mixture: held, note, size, set: (key: keyof typeof GROUP, value: number) => setSize(old => ({...old, [key]: value})),
    choose(next: Mixture) {
      for (const {id} of next.models) forgetGuest(id);
      seed.current = newSeed();
      setNote("");
      setMixture(next);
    },
    preview(path: readonly Vec[]) { const o = held && options(); if (o) void view.current?.strew(path, o, held.models, false); },
    finish(path: readonly Vec[]) {
      const o = held && options();
      if (!o) return;
      seed.current = newSeed();
      void view.current?.strew(path, o, held.models, true).then(answer => { if (answer) plant.current(answer); });
    },
    hide: () => { view.current?.unstrew(); },
    /** Undo a stroke that is not on the track yet. */
    takeBack: () => !!view.current?.unstrew(true),
    wheel(keys: WheelKeys, by: number) {
      const key = keys === "shift" ? "radius" : keys === "ctrl" ? "density" : keys === "alt" ? "spacing" : null;
      if (!key) return false;
      const [least, most, step] = GROUP[key];
      setSize(old => ({...old, [key]: Math.round(10*stepped(old[key], by, step, least, most))/10}));
      return true;
    }};
}
