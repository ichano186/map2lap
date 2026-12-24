// Triangles that a picture may have before distant models become pictures. It begins with what any graphics card draws. With the most, Alpine
// is all real at 60 pictures per second on an integrated Radeon 8060S in Full HD, and a forest of Touge still has pictures.
const FIRST = 5e6;
export const MOST = 50e6;
// Milliseconds for one picture. Twice the models in a quick one still leave 30 per second.
const QUICK = 14, SLOW = 40;

/** How many triangles this computer draws in good time. It only learns that from pictures it has drawn. */
export function studioPace() {
  let most = MOST, slow = 0;
  return {
    room: FIRST,
    /** Whether some models are pictures for lack of room. */
    short: false,
    /** Take in how long the last picture took. True if the next one will have other models. */
    took(ms: number) {
      const before = this.room;
      // A single slow picture is a shader or a texture on its way to the graphics card.
      slow = ms > SLOW ? slow+1 : 0;
      if (slow > 1) { slow = 0; most = this.room = Math.max(FIRST, this.room/2); }
      else if (ms < QUICK && this.short) this.room = Math.min(most, 2*this.room);
      return this.room !== before;
    },
  };
}
export type Pace = Pick<ReturnType<typeof studioPace>, "room" | "short">;
/** As much as the best graphics card gets. */
export const freely = (): Pace => ({room: MOST, short: false});

/** Measure how long the graphics card takes for the pictures between `start` and `stop`. One at a time, the others go unmeasured. */
export function pictureClock(gl: WebGL2RenderingContext, took: (ms: number) => void) {
  let began = 0, sync: WebGLSync | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    const state = gl.clientWaitSync(sync!, 0, 0);
    if (state === gl.TIMEOUT_EXPIRED) { timer = setTimeout(look, 2); return; }
    gl.deleteSync(sync);
    sync = null;
    if (state !== gl.WAIT_FAILED) took(performance.now()-began);
  };
  return {
    start() { if (!sync) began = performance.now(); },
    stop() {
      if (sync || !(sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0))) return;
      gl.flush();
      timer = setTimeout(look, 2);
    },
    dispose() { clearTimeout(timer); if (sync) gl.deleteSync(sync); sync = null; },
  };
}
