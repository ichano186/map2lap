import {expect, test} from "bun:test";
import {renderToStaticMarkup} from "react-dom/server";
import type {ReactElement} from "react";
import {BaseGround, Cliffs} from "./BaseGround";

/** The panel's own button and the window behind it. */
function parts(choice: ReactElement) {
  const html = renderToStaticMarkup(choice), at = html.indexOf('role="dialog"');
  return {panel: html.slice(0, at), window: html.slice(at)};
}
const nothing = () => {};

test("the panel holds one button that names the choice, and the window holds the rest", () => {
  const grounds = ["Grass", "Dry grass", "Earth", "Sand", "Gravel", "Snow"], rocks = ["Grey rock", "Rugged", "Limestone", "Dark rock", "Sandstone", "Red layers", "Lava", "Ice"];
  for (const [choice, name, ready] of [[<BaseGround choose={nothing}/>, "Grass", grounds], [<BaseGround value="snow" choose={nothing}/>, "Snow", grounds],
    [<BaseGround value="sand#8040c0" choose={nothing}/>, "Sand", grounds], [<Cliffs choose={nothing}/>, "Grey rock", rocks],
    [<Cliffs value={{rock: "red", colour: "#8040c0"}} choose={nothing}/>, "Red layers", rocks]] as const) {
    const {panel, window} = parts(choice);
    expect(panel.match(/<button/g)).toHaveLength(1);
    expect(panel).toContain(name+"</button>");
    for (const own of ready) expect(window).toContain("<span>"+own+"</span>");
    expect(window).toContain('aria-label="Hue"');
    if (name === "Sand" || name === "Red layers") expect(window).toContain('value="#8040C0"');
  }
  expect(parts(<Cliffs own="From design" choose={nothing}/>).panel).toMatch(/<button[^>]*disabled/);
});
