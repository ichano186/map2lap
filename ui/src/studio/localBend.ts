import {settle} from "./arcs";
import {INSIDE} from "./autoCurve";
import {withHeights,type BandRow} from "./band";
import {tangentStep} from "./corners";
import {angle, curveAt, distance, minus, point, sectionAt, spiral, station, type Vec} from "./curves";
import {cut,merge} from "./cut";
import {foldGroups, problems} from "./joints";
import {applyCurve, cornerOf, crossSections, isLap, next, patch, trace, type Layout} from "./layout";
import {profile} from "./profile";
import {ribbon} from "./road";

/** The continuous fold nearest the selection. The section may include several street turns. Pure. */
export function bendAt(plan:Layout,i:number,t?:number) {
  const road=trace(plan), surface=ribbon(plan,road,profile(plan,road));
  const groups=foldGroups(surface), near=station(road.sections[i],t ?? .5);
  let where=Infinity, away=Infinity, selected:typeof groups[number]=[];
  for (const group of groups) for (const fold of group) if (fold.section===i) {
    const s=station(road.sections[i],fold.t), d=Math.abs(near-s);
    if (d<away) { where=s; away=d; selected=group; }
  }
  // Two nearby folds must still be two separate repairs, even over the lap seam.
  const lap=isLap(plan);
  let back=Infinity,ahead=Infinity;
  for (const other of groups) if (other!==selected) {
    const before=where-other.at(-1)!.to, after=other[0].from-where;
    if (lap || before>0) back=Math.min(back,before<0 ? before+road.length : before);
    if (lap || after>0) ahead=Math.min(ahead,after<0 ? after+road.length : after);
  }
  return {surface,where,selected,back,ahead};
}

interface End {i:number; t:number}
interface Turn {from:End; to:End; at:Vec; sweep:number}

/** Find the two tangencies of one circle with the existing road. The incoming and outgoing
 * tangents meet at the corner. Each touches the circle exactly radius × tan(turn/2) before
 * or after that point. On a curved approach repeat with the directions at the new cuts. Pure. */
function tangencies({surface:{plan,road},where,back,ahead}:ReturnType<typeof bendAt>,corner:boolean):Turn|null {
  const lap=isLap(plan), across=crossSections(plan), length=road.length;
  const read=(s:number)=>{
    const {i,t,position:p}=sectionAt(road,lap ? (s+length)%length : s);
    const u=curveAt(road.sections[i],t).direction;
    return {i,t,p,u,half:across(i,t).width/2};
  };
  const need=read(where).half+INSIDE;
  // A 150° street corner needs just under four radii. Beyond that only fit a hairpin
  // if its curving approaches still lie close. Do not go looking on another street.
  const reach=Math.min(4*need,length/2);
  let a=where-Math.min(need,back/2),b=where+Math.min(need,ahead/2);
  for (let k=0;k<60;k++) {
    if (a>=where || b<=where || where-a>=back || b-where>=ahead || where-a>reach || b-where>reach || !lap && (a<0 || b>length)) return null;
    const from=read(a), to=read(b), step=tangentStep(from,to,INSIDE,!corner);
    if (!step) return null;
    if (Math.max(Math.abs(step.before),Math.abs(step.after))<1e-8)
      return {from,to,at:step.at,sweep:step.sweep};
    // At a roundabout the leg itself bends. Half steps keep the estimates on either side of the turn.
    a+=step.before/2;
    b+=step.after/2;
  }
  return null;
}

/** A fold at a free end has just one tangent to meet. Keep that end in its original place
 * and join a short arc to the untouched road one radius beyond the fold. Pure. */
