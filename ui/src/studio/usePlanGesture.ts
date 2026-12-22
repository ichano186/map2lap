import {useEffect, useRef, useState, type MouseEvent, type PointerEvent} from "react";
import {curveAt, distance, dot, minus, mul, nearest, plus, point, right, station, type Section, type Vec} from "./curves";
import {drawStroke, toWorld, type Camera, type Size} from "./drawing";
import {add, dragCurve, dragHandle, movePoint, remove, translate, type Layout} from "./layout";
import type {Spot} from "./cut";
import type {Side} from "./edges";
import {edgeWidth, setEdgeWidth} from "./roadEdges";
import type {Studio} from "./useStudio";

type Action =
  | {kind:"pan"; origin: Camera}
  | {kind:"add"}
  | {kind:"mark"; spot: Spot}
  | {kind:"sketch"; stroke: Vec[]}
  | {kind:"point"; index: number}
  | {kind:"bend" | "move"; index: number; t: number; linked: boolean; part: Section}
  | {kind:"edge"; index: number; side: Side; part: Section}
  | {kind:"handle"; index: number; side: "out" | "in"; linked: boolean; part: Section};
type Gesture = Action & {id: number; plan: Layout; start: Vec; screen: Vec; moved: boolean};
type PlanEvent = PointerEvent<SVGSVGElement>;

export function pixel(e: {clientX: number; clientY: number}, viewport: Element) {
  const box = viewport.getBoundingClientRect();
  return {x:e.clientX-box.left,y:e.clientY-box.top};
}

/** How far a place lies beside the road, measured outward on one side. Pure. */
function beside(part: Section, p: Vec, side: Side) {
  const t = nearest(part,p);
  return dot(minus(p,point(part,t)),right(curveAt(part,t).direction))*(side==="right" ? 1 : -1);
}

/** Apply the displacement to the original geometry each frame. Pure. */
function reshape(g: Gesture, delta: Vec) {
  switch (g.kind) {
    case "point": return movePoint(g.plan,g.index,plus(g.plan.nodes[g.index],delta));
    case "move": return translate(g.plan,g.index,delta,g.part);
    case "bend": return dragCurve(g.plan,g.index,g.t,delta,g.linked,g.part);
    case "edge": {
      // Half metres, as the wheel sets them. The road itself bends the direction of the pull.
      const pull = beside(g.part,plus(g.start,delta),g.side)-beside(g.part,g.start,g.side);
      return setEdgeWidth(g.plan,g.index,g.side,Math.round(2*(edgeWidth(g.plan,g.index,g.side)+pull))/2);
    }
    case "handle": {
      const start = "c" in g.part ? (g.side==="out" ? g.part.c : g.part.d) : g.start;
      return dragHandle(g.plan,g.index,g.side,plus(start,delta),g.linked,g.part);
    }
    default: return g.plan;
  }
}

