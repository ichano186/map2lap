import {worlds} from "../designCatalog";
import type {Shell} from "./designShells";
import {isEarth} from "./landscape";
import type {Paint,Part,Surface} from "./model";
import rules from "./songRules.json";
import type {GroundPoint} from "./terrainField";
import {normals,type TerrainSkin} from "./terrainSkin";
import {atRow,type VergePlan,type VergeRow} from "./vergePlan";

type Vertex=(row:VergeRow,i:number)=>GroundPoint;
type MapUV=(row:VergeRow,p:GroundPoint,j:number,i:number)=>[number,number];
type Active=(a:VergeRow,b:VergeRow,i:number)=>boolean;
type Draw=(name:string,finish:Paint,inside:Vertex,outside:Vertex,tex:MapUV,
  surface?:Surface|"wall",active?:Active)=>void;

/** The outside seam of one band is also the inside seam of the next. At a
 * pinch one triangle can disappear. Do not send zero-area contacts to AC. Pure. */
function band(rows:VergeRow[],side:number,material:Paint,a:Vertex,b:Vertex,uvAt:MapUV,active?:Active):Part {
  const position=new Float32Array(rows.length*6),uv=new Float32Array(rows.length*4);
  const faces:number[]=[];
  function face(i:number,j:number,k:number) {
    const x=position[3*j]-position[3*i],z=position[3*j+2]-position[3*i+2],h=position[3*j+1]-position[3*i+1];
    const u=position[3*k]-position[3*i],v=position[3*k+2]-position[3*i+2],w=position[3*k+1]-position[3*i+1];
    if (Math.max(Math.abs(z*u-x*v),Math.abs(h*u-x*w),Math.abs(z*w-h*v))<1e-8) return;
    if (side) faces.push(i,j,k); else faces.push(i,k,j);
  }
  for (let i=0;i<rows.length;i++) {
    const r=rows[i];
    for (let j=0;j<2;j++) {
      const p=(j ? b : a)(r,i),k=6*i+3*j;
      position[k]=p.x; position[k+1]=p.h; position[k+2]=p.z;
      const [u,v]=uvAt(r,p,j,i);
      uv[4*i+2*j]=u; uv[4*i+2*j+1]=v;
    }
    if (i===0 || active && !active(rows[i-1],r,i)) continue;
    const k=2*(i-1);
    face(k,k+1,k+2);
    face(k+2,k+1,k+3);
  }
  const indices=Uint32Array.from(faces);
  return {position,uv,indices,normal:normals(position,indices),material};
}

/** Three facets form the four-centimetre kerb crown. Rise only between two
 * active intervals. Both transverse seams are in the banked shoulder plane. */
function shoulders(draw:Draw,rows:VergeRow[],family:VergePlan["family"]) {
  const shoulder={name:family+"_shoulder",texture:family+"_shoulder",
    emissive:family==="cassette" ? [.42,.42,.55] : undefined};
  const edge:Vertex=r=>atRow(r,r.shoulder);
  if (!rows.some(r=>r.kerb)) {
    draw("shoulder",shoulder,r=>r.p,edge,(r,_,j)=>[j,r.s/3.6],"road");
    return;
  }
  const race={name:"Racing kerb",texture:"mars_kerb"};
  const crown:Vertex[]=[0,.3,.7,1].map(t=>(r,i)=>{
    const up=t>0 && t<1 && r.kerb && rows[i-1]?.kerb && rows[i+1]?.kerb;
    const width=Math.min(r.shoulder,rules.kerbWidth*r.cosine);
    return atRow(r,t*width,up ? .04*width/rules.kerbWidth : 0);
  });
  const across=[0,.3,.7,1],w=rules.kerbWidth/rules.shoulder;
  for (let j=0;j<3;j++) {
    draw("kerb",race,crown[j],crown[j+1],(r,_,k)=>[r.s/rules.kerbPair,.51+.1*across[j+k]],
      "kerb",(a,b)=>a.kerb && b.kerb);
    draw("shoulder",shoulder,crown[j],crown[j+1],(r,_,k)=>[across[j+k]*w,r.s/3.6],
      "road",(a,b)=>!a.kerb || !b.kerb);
  }
  draw("shoulder",shoulder,crown[3],edge,(r,_,j)=>[j || w,r.s/3.6],"road");
}

function sidewalk(draw:Draw,world:VergePlan["world"]) {
  const rio=world==="favelas",level=rio ? rules.kerb : .26;
  const tile=rio ? "favelas_walk" : world+"_masonry";
  const finish={name:tile,texture:tile,normalMap:rio ? undefined : tile+"_nm"};
  const high=(r:VergeRow)=>(rio ? level+.025+r.rise : .64)*r.lift;
  const inner:Vertex=r=>atRow(r,r.rim,high(r)),outer:Vertex=r=>atRow(r,r.cap,high(r));
  const lip:Vertex=r=>atRow(r,r.cap,level*r.lift);
  const repeat=rio ? 4 : 3;
  const uv:MapUV=(r,p)=>[r.s/repeat,(p.h-r.p.h)/repeat];
  draw(rio ? "curb" : "parapet",finish,r=>atRow(r,r.rim,-.16*r.lift),inner,uv,"wall");
  draw("coping",finish,inner,outer,(r,_,j)=>[r.s/repeat,j*(r.cap-r.rim)/repeat]);
  draw("lip",finish,outer,lip,uv);
  draw("pavement",finish,lip,r=>atRow(r,r.outer,level*r.lift),
    (r,_,j)=>[r.s/repeat,j*(r.outer-r.cap)/repeat]);
}

