import {expect, test} from "bun:test";
import {renderToStaticMarkup} from "react-dom/server";
import {RoadChoices} from "./RoadControls";
import type {RoadLook} from "./roadLook";

const html = (look: RoadLook | undefined, designed = false, own?: string) => renderToStaticMarkup(<RoadChoices look={look} designed={designed} own={own} set={() => {}}/>);
/** The buttons of the panel itself, without those of the windows. */
const buttons = (text: string) => [...text.matchAll(/<button[^>]*aria-haspopup[^>]*>.*?<\/button>/g)].map(([b]) => [b.replace(/<[^>]*>/g, ""), b.includes("disabled")]);

test("the panel names the surface and the lines, and a design keeps both until a surface is chosen", () => {
  expect(buttons(html(undefined))).toEqual([["Asphalt", false], ["Edges &amp; centre", false]]);
  expect(buttons(html(undefined, true))).toEqual([["From design", false], ["From design", true]]);
  expect(buttons(html({surface: "setts", lines: {edge: "none", centre: "none", edgeColour: "white", centreColour: "white"}}, true))).toEqual([["Cobbles", false], ["None", false]]);
  expect(buttons(html(undefined, false, "From track"))).toEqual([["From track", true], ["From track", true]]);
  expect(html(undefined)).not.toContain("<span>From design</span>");
  expect(html({surface: "dark"}, true)).toContain("<span>From design</span>");
});
