import {expect,test} from "bun:test";
import {crc32} from "./crc";
import {effect} from "./designEffects";
import {glints,reflectionLights} from "./glints";

test("the entire RGB table matches songwet.glints across cell boundaries and below zero",()=>{
  const dark=glints([]);
  expect(dark.grid).toEqual([0,0,1,1]);
  expect(crc32(dark.pixels)).toBe(0xf4b373c5);
  const result=glints([[-12,8,24,.7,.5,1],[36,9,-12,1,.6,.3]]);
  expect(result.grid).toEqual([-72,-72,7,6]);
  expect(result.size).toEqual([24,38,8,1]);
  expect(crc32(result.pixels)).toBe(0xf882eea8);
});

test("lights and reflections follow the glass on the arm, rotated and translated in its own frame",()=>{
  const matrices=Float32Array.of(0,0,-1,0, 0,1,0,0, 1,0,0,0, 30,10,20,1);
  const result=reflectionLights([{name:"sodium",matrices,parts:[]}]);
  expect(effect("sodium")?.offset?.[0]).toBeCloseTo(-1.37,1);
  expect(result[0][1]).toBeCloseTo(18.89,1);
  expect(result[0][2]).toBeCloseTo(21.37,1);
  expect(result[0].slice(3)).toEqual([1,.51,.18]);
  expect(reflectionLights([{name:"shophouses#0",matrices,parts:[]}])).toHaveLength(1);
  expect(reflectionLights([{name:"tree/fir",matrices,parts:[]}])).toHaveLength(0);
});
