import {sectionAt} from "./curves";
import {crossSection} from "./layout";
import {profile} from "./profile";
import type {Ribbon, Row} from "./road";

// Keep these in step with track/songdeck.py. Sixteen strips shorten a diagonal
// across a changing bank to 62.5 cm on a ten-metre-wide road.
export const STRIPS = 16;
// About 2.2 million extra vertices at most for the preview of a very long import.
export const EXTRA_PREVIEW_ROWS = 131072;
const PITCH = .25, FINE_PITCH = .10;
// A change of one percentage point in ten metres, equivalent to a vertical
// radius of about a kilometre. A steady climb can keep the normal pitch.
const SLOPE_RATE = .001;

/** Split both approaches to a crest or dip and quick changes of grade or banking. Pure. */
function steps(a:Row,b:Row) {
  const ds=b.s-a.s;
  const fine=Math.abs(a.grade-b.grade)>=ds*SLOPE_RATE ||
    Math.abs(a.crossSlope-b.crossSlope)>=ds*SLOPE_RATE ||
    (a.grade!==b.grade && a.grade*b.grade<=0);
  return Math.max(1,Math.ceil(Math.hypot(ds,b.h-a.h)/(fine ? FINE_PITCH : PITCH)-1e-8));
}

/** A compact grid only for the asphalt. Retain every guide row, even on an oversized import. Pure. */
export function pavement(surface:Ribbon,extraBudget=Infinity) {
  const {plan,road,parts}=surface, elevation=profile(plan,road);
  let extra=0;
  const counts=parts.map(({rows})=>rows.map((row,j)=>{
    const n=j ? steps(rows[j-1],row) : 1;
    extra+=n-1;
    return n;
  }));
  const scale=extra>extraBudget ? extraBudget/extra : 1;
  let size=0;
  const ends=counts.map(spans=>{
    for (let j=0;j<spans.length;j++) {
      spans[j]=1+Math.floor((spans[j]-1)*scale);
      size+=spans[j];
    }
    return size;
  });
  const position=new Float32Array(size*(STRIPS+1)*3);
  const stations=new Float32Array(size);
  let cursor=0;
  function write(a:Row,b:Row,t:number) {
    const u=1-t, s=t===1 ? b.s : a.s+(b.s-a.s)*t;
    let x=b.x, y=b.y, h=b.h, rise=b.rise, dx=b.right.x-b.x, dy=b.right.y-b.y;
    if (t!==1) {
      // Re-evaluate the authored curves. Subdividing just the old triangles
      // leaves a vertical kink at every original sample of a rounded crest.
      const hit=sectionAt(road,s);
      const {width,bank}=crossSection(plan,hit.i,hit.t);
      x=hit.position.x; y=hit.position.y;
      h=elevation.at(s).height;
      rise=Math.tan(bank*Math.PI/180)*width/2;
      // Blend the guide directions into the shared bisector at an explicit
      // corner. Jumping straight to its tangent folds the innermost cells.
      dx=u*(a.right.x-a.x)+t*dx;
      dy=u*(a.right.y-a.y)+t*dy;
      const scale=width/2/(Math.hypot(dx,dy)||1);
      dx*=scale; dy*=scale;
    }
    let k=cursor*(STRIPS+1)*3;
    stations[cursor++]=s;
    // Keep the outside edges exactly on the coarser terrain chords.
    position[k++]=u*a.left.x+t*b.left.x;
    position[k++]=u*(a.h+a.rise)+t*(b.h+b.rise);
    position[k++]=u*a.left.y+t*b.left.y;
    for (let j=1;j<STRIPS;j++) {
      const fraction=2*j/STRIPS-1;
      position[k++]=x+fraction*dx;
      position[k++]=h-fraction*rise;
      position[k++]=y+fraction*dy;
    }
    position[k++]=u*a.right.x+t*b.right.x;
    position[k++]=u*(a.h-a.rise)+t*(b.h-b.rise);
    position[k]=u*a.right.y+t*b.right.y;
  }
  parts.forEach(({rows},i)=>{
    write(rows[0],rows[0],1);
    for (let j=1;j<rows.length;j++) {
      const n=counts[i][j];
      for (let k=1;k<=n;k++) write(rows[j-1],rows[j],k/n);
    }
  });
  return {position,stations,ends};
}