function atEnd(plan:Layout,{surface:{road},selected,where,back,ahead}:ReturnType<typeof bendAt>) {
  if (isLap(plan) || selected.length!==1) return null;
  const [{section,from,to}]=selected, {width}=crossSections(plan)(section,selected[0].t), need=width/2+INSIDE;
  const first=where<=need;
  if (!first && where<road.length-need) return null;
  const at=first ? to+need : from-need;
  if (at<=0 || at>=road.length || at-where>=ahead || where-at>=back) return null;
  const {i,t}=sectionAt(road,at);
  if (i!==section || i!==(first ? 0 : road.sections.length-1)) return null;
  const draft=cut(plan,i,t,road);
  if (!draft) return null;
  const k=first ? i : i+1, chord=minus(draft.nodes[k+1],draft.nodes[k]);
  const {direction}=curveAt(road.sections[i],t), sweep=2*(first ? angle(chord,direction) : angle(direction,chord));
  if (Math.abs(sweep)>180) return null;
  const result=applyCurve(draft,k,Math.abs(sweep)<1e-8 ? {kind:"line"} : {kind:"arc",sweep});
  return keepApproaches(draft,result);
}

/** A cut at the tip already supplies the corner's point. Merge the two short pieces and
 * retain its ID and height marks. Never take away the start or a change of road type. Pure. */
function streetCorner(plan:Layout,parts:number[],at:Vec,newId:number) {
  const [start,joint]=parts, curve={kind:"corner" as const,at,radius:INSIDE};
  if (parts.length===1) return keepApproaches(plan,applyCurve(plan,start,curve));
  if (parts.length!==2 || !joint) return null;
  const a=plan.nodes[start], b=plan.nodes[joint];
  if (b.id===plan.datum || a.structure!==b.structure || a.clear!==b.clear || b.width!==undefined || b.bank!==undefined ||
    b.lanes!==undefined || JSON.stringify(a.edges)!==JSON.stringify(b.edges) || JSON.stringify(a.deck)!==JSON.stringify(b.deck)) return null;
  const joined=merge(plan,{point:joint});
  if (!joined) return null;
  const one=keepApproaches(plan,applyCurve(joined.plan,joined.section,curve));
  // Only a fresh cut can take the old tip's ID. A portal at a tangency keeps its own.
  const fresh=[joined.section,next(one,joined.section)].find(i=>one.nodes[i].id>=newId);
  if (fresh===undefined) return null;
  const id=one.nodes[fresh].id;
  return {...patch(one,fresh,{id:b.id}),levels:one.levels.map(k=>k.node===id ? {...k,node:b.id} : k)};
}

/** Keep a point that already lies on a tangency, including a bridge end or tunnel portal. Pure. */
function divideAt(plan:Layout,{i,t}:End) {
  const road=trace(plan), part=road.sections[i], s=station(part,t)-part.s;
  // The fit converges within a fraction of a micrometre. A cut at this precision is already a knot.
  if (s<1e-6) return {plan,id:plan.nodes[i].id};
  if (part.length-s<1e-6) return {plan,id:plan.nodes[next(plan,i)].id};
  const result=cut(plan,i,t,road);
  return result && {plan:result,id:plan.nextId};
}

/** Cut right to left so the first split leaves the second parameter on a known piece. Pure. */
function divide(plan:Layout,{from,to}:Turn) {
  const wraps=from.i>to.i || from.i===to.i && from.t>to.t;
  const [a,b]=wraps ? [to,from] : [from,to];
  const first=divideAt(plan,b);
  if (!first) return null;
  const second=divideAt(first.plan,a.i===b.i && first.plan!==plan ? {...a,t:a.t/b.t} : a);
  if (!second || first.id===second.id) return null;
  const both=second.plan, index=(id:number)=>both.nodes.findIndex(n=>n.id===id);
  const i=index(second.id), j=index(first.id);
  return {both,start:wraps ? j : i,finish:wraps ? i : j};
}

/** A height mark on a band affected the measurements around it. On a new curve that mark
 * becomes a free height between the bands. Keep its former effect at the approach rows,
 * accounting for other marks that still move them. Pure. */
function keepApproaches(before:Layout,after:Layout) {
  if (!before.levels.length) return after;
  const old=trace(before), road=trace(after), was=profile(before,old), now=profile(after,road);
  const byId=new Map(before.nodes.map(({id},i)=>[id,old.sections[i]]));
  const nodes=after.nodes.map((node,i)=>{
    const here=road.sections[i], there=byId.get(node.id), {curve}=node;
    if (curve.kind!=="band" || !here || !there || !("line" in here) || !("line" in there)) return node;
    let rows:BandRow[]|undefined;
    for (const [k,row] of curve.rows.entries()) {
      const shift=was.at(there.s+there.line.s[k]).height-now.at(here.s+here.line.s[k]).height;
      if (Math.abs(shift)<1e-8) continue;
      rows ??= curve.rows.slice();
      const [x,y,h,...rest]=row;
      rows[k]=[x,y,h+shift,...rest];
    }
    if (!rows) return node;
    const marks=after.levels.filter(mark=>mark.node===node.id).map(mark=>mark.t);
    return {...node,curve:withHeights(curve,here.line,rows,marks)};
  });
  return {...after,nodes};
}

