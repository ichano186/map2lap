import {memo} from "react";
import type {Vec} from "./curves";
import type {EdgeStrip} from "./roadEdges";
import styles from "./EdgeBands.module.css";

const line = (points: Vec[]) => points.map(p => p.x.toFixed(3)+","+p.y.toFixed(3)).join(" ");
const lines = (parts: Vec[][]) => parts.map(part => "M"+line(part)).join("");

/** The entered road edges under the road: runoff in the colour of its surface, kerb, barrier, and red where it does not fit. */
export const EdgeBands = memo(function EdgeBands({strips}: {strips: EdgeStrip[]}) {
  return <g className={styles.bands}>{strips.map(({section,side,surface,barrier,inner,outer,kerb,tight}) =>
    <g key={section+side} data-testid="studio-edge" data-surface={surface ?? "automatic"}>
      <polygon points={line(inner)+" "+line([...outer].reverse())} className={styles.strip}/>
      {kerb.length>0 && <><path d={lines(kerb)} className={styles.kerb}/><path d={lines(kerb)} className={styles.stripes}/></>}
      {barrier && <polyline points={line(outer)} className={styles.barrier} vectorEffect="non-scaling-stroke"/>}
      {tight.length>0 && <path d={lines(tight)} data-testid="studio-edge-tight" className={styles.tight} vectorEffect="non-scaling-stroke"/>}
    </g>)}</g>;
});

/** The outer line of each strip, which can be pulled to set its width. */
export const EdgeGrips = memo(function EdgeGrips({strips,zoom}: {strips: EdgeStrip[]; zoom: number}) {
  return strips.filter(({inner,outer}) => outer.some((p,i) => Math.hypot(p.x-inner[i].x,p.y-inner[i].y)>1)).map(({section,side,outer}) =>
    <polyline key={section+side} points={line(outer)} strokeWidth={12/zoom} className={styles.grip} data-testid="studio-edge-grip"
      data-edge={side} data-strip={section}/>);
});
