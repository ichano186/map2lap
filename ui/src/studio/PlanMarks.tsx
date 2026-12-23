import {handlePair, type Vec} from "./curves";
import {drawStroke} from "./drawing";
import {cornerOf, crossSection, sectionAtPoint, trace, type Layout} from "./layout";
import {MAX_NODES} from "./project";
import {lean} from "./selectionInfo";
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

/** The higher edge of the selected section or point, with the banking there. */
export function BankMark({model,view}: {model:Studio; view:Placing}) {
  const {plan,surface,section,selectedNode:point} = model, rows = surface.parts[section]?.rows;
  if (!rows?.length || surface.parts[section].gap) return null;
  const {bank} = point>=0 ? sectionAtPoint(plan,point) : crossSection(plan,section,.5);
  // The last point of a route is the end of its last section.
  const row = point<0 ? rows[rows.length>>1] : point===section ? rows[0] : rows.at(-1)!;
  const at = bank && view.place(bank>0 ? row.left : row.right,row.s);
  return at ? <g transform={at} className={styles.bank} data-testid="studio-bank"><path d="M-7 0H7L0 -10Z"/><text x={11} y={0}>{lean(bank)}</text></g> : null;
}
