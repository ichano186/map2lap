import {bake, type BakeTask, type Brushwork} from "./ground/bake";
import {squeezed} from "./export/squeeze";

/** What an export hands to its helpers: the strokes that all painted pieces share, one such piece, or a part of a large file to pack. */
export type HelperTask = {brushwork: Brushwork} | {piece: BakeTask} | {pack: Uint8Array<ArrayBuffer>};

let brushwork: Brushwork;
self.onmessage = ({data}: MessageEvent<HelperTask>) => {
  if ("brushwork" in data) brushwork = data.brushwork;
  else if ("pack" in data) {
    const made = squeezed(data.pack);
    self.postMessage(made, {transfer: [made.data.buffer]});
  } else {
    const made = bake(data.piece, brushwork);
    self.postMessage(made, {transfer: [made.light.buffer, made.mask.buffer]});
  }
};
