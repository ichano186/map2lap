import {memo} from "react";
import type {Vec} from "./curves";
import type {EdgePoint, EdgeStrip} from "./roadEdges";
import styles from "./EdgeBands.module.css";

const line = (points: Vec[]) => points.map(p => p.x.toFixed(3)+","+p.y.toFixed(3)).join(" ");
const lines = (parts: Vec[][]) => parts.map(part => "M"+line(part)).join("");

/** The entered road edges under the road: runoff in the colour of its surface, kerb, barrier, and red where it does not fit. */
export const EdgeBands = memo(function EdgeBands({strips}: {strips: EdgeStrip[]}) {
  return <g className={styles.bands}>{strips.map(({section,side,surface,shoulderSurface,barrier,inner,shoulder,outer,kerb,tight}) =>
    <g key={section+side} data-testid="studio-edge" data-surface={surface ?? "automatic"} data-shoulder={shoulderSurface ?? "automatic"}>
      <polygon points={line(inner)+" "+line([...shoulder].reverse())} className={styles.shoulder}/>
      <polygon points={line(shoulder)+" "+line([...outer].reverse())} className={styles.strip}/>
      {apart(inner,shoulder,.01) && apart(shoulder,outer,.01) && <polyline points={line(shoulder)} className={styles.divide} vectorEffect="non-scaling-stroke"/>}
      {kerb.length>0 && <><path d={lines(kerb)} className={styles.kerb}/><path d={lines(kerb)} className={styles.stripes}/></>}
      {barrier && <polyline points={line(outer)} className={styles.barrier} vectorEffect="non-scaling-stroke"/>}
      {tight.length>0 && <path d={lines(tight)} data-testid="studio-edge-tight" className={styles.tight} vectorEffect="non-scaling-stroke"/>}
    </g>)}</g>;
});

const apart = (a: Vec[], b: Vec[], by = 1) => a.some((p,i) => Math.hypot(p.x-b[i].x,p.y-b[i].y)>by);
const drawn = (points: EdgePoint[]) => line(points);

/** The lines of each strip that can be pulled: the outside of the shoulder and that of the runoff. Where both are one line it
 * belongs to the runoff if there is any. The 3D view projects the lines itself. */
export const EdgeGrips = memo(function EdgeGrips({strips,width,trail=drawn}: {strips: EdgeStrip[]; width: number; trail?: (points: EdgePoint[]) => string}) {
  return strips.flatMap(({section,side,inner,shoulder,outer}) => {
    const behind = apart(shoulder,outer), lines = [];
    if (apart(inner,shoulder)) lines.push(["shoulder",shoulder] as const);
    if (behind) lines.push(["runoff",outer] as const);
    return lines.map(([name,points]) => <polyline key={section+side+name} points={trail(points)} strokeWidth={width} className={styles.grip}
      data-testid={name==="runoff" ? "studio-edge-grip" : "studio-shoulder-grip"} data-edge={side} data-strip={section} data-line={name}/>);
  });
});