/** Fit the four faces of the Song gutter to the actual bank. At a pinch the
 * channel shrinks in both directions, meeting the same level shelf at the rim. */
function gutter(draw:Draw,rim:Vertex) {
  const {channel,gutter}=rules.touge;
  const finish={name:"touge_drain",texture:"favelas_drain",wet:true};
  const lip:Vertex[]=channel.map(([across,depth])=>r=>{
    const fit=(r.rim-r.shoulder)/(r.cosine*gutter);
    // Rotate the cut into the local shoulder plane, with depth along its normal.
    const run=fit*r.cosine*(across-depth*r.slope);
    return atRow(r,r.shoulder+run,fit*depth/r.cosine);
  });
  lip.push(rim);
  for (let k=0;k<channel.length;k++)
    draw("drain",finish,lip[k],lip[k+1],(r,_,j)=>[(channel[k+j]?.[0] ?? gutter)/gutter,r.s/rules.inlet],"road");
  draw("service",finish,rim,r=>atRow(r,r.outer),(r,_,j)=>[j,r.s/rules.inlet],"road");
}

/** A 24 cm precast wall on the inside of a level service ledge. The vertical
 * contact face and visible back stop at the same apron stations. */
function concrete(draw:Draw,barriers:boolean) {
  const finish={name:"City concrete",texture:"city_concrete"};
  const inner:Vertex=r=>atRow(r,r.rim,rules.barrier*r.lift);
  const outer:Vertex=r=>atRow(r,r.cap,rules.barrier*r.lift);
  draw("concrete",finish,r=>atRow(r,r.rim,-.4*r.lift),inner,(r,_,j)=>[r.s/4,1-j],"wall");
  draw("concrete_cap",finish,inner,outer,(r,_,j)=>[r.s/4,.06+j*.1]);
  draw("concrete_back",finish,outer,r=>atRow(r,r.cap,-.4*r.lift),(r,_,j)=>[r.s/4,j]);
  // Only an open shoulder needs a tyre surface under the lamps. Behind
  // a wall the Song service ledge is visual, outside the driving corridor.
  draw("service",finish,r=>atRow(r,r.rim),r=>atRow(r,r.outer),(r,_,j)=>[r.s/4,.22+j*.23],barriers ? undefined : "road");
}

/** Reuse the terrain's original sand, ice or meadow scan. The working apron
 * and every runoff have their own physical material, with no grass beneath. Pure. */
export function vergeMeshes(plan:VergePlan,land:Float32Array,skin?:TerrainSkin) {
  const {world,family}=plan,meshes:Shell[]=[];
  for (const side of [0,1]) {
    const rows=plan.rows.filter(r=>r.side===side);
    const draw:Draw=(label,material,a,b,uv,surface,active)=>{
      const part=band(rows,side,material,a,b,uv,active);
      if (!part.indices.length) return;
      const name=label+(side ? "_right" : "_left");
      const prior=meshes.find(m=>m.name===name);
      if (prior) prior.parts.push(part);
      else meshes.push({name,parts:[part],collision:surface==="wall",surface:surface==="wall" ? undefined : surface,
        layer:label.startsWith("concrete") ? "barriers" : undefined});
    };
    shoulders(draw,rows,family);
    const shoulder:Vertex=r=>atRow(r,r.shoulder),rim:Vertex=r=>atRow(r,r.rim);
    if (world==="space") {
      // The visible rim and its outer face share the Song magenta/cyan pair.
      // The shoulder already carries the tyres, so neither glow is collidable.
      const finish={name:side ? "Cyan rim" : "Magenta rim",colour:[1,1,1,1],
        emissive:side ? [.1,3.2,5] : [5,.1,2.3]};
      const lip:Vertex=r=>atRow(r,r.shoulder,rules.rimLift);
      const inside:Vertex=r=>atRow(r,Math.max(0,r.shoulder-rules.rimWidth*r.cosine),rules.rimLift);
      draw("rim",finish,inside,lip,(r,_,j)=>[j,r.s/3.6]);
      draw("neon_lip",finish,lip,shoulder,(r,_,j)=>[j,r.s/3.6]);
    } else if (world==="favelas") {
      draw("drain",{name:"favelas_drain",texture:"favelas_drain",wet:true},shoulder,rim,
        (r,_,j)=>[j,r.s/rules.inlet],"road");
    } else if (world==="touge") gutter(draw,rim);
    else if (world==="city") concrete(draw,plan.barriers);
    else {
      const tile=skin?.layers[0],repeat=tile?.metres ?? 16;
      const finish={name:world+"_runoff",texture:tile?.texture,normalMap:tile?.normal};
      const meadow=isEarth(world) && worlds[world].road.gravel!=="sand";
      draw("runoff",finish,shoulder,rim,(_,p)=>[p.x/repeat,p.z/repeat],meadow ? "grass" : "gravel");
    }
    if (world==="favelas" || world==="morocco") sidewalk(draw,world);
    if (isEarth(world)) {
      const level=world==="morocco" ? .26 : world==="favelas" ? rules.kerb : 0;
      const wall=world+"_masonry";
      const top:Vertex=r=>atRow(r,r.outer,level*r.lift);
      const foot:Vertex=(r,i)=>({...top(r,i),h:land[3*(2*i+side)+1]});
      draw("retaining",{name:wall,texture:wall,normalMap:wall+"_nm"},top,foot,
        (r,p)=>[r.s/rules.masonry,-p.h/rules.masonry]);
    }
  }
  return meshes;
}
