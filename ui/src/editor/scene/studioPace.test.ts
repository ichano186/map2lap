import {expect, test} from "bun:test";
import {pictureClock, studioPace} from "./studioPace";

/** Draw so many pictures at a speed in triangles per millisecond. land: milliseconds for everything but the models. */
function draw(pace: ReturnType<typeof studioPace>, speed: number, pictures = 30, land = 1) {
  for (let i = 0; i < pictures; i++) { pace.short = true; pace.took(land+pace.room/speed); }
  return pace.room;
}

test("a quick graphics card soon gets all of its models, a slow one keeps the pictures", () => {
  const quick = studioPace(), first = quick.room;
  expect(draw(quick, 4e6, 5)).toBe(50e6);
  // Nothing is known about the computer yet: without a graphics card even a few million triangles take seconds.
  expect(first).toBe(0);
  // It never gets more than it can draw, and does not swing between two amounts.
  const middling = studioPace(), settled = draw(middling, 1e6);
  expect(settled).toBeGreaterThan(first);
  expect(settled/1e6).toBeLessThan(40);
  expect(draw(middling, 1e6)).toBe(settled);
  expect(draw(studioPace(), 1e4)).toBe(0);
  expect(draw(studioPace(), 1e4, 30, 200)).toBe(0);
});

test("one ordinary slow picture means nothing, several in a row take models away for good", () => {
  const pace = studioPace();
  draw(pace, 1e7);
  expect(pace.took(500)).toBe(false);
  expect(pace.room).toBe(50e6);
  pace.took(10);
  pace.took(500);
  expect(pace.took(500)).toBe(true);
  expect(pace.room).toBe(25e6);
  expect(draw(pace, 1e7)).toBe(25e6);
});

test("backlogged frames reduce detail temporarily, even while the camera keeps moving", () => {
  const pace = studioPace();
  draw(pace, 1e7);
  pace.took(500, true);
  pace.took(500, true);
  expect(pace.room).toBe(25e6);
  pace.took(4, true);
  expect(pace.room).toBe(25e6);
  for (let i = 0; i < 20; i++) pace.took(100, true);
  expect(pace.room).toBe(0);
  // The scene is now still. One last slow frame, then only the frames Studio asks for.
  expect(pace.took(85)).toBe(true);
  for (const room of [5e6, 10e6, 20e6, 40e6, 50e6]) {
    expect(pace.took(4)).toBe(true);
    expect(pace.room).toBe(room);
  }
  expect(pace.took(4)).toBe(false);
});

test("a load on either side of a slow pair cannot lower a limit learnt on steady frames", () => {
  for (const first of [true, false]) {
    const pace = studioPace();
    draw(pace, 1e7);
    pace.took(50);
    pace.took(50);
    expect(pace.room).toBe(25e6);
    pace.took(50, first);
    pace.took(50, !first);
    expect(pace.room).toBe(12.5e6);
    expect(draw(pace, 1e7)).toBe(25e6);
  }
});

test("uploads during a pending measurement mark just that sample and request a clean one", async () => {
  const gl = {
    fenceSync: () => ({}), flush() {}, deleteSync() {}, clientWaitSync: () => 1, TIMEOUT_EXPIRED: 2, WAIT_FAILED: 3,
  } as unknown as WebGL2RenderingContext;
  const pace = studioPace(), loads: boolean[] = [];
  draw(pace, 1e7);
  pace.took(100, true);
  pace.took(100, true);
  await new Promise<void>(resolve => {
    const clock = pictureClock(gl, (_ms, loading) => {
      loads.push(loading);
      if (loads.length > 3 || !pace.took(4, loading)) { clock.dispose(); resolve(); return; }
      clock.start(); clock.stop();
    });
    clock.start(); clock.stop();
    clock.start(); clock.stop(true);
    clock.start(); clock.stop();
  });
  expect(loads).toEqual([true, false, false]);
  expect(pace.room).toBe(50e6);
});

test("slow pictures without real models say nothing about the models", () => {
  const pace = studioPace();
  // Shaders and textures of a design that has just been opened.
  for (let i = 0; i < 5; i++) expect(pace.took(300)).toBe(false);
  expect(draw(pace, 1e7)).toBe(50e6);
});

test("nothing changes while every model is real already", () => {
  const pace = studioPace(), {room} = pace;
  expect(pace.took(1)).toBe(false);
  expect(pace.room).toBe(room);
});
