import {expect,test} from "bun:test";
import type {Mesh,Paint,Part} from "../model";
import {convertKn5} from "../import/convert";
import {readKn5} from "../import/kn5Read";
import {kn5} from "./kn5";
import {placeModels,writeRegions} from "./assetto";

const wall:Paint={name:"Brick",texture:"brick",normalMap:"relief",night:{kind:"windows",mask:"glass"}};
function model(x:number,material=wall,turn=false):Mesh {
  const part:Part={position:Float32Array.of(0,0,0,2,0,0,0,3,0),indices:Uint32Array.of(0,1,2),
    uv:Float32Array.of(.1,.2,.3,.4,.5,.6),normal:Float32Array.of(0,0,1,0,0,1,0,0,1),material};
  return {name:"Small house",parts:[part],cells:[{start:0,count:1,x,h:90,z:-950,radius:5,extent:4}],
    matrices:Float32Array.of(turn ? 0 : 1,0,turn ? -1 : 0,0,0,1,0,0,turn ? 1 : 0,0,turn ? 0 : 1,0,x,90,-950,1)};
}
function cellsOf(files:Map<string,unknown>) {
  return [...files].flatMap(([name,value])=>/studio_\d+\.json$/.test(name) ? JSON.parse(value as string) as number[][] : []);
}
function regions(models:Mesh[]) {
  const files=new Map<string,unknown>();
  writeRegions(models,(path,data)=>files.set(path,data));
  return cellsOf(files);
}
async function placed(models:Mesh[]) {
  const files=new Map<string,unknown>();
  const masks=placeModels(models,new Map(["brick","relief"].map(k=>[k,Uint8Array.of(1,2,3,4)])),"script",(path,data)=>files.set(path,data));
  const file=new Blob([files.get("extension/map2lap_studio.kn5") as Uint8Array<ArrayBuffer>]);
  const kn=await readKn5(file);
  return {masks,cells:cellsOf(files),meshes:convertKn5(kn,file).meshes};
}

test("AC batches static neighbours without changing their positions, normal-map axes, UV or night mask",async()=>{
  const models=[model(3241),model(3259,wall,true)], original=structuredClone(models);
  const old=regions(models), {masks,cells,meshes}=await placed(models);
  expect(models).toEqual(original);
  expect(meshes).toHaveLength(1);
  expect(meshes[0].name).toBe("nocol_studio_0_0");
  expect(meshes[0].indices).toEqual(Uint16Array.of(0,1,2,3,4,5));
  expect(masks).toEqual(["glass"]);
  expect(cells).toHaveLength(1);
  const [id,x,h,z,range,rows,fx]=cells[0] as unknown as [number,number,number,number,number,number[][],unknown];
  expect(id).toBe(0);
  expect(rows).toHaveLength(1);
  expect(fx).toEqual({glow:[[0,1]]});
  for (const [,a,b,c,r] of old) expect(range).toBeGreaterThanOrEqual(Math.hypot(x-a,h-b,z-c)+r);
  const m=rows[0],v=meshes[0].vertices;
  for (let i=0;i<6;i++) {
    const k=11*i,j=i%3,part=models[Number(i>=3)].parts[0];
    const xy=[m[9]+v[k],m[10]+v[k+1],m[11]+v[k+2]];
    expect(xy).toEqual([i<3 ? 3241+part.position[3*j] : 3259, 90+part.position[3*j+1], i<3 ? -950 : -950-part.position[3*j]]);
    expect([...v.slice(k+3,k+6)]).toEqual(i<3 ? [0,0,1] : [1,0,0]);
    expect(v.slice(k+6,k+8)).toEqual(part.uv.slice(j*2,j*2+2));
    expect([...v.slice(k+8,k+11)]).toEqual(i<3 ? [1,0,0] : [0,0,-1]);
  }
});

test("distant models, light sockets, room bindings, animated and repeated assets keep separate frames",async()=>{
  const lamp={...wall,night:{kind:"lamp" as const}}, room={id:5,origin:[0,0,0]};
  const a=model(50),b=model(51),c=model(52),d=model(53),e=model(54);
  a.name="fan:spinner";
  b.windows=room;
  c.cells![0].minRange=2600;
  d.matrices=Float32Array.from([...d.matrices!,...d.matrices!]);
  d.cells![0].count=2;
  const list=[model(3),model(300),model(4,lamp),model(5,lamp),a,b,c,d,e];
  e.parts[0].material={...wall,transparent:true};
  const {cells,meshes}=await placed(list);
  expect(cells).toHaveLength(list.length);
  expect(meshes).toHaveLength(list.length);
});

test("the KN5 writer consumes one display model before requesting the next",()=>{
  const sheets=new Map(["brick","relief"].map(k=>[k,Uint8Array.of(1,2,3,4)]));
  const models=[model(4),model(5)];
  const expected=kn5(models,sheets);
  function* stream() {
    yield models[0];
    models[0].parts[0].position.fill(100);
    yield models[1];
  }
  expect(kn5(stream(),sheets)).toEqual(expected);
});
