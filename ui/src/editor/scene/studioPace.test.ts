import {expect, test} from "bun:test";
import {studioPace} from "./studioPace";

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

test("one slow picture means nothing, several in a row take models away for good", () => {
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