/** Hit tests use the plan SVG. A single captured pointer owns each preview through release or cancellation. */
export function usePlanGesture(model: Studio, camera: Camera, size: Size, move: (v:Camera)=>void) {
  const current = useRef<Gesture | null>(null);
  const [ink, setInk] = useState<Vec[]>([]);
  const {plan,road,tool,select,change,setCursor} = model;
  const world = (e: MouseEvent<SVGSVGElement>) => toWorld(camera,pixel(e,e.currentTarget),size);
  const begin = (e: PlanEvent) => {
    if (e.button > 1 || current.current) return;
    const {node,section,handle,edge,strip} = (e.target as SVGElement).dataset;
    const start = world(e), screen = pixel(e,e.currentTarget);
    let action: Action;
    if (e.button === 1 || tool === "pan") {
      e.preventDefault();
      action = {kind:"pan",origin:camera};
    } else if (tool === "cut" && (node !== undefined || section !== undefined)) {
      // The last point of a route has no section of its own.
      const k = +(node ?? section)!, end = node !== undefined && k === road.sections.length;
      action = {kind:"mark",spot:end ? {section:k-1,t:1} : {section:k,t:node !== undefined ? 0 : nearest(road.sections[k],start)}};
    } else if (tool === "freehand" && (node === undefined || +node === plan.nodes.length-1)) {
      action = {kind:"sketch",stroke:[start]};
    } else if (handle === "out" || handle === "in") {
      action = {kind:"handle",side:handle,index:model.section,linked:!e.altKey,part:road.sections[model.section]};
    } else if (edge === "left" || edge === "right") {
      const index = +strip!, part = road.sections[index];
      action = {kind:"edge",index,side:edge,part};
      select(plan.nodes[index].curve.kind === "corner" ? {point:index} : {section:index,t:nearest(part,start)});
      model.setEdgeSide(edge);
    } else if (node !== undefined) {
      action = {kind:"point",index:+node};
      select({point:+node});
    } else if (section !== undefined && plan.nodes[+section].curve.kind === "corner") {
      action = {kind:"point",index:+section};
      select({point:+section});
    } else if (section !== undefined) {
      const t = nearest(road.sections[+section],start);
      action = {kind:e.shiftKey || model.moveMode ? "move" : "bend",index:+section,t,linked:!e.altKey,part:road.sections[+section]};
      select({section:+section,t});
    } else action = tool === "points" ? {kind:"add"} : {kind:"pan",origin:camera};
    e.currentTarget.setPointerCapture(e.pointerId);
    current.current = {...action,id:e.pointerId,plan,start,screen,moved:false};
    setCursor(null);
  };

  const update = (e: PlanEvent, finish = false) => {
    const g = current.current;
    if (!g) {
      const {section,node} = (e.target as SVGElement).dataset;
      if (section !== undefined) {
        const part = road.sections[+section];
        setCursor(station(part,nearest(part,world(e))));
      } else setCursor(node !== undefined ? road.sections[+node]?.s ?? road.length : null);
      return;
    }
    if (g.id !== e.pointerId) return;
    if (finish) current.current = null;
    const screen = pixel(e,e.currentTarget), p = world(e);
    if (distance(g.screen,screen) >= 3) g.moved = true;
    if (g.kind === "pan") {
      if (finish && !g.moved && tool === "select") select(null);
      else move({...minus(g.origin,mul(minus(screen,g.screen),1/g.origin.zoom)),zoom:g.origin.zoom});
    } else if (g.kind === "sketch") {
      if (distance(g.stroke.at(-1)!,p)*camera.zoom >= (finish ? .01 : 2)) g.stroke.push(p);
      if (finish) {
        const draft = drawStroke(g.plan,g.stroke,camera.zoom,model.smoothing);
        if (draft !== g.plan && change(draft)) select({point:draft.nodes.length-1});
        setInk([]);
      } else setInk([...g.stroke]);
    } else if (g.kind === "add") {
      if (finish && !g.moved && change(add(g.plan,[p]))) select({point:g.plan.nodes.length});
    } else if (g.kind === "mark") {
      if (finish && !g.moved) model.setMarks(model.marks.length===1 ? [...model.marks,g.spot] : [g.spot]);
    } else if (g.moved) {
      change(reshape(g,minus(p,g.start)),!finish);
    } else if (finish && tool === "points" && g.kind === "point" && !g.index && !plan.closed && plan.nodes.length >= 3) {
      if (change({...plan,closed:true})) model.setTool("select");
    }
  };

  const abort = () => {
    if (!current.current) return;
    current.current = null;
    setInk([]);
    model.cancel();
  };
  useEffect(() => {
    const interrupt = (e: KeyboardEvent) => {
      if (current.current && e.key === "Escape") { current.current = null; setInk([]); }
    };
    window.addEventListener("keydown",interrupt);
    return () => window.removeEventListener("keydown",interrupt);
  },[]);

  const doubleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (tool !== "points" && tool !== "select") return;
    const hit = document.elementFromPoint(e.clientX,e.clientY) as SVGElement | null;
    const section = hit?.dataset.section;
    if (section !== undefined) model.insert(+section,nearest(road.sections[+section],world(e)));
  };
  const contextMenu = (e: MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    const {node} = (e.target as SVGElement).dataset;
    if (node !== undefined) change(remove(plan,+node));
    select(null);
    setCursor(null);
  };

  return {ink, current, events:{onPointerDown:begin,onPointerMove:(e:PlanEvent)=>update(e),
    onPointerUp:(e:PlanEvent)=>update(e,true),onLostPointerCapture:abort,onPointerCancel:abort,
    onDoubleClick:doubleClick,onContextMenu:contextMenu,onPointerLeave:()=>setCursor(null)}};
}
