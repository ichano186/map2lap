import {folded, roundOff} from "./bends";
import {clamp, distance, minus, mul, plus, type Route, type Vec} from "./curves";
import {add, type Layout} from "./layout";
import {closeCircuit} from "./startPit";
import {simplify} from "./project";

export interface Camera extends Vec {zoom: number}
export interface Size {width: number; height: number}
const limitZoom = (zoom: number) => clamp(zoom,.00001,32);

/** World position of a pixel relative to the plan viewport. Pure. */
export function toWorld(camera: Camera, pixel: Vec, size: Size) {
  return plus(camera,mul(minus(pixel,{x:size.width/2,y:size.height/2}),1/camera.zoom));
}

/** Anchor the zoom to a chosen screen pixel. Pure. */
export function zoomAt(camera: Camera, pixel: Vec, size: Size, factor: number) {
  const next = {...camera,zoom:limitZoom(camera.zoom*factor)};
  return {...plus(camera,minus(toWorld(camera,pixel,size),toWorld(next,pixel,size))),zoom:next.zoom};
}

/** Fit all samples, including large sweeps beyond the plan points. Allow for the controls at the edges
 * and keep the bar at the bottom clear of the road. Pure. */
export function fitCamera(route: Route, nodes: Vec[], size: Size): Camera {
  if (!route.sections.length) return {x:nodes[0]?.x ?? 0, y:nodes[0]?.y ?? 0, zoom:1};
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const {samples} of route.sections) {
    for (const p of samples) {
      minX = Math.min(minX,p.x); minY = Math.min(minY,p.y);
      maxX = Math.max(maxX,p.x); maxY = Math.max(maxY,p.y);
    }
  }
  const along = Math.max(size.width*.6,size.width-136)/Math.max(1,maxX-minX);
  const across = Math.max(size.height*.54,size.height-184)/Math.max(1,maxY-minY);
  const zoom = limitZoom(Math.min(along,across,5));
  return {x:(minX+maxX)/2, y:(minY+maxY)/2+18/zoom, zoom};
}

/** A freehand stroke joins the previous end and snaps within a marker's reach of the start. Pure. */
export function drawStroke(plan: Layout, stroke: Vec[], zoom: number, smoothing: number, finish = true): Layout {
  const draw = (tolerance: number) => {
    const last = plan.nodes.at(-1), points = simplify(stroke,tolerance);
    if (last && points.length && distance(points[0],last)*zoom < 12) points.shift();
    if (!points.length) return plan;
    const start = plan.nodes[0] ?? points[0];
    const close = plan.nodes.length+points.length >= 4 && distance(points.at(-1)!,start)*zoom <= 12;
    if (close) points.pop();
    return add(close ? {...plan,closed:true} : plan,points);
  };
  const fine = draw(smoothing/zoom), from = plan.nodes.length;
  // Rounding waits for the end of the stroke, because it is too slow for every move of the pointer.
  if (!finish) return fine;
  // A road cannot follow a tremor that is much smaller than its own width.
  const drawn = folded(fine).some(i => i >= from-1) ? roundOff(draw(Math.max(smoothing/zoom,plan.width/20)),from) : fine;
  // Closing can rotate the points and split the grid straight. Round the new points first.
  return drawn.closed && !plan.closed ? closeCircuit({...drawn,closed:false}) : drawn;
}

/** Readable ruler steps at any magnification. Pure. */
export function tickStep(span: number) {
  const base = 10 ** Math.floor(Math.log10(span || 1));
  return base * (span/base < 1.5 ? 1 : span/base < 3.5 ? 2 : span/base < 7.5 ? 5 : 10);
}
