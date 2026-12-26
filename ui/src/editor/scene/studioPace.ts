import type {Material} from "three";

// Triangles that a picture may have before distant models become pictures: the first step and the most. With the most, Alpine
// is all real at 60 pictures per second on an integrated Radeon 8060S in Full HD, and a forest of Touge still has pictures.
const STEP = 5e6;
export const MOST = 50e6;
// Milliseconds for one picture. Twice the models in a quick one still leave 30 per second.
const QUICK = 14, SLOW = 40;

/** How many triangles this computer draws in good time. It only learns that from pictures it has drawn, and begins without real models in the
 * distance: a computer without a graphics card takes seconds for the first step. */
export function studioPace(ready?:Pace["ready"]) {
  let most = MOST, slow = 0, wasLoading = false;
  return {
    room: 0, ready,
    /** Whether some models are pictures for lack of room. */
    short: false,
    /** Take in how long the last picture took. True if another picture is needed. */
    took(ms: number, loading = false) {
      const before = this.room, transient = loading || wasLoading;
      wasLoading = loading;
      // Protect the frame rate during uploads too. Only two ordinary slow frames in a row
      // tell us what this graphics card can draw once the design has settled.
      slow = ms > SLOW && this.room ? slow+1 : 0;
      if (slow > 1) {
        slow = 0;
        this.room = this.room > STEP ? this.room/2 : 0;
        if (!transient) most = this.room;
      } else if (!loading && ms < QUICK && this.short) this.room = Math.min(most, Math.max(STEP, 2*this.room));
      // A still view needs a fresh measurement after the last batch reaches the GPU.
      return this.room !== before || transient && this.short && this.room < most;
    },
  };
}
export interface Pace {room:number; short:boolean; ready?:(material:Material|Material[])=>boolean}
/** As much as the best graphics card gets. */
export const freely = (): Pace => ({room: MOST, short: false});

/** Measure how long the graphics card takes for the pictures between `start` and `stop`. One at a time, the others go unmeasured. */
export function pictureClock(gl: WebGL2RenderingContext, took: (ms: number, loading: boolean) => void) {
  let began = 0, loading = false, sync: WebGLSync | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    const state = gl.clientWaitSync(sync!, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) { timer = setTimeout(look, 2); return; }
    gl.deleteSync(sync);
    sync = null;
    if (state !== gl.WAIT_FAILED) took(performance.now()-began, loading);
  };
  return {
    start() { if (!sync) began = performance.now(); },
    stop(uploading = false) {
      // Uploads in later frames can delay polling an earlier picture's fence.
      if (sync) { loading ||= uploading; return; }
      if (!(sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0))) return;
      loading = uploading;
      gl.flush();
      timer = setTimeout(look, 2);
    },
    dispose() { clearTimeout(timer); if (sync) gl.deleteSync(sync); sync = null; },
  };
}
