import {expect,test} from "bun:test";
import type {Part} from "../model";
import {shapeWriter,shapeReader} from "./shapeBank";

/** A flat-sided prop with a different scale, rotation, millimetre rounding and world UV at each place. */
function prop(x:number,quarter=false):Part {
  const pos:number[]=[],uv:number[]=[],normal:number[]=[],indices:number[]=[];
  const xyz=[[0,0],[1000,0],[1000,1000],[0,1000],[500,1500]];
  for (const [k,i] of [0,2,1,0,3,2,3,4,2].entries()) {
    const [a,b]=xyz[i];
    const u=quarter ? -2*b+(i===1 ? 1 : 0) : a,w=quarter ? 2*a : b;
    pos.push(Math.fround(x+u/1000)-x,0,w/1000);
    uv.push((5*(x*1000+u-w)+4)/10000,-.0002);
    normal.push(0,1,0);
    indices.push(k);
  }
  return {position:Float32Array.from(pos),normal:Float32Array.from(normal),indices:Uint32Array.from(indices),uv:Float32Array.from(uv),material:{name:"Granite"}};
}

test("a template covers repeated rounded shapes, with every UV, face normal and placement correction kept exactly",async()=>{
  const bank=shapeWriter(), p=prop(0), q=prop(50,true), r=prop(0);
  r.normal[1]=r.normal[4]=r.normal[7]=Math.fround(.99999);
  const a=bank.write(p,0,[0,0,0,0]), b=bank.write(q,0,[50,0,0,0]), c=bank.write(r,0,[0,0,0,0]);
  const {blocks,shapes}=bank.finish(), [first,second]=shapes.facets;
  expect(first.template).toBe(second.template);
  expect(first.topology).toBe(second.topology);
  expect(second.delta).toBeDefined();
  expect(second.planar).toBe(true);
  const read=shapeReader(shapes,await Promise.all(blocks.map(b=>b.arrayBuffer())));
  expect(read(a,p.material)).toEqual(p);
  expect(read(b,p.material)).toEqual(q);
  expect(read(c,p.material)).toEqual(r);
});

test("non-grid shapes retain their raw columns, including a one-bit difference in an otherwise identical coordinate",async()=>{
  const bank=shapeWriter(), p=prop(0), q=prop(0);
  new Uint32Array(q.position.buffer)[0]=1;
  bank.write(p,0,[0,0,0,0]);
  const other=bank.write(q,0,[0,0,0,0]);
  const {blocks,shapes}=bank.finish();
  expect(shapes.facets).toHaveLength(1);
  const read=shapeReader(shapes,await Promise.all(blocks.map(b=>b.arrayBuffer())));
  expect(read(other,q.material)).toEqual(q);
});

test("a malformed topology is rejected before exposing a model to the renderer",async()=>{
  const bank=shapeWriter(), p=prop(0), entry=bank.write(p,0,[0,0,0,0]);
  const {blocks,shapes}=bank.finish();
  shapes.facets[0].topology=Number.MAX_SAFE_INTEGER;
  const read=shapeReader(shapes,await Promise.all(blocks.map(b=>b.arrayBuffer())));
  expect(()=>read(entry,p.material)).toThrow();
});

test("the back faces of a collision model use the same local template as the visible-only variant",async()=>{
  const bank=shapeWriter(), p=prop(0), q=prop(50,true);
  for (const key of ["position","uv","normal"] as const) {
    const row=q[key], repeated=new Float32Array(row.length*2);
    repeated.set(row);repeated.set(row,row.length);
    q[key]=repeated;
  }
  q.indices=Uint32Array.from({length:q.indices.length*2},(_,i)=>i);
  bank.write(p,0,[0,0,0,0]);
  const b=bank.write(q,0,[50,0,0,0]), {blocks,shapes}=bank.finish();
  expect(shapes.facets[0].template).toBe(shapes.facets[1].template);
  expect(shapes.facets[0].topology).not.toBe(shapes.facets[1].topology);
  const read=shapeReader(shapes,await Promise.all(blocks.map(b=>b.arrayBuffer())));
  expect(read(b,q.material)).toEqual(q);
});

test("turning a cross arm moves its upright fittings without turning their own faces",async()=>{
  function fittings(alongZ:boolean):Part {
    const base=prop(0);
    const join=(values:Float32Array)=>Float32Array.from([...values,...values,...values]);
    const position=join(base.position);
    for (let i=0;i<position.length;i+=3) position[i+(alongZ ? 2 : 0)]+=3*Math.floor(i/base.position.length);
    return {position,uv:join(base.uv),normal:join(base.normal),material:{name:"Fittings"},
      indices:Uint32Array.from({length:position.length/3},(_,i)=>i)};
  }
  const bank=shapeWriter(), p=fittings(false), q=fittings(true);
  bank.write(p,0,[0,0,0,0]);
  const b=bank.write(q,0,[0,0,0,0]), {blocks,shapes}=bank.finish();
  expect(shapes.facets[0].template).toBe(shapes.facets[1].template);
  const read=shapeReader(shapes,await Promise.all(blocks.map(b=>b.arrayBuffer())));
  expect(read(b,q.material)).toEqual(q);
});

test("many unrelated footprints using one material cannot crowd out a family of identical props",()=>{
  const bank=shapeWriter();
  for (let i=0;i<12;i++) {
    const p=prop(0);
    p.position[21]+=3+i;
    bank.write(p,0,[0,0,0,0],"Building");
  }
  bank.write(prop(0),0,[0,0,0,0],"Bench");
  bank.write(prop(50,true),0,[50,0,0,0],"Bench");
  const {shapes}=bank.finish();
  expect(shapes.facets.at(-1)!.template).toBe(shapes.facets.at(-2)!.template);
});
