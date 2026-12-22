import {handlePair, type Vec} from "./curves";
import {drawStroke} from "./drawing";
import {cornerOf, trace, type Layout} from "./layout";
import {MAX_NODES} from "./project";
import type {Studio} from "./useStudio";
import styles from "./PlanMarks.module.css";

/** Where a view draws things of a fixed size on the screen. s is the distance along the road that gives a place its height.
 * Without one it lies on the ground. */
export interface Placing {
  place: (p: Vec, s?: number) => string | undefined; // SVG transform, or undefined out of sight
  trail: (points: Vec[], s?: number) => string;      // points of an SVG polyline
}

/** The line being sketched and the points it will become. */
export function Sketch({plan,ink,smoothing,view}: {plan:Layout; ink:{stroke:Vec[]; zoom:number}; smoothing:number; view:Placing}) {
  const draft = drawStroke(plan,ink.stroke,ink.zoom,smoothing,false);
  const added = draft.nodes.length<=MAX_NODES ? draft.nodes.slice(plan.nodes.length) : [];
  const parts = added.length ? trace(draft).sections.slice(Math.max(0,plan.nodes.length-1)) : [];
  return <g className={styles.ink}>
    <polyline points={view.trail(ink.stroke)} className={styles.stroke} vectorEffect="non-scaling-stroke"/>
    {parts.map((p,i)=><polyline key={i} points={view.trail(p.samples)} vectorEffect="non-scaling-stroke"/>)}
    {added.map(p=>{
      const at = view.place(p);
      return at && <circle key={p.id} data-testid="studio-sketch-node" r={4} transform={at}/>;
    })}
  </g>;
}

/** The two handles of the selected Bézier section. */
export function Handles({model,view}: {model:Studio; view:Placing}) {
  const part = model.road.sections[model.section], node = model.plan.nodes[model.section];
  const controls = part && node.curve.kind === "bezier" && !node.gap && handlePair(part);
  return controls && <g className={styles.arms}>
    {controls.map((p,i) => {
      const s = i ? part.s+part.length : part.s, at = view.place(p,s);
      return at && <g key={i}>
        <polyline points={view.trail([i ? part.b : part.a,p],s)} vectorEffect="non-scaling-stroke"/>
        <g transform={at}>
          <rect x={-5} y={-5} width={10} height={10} rx={2}/>
          <circle r={10} data-testid="studio-handle" data-handle={i ? "in" : "out"} className={styles.hit}/>
        </g>
      </g>;
    })}
  </g>;
}

export function Points({model,view}: {model:Studio; view:Placing}) {
  const {plan,road,closed,selectedNode,issues} = model;
  return plan.nodes.map((node,i) => {
    const corner = cornerOf(plan,i);
    if (corner >= 0 && corner !== i) return null;
    const at = view.place(node.curve.kind === "corner" && corner === i ? node.curve.at : node,road.sections[i]?.s ?? road.length);
    if (!at) return null;
    const first = i === 0, last = !closed && !first && i === plan.nodes.length-1;
    const label = first ? "Start" : last ? "Finish" : null;
    return <g key={node.id} transform={at} className={styles.node} data-end={label}
      data-warning={issues.some(p=>p.kind==="kink" && p.point===i) || undefined}>
      {selectedNode === i && <circle className={styles.halo} r={11}/>}
      {corner === i ? <rect className={styles.anchor} x={-5} y={-5} width={10} height={10}/>
        : <circle className={styles.anchor} r={label ? 6.5 : 5}/>}
      {label && <text x={0} y={-14} textAnchor="middle">{label}</text>}
      <circle r={10} data-testid="studio-point" data-node={i} className={styles.hit}/>
    </g>;
  });
}
