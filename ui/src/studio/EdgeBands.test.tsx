import {expect, test} from "bun:test";
import {renderToStaticMarkup} from "react-dom/server";
import {EdgeGrips} from "./EdgeBands";
import type {EdgeStrip} from "./roadEdges";

const row = (y: number) => [{x:0,y,h:0},{x:50,y,h:0}];
const strip = (shoulder: number, outer: number) => ({section:0,side:"right",inner:row(0),shoulder:row(shoulder),outer:row(outer),kerb:[],tight:[]}) as unknown as EdgeStrip;
const pulls = (strips: EdgeStrip[]) => renderToStaticMarkup(<svg><EdgeGrips strips={strips} width={2}/></svg>).match(/data-edge="right"/g)?.length ?? 0;

test("only a shoulder can be pulled, not the runoff behind it", () => {
  expect(pulls([strip(2,8)])).toBe(1);
  expect(pulls([strip(0,6)])).toBe(0);
});