/** Only the piece between the two tangencies changes. A timing line or other pre-existing
 * joint inside the arc stays at the same share of the bend. Pure. */
function replace(plan:Layout,turn:Turn,corner:boolean) {
  const cut=divide(plan,turn);
  if (!cut) return null;
  const {both,start,finish}=cut, {sweep,at}=turn;
  // A corner owns both contacts. A second one at the same point would move the first when resized.
  if (corner && (cornerOf(both,start)>=0 || cornerOf(both,finish)>=0)) return null;
  const {sections}=trace(both), parts:number[]=[];
  for (let k=start;k!==finish;k=next(both,k)) {
    const node=both.nodes[k];
    if (node.gap || node.curve.kind==="corner" || node.structure!==both.nodes[start].structure) return null;
    parts.push(k);
  }
  if (corner) return streetCorner(both,parts,at,plan.nextId);
  const whole=parts.reduce((sum,i)=>sum+sections[i].length,0);
  const circle=spiral(both.nodes[start],both.nodes[finish],sweep,1);
  let result=both,t=0;
  for (const i of parts) {
    const share=sections[i].length/whole;
    result=applyCurve(result,i,{kind:"arc",sweep:sweep*share});
    if (i!==start) result=patch(result,i,point(circle,t));
    t+=share;
  }
  return keepApproaches(both,result);
}

/** A nearby repaired turn no longer has a fold to warn the search about it.
 * A cut through it would silently turn a corner into two arcs. Pure. */
export function keepsTurns({surface:{plan,road},selected}:ReturnType<typeof bendAt>,done:Layout) {
  const index=new Map(done.nodes.map((n,i)=>[n.id,i]));
  return road.sections.every((_,i)=>{
    const node=plan.nodes[i];
    if (node.gap || node.curve.kind!=="corner" && node.curve.kind!=="arc" || selected.some(f=>f.section===i)) return true;
    const j=index.get(node.id);
    if (j===undefined || done.nodes[j].curve!==node.curve) return false;
    const a=plan.nodes[next(plan,i)], b=done.nodes[next(done,j)];
    return a.id===b.id && distance(node,done.nodes[j])<1e-6 && distance(a,b)<1e-6;
  });
}

/** A joined fan is editable too. Widening one must remove the tight spot and may
 * never buy a smoother turn with an extra warning elsewhere. Pure. */
export function bendScore(plan:Layout,surface?:ReturnType<typeof ribbon>) {
  const road=surface?.road ?? trace(plan);
  const strip=surface ?? ribbon(plan,road,profile(plan,road));
  const warnings=problems(plan,road,strip).length;
  const joined=foldGroups(strip).filter(group=>group.every(f=>f.joined)).length;
  return {warnings,total:warnings+joined};
}

export function improves(a:ReturnType<typeof bendScore>,b:ReturnType<typeof bendScore>) {
  return b.warnings<=a.warnings && b.total<a.total;
}

/** Replace the selected fold with an ordinary Studio corner or arc. If a circle fits
 * but a section point blocks its cut, keep that point and both approaches. Pure. */
export function localBend(plan:Layout,site:ReturnType<typeof bendAt>,corner:boolean) {
  const {surface,where}=site;
  if (!Number.isFinite(where)) return {fixed:null,tryWhole:false};
  const fit=tangencies(site,corner);
  const draft=fit ? replace(plan,fit,corner) : !corner && atEnd(plan,site);
  const done=draft && settle(draft);
  const fixed=done && keepsTurns(site,done) && improves(bendScore(plan,surface),bendScore(done)) ? done : null;
  return {fixed,tryWhole:!fit};
}
