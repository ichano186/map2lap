import {clamp} from "./curves";
import {DEFAULT_ALPINE,LANDSCAPES,sample,type GeneratedTerrain} from "./landscape";
import type {Bounds,GroundPoint} from "./terrainField";

/** Bilinear heights preserve the range of the surrounding road levels. Pure. */
export function at(values:Float64Array,w:number,h:number,x:number,z:number) {
  const u=clamp(x,0,w-1),v=clamp(z,0,h-1);
  const i=Math.min(Math.floor(u),w-2),j=Math.min(Math.floor(v),h-2),a=u-i,b=v-j;
  const k=j*w+i;
  return (1-b)*((1-a)*values[k]+a*values[k+1])+b*((1-a)*values[k+w]+a*values[k+w+1]);
}

/** Interpolate the banked road levels across valleys as in songmars._mountainside.
 * The coarse passes carry the grade over long distances. Each pass pins every fixed cell. Pure. */
export function mountainside(levels:Float64Array,w:number,h:number):Float64Array {
  if (Math.min(w,h)<3) {
    let sum=0,count=0;
    for (const y of levels) if (Number.isFinite(y)) { sum+=y; count++; }
    return levels.map(y=>Number.isFinite(y) ? y : sum/(count || 1));
  }
  const cols=Math.ceil(w/2),rows=Math.ceil(h/2);
  const coarse=new Float64Array(cols*rows),count=new Uint8Array(coarse.length);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    if (!Number.isFinite(levels[k])) continue;
    const cell=(j>>1)*cols+(i>>1);
    coarse[cell]+=levels[k];
    count[cell]++;
  }
  for (let k=0;k<coarse.length;k++) coarse[k]=count[k] ? coarse[k]/count[k] : Infinity;
  const broad=mountainside(coarse,cols,rows);
  let land=new Float64Array(levels.length),next=new Float64Array(levels.length);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    land[k]=Number.isFinite(levels[k]) ? levels[k] : at(broad,cols,rows,(i+.5)*cols/w-.5,(j+.5)*rows/h-.5);
  }
  // Sixteen neighbour averages per octave smooth the joins without moving a hairpin's two legs.
  for (let pass=0;pass<16;pass++) {
    for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
      next[k]=Number.isFinite(levels[k]) ? levels[k] :
        (land[i ? k-1 : k]+land[i<w-1 ? k+1 : k]+land[j ? k-w : k]+land[j<h-1 ? k+w : k])*.25;
    }
    [next,land]=[land,next];
  }
  return land;
}

type Nearest=(x:number,z:number)=>{d:number;h:number;row?:number};

/** Rasterise the Studio road and pit apron once, retaining the actual banked seams in the final mesh. Pure. */
export function terrainGrid({x0,z0,x1,z1}:Bounds,nearest:Nearest,points:GroundPoint[],coast=false) {
  // Song Routes use a 10 m field, coarsened beyond 300k cells. Limit extremely long, thin imports too.
  const pitch=Math.max(10,Math.sqrt((x1-x0)*(z1-z0)/300000),Math.max(x1-x0,z1-z0)/2048);
  const w=Math.max(3,Math.ceil((x1-x0)/pitch)+1),h=Math.max(3,Math.ceil((z1-z0)/pitch)+1);
  const dx=(x1-x0)/(w-1),dz=(z1-z0)/(h-1);
  const clear=new Float32Array(w*h),fixed=new Float64Array(w*h).fill(Infinity);
  const rows=coast ? new Uint32Array(w*h) : undefined;
  // Relative heights keep the same rock strata when lifting an entire layout.
  const datum=points[0].h;
  const margin=.5*Math.hypot(dx,dz);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const edge=nearest(x0+i*dx,z0+j*dz);
    if (rows) rows[k]=edge.row!;
    clear[k]=Math.max(0,edge.d);
    if (edge.d<=margin) fixed[k]=edge.h-datum;
  }
  return {x0,z0,w,h,dx,dz,datum,clear,rows,base:mountainside(fixed,w,h)};
}

export type Grid=ReturnType<typeof terrainGrid>;

/** Song Alpine's quintic transition keeps the first two derivatives continuous. Pure. */
export function ease(t:number) {
  if (t<=0) return 0;
  if (t>=1) return 1;
  return t*t*t*(t*(6*t-15)+10);
}

/** Independent, world-anchored lattices keep a ridge in place when a distant anchor moves. Pure. */
export function field(x:number,z:number,size:number,seed:number) {
  const u=x/size,v=z/size,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j);
  const top=(1-a)*sample(i,j,seed)+a*sample(i+1,j,seed);
  const bottom=(1-a)*sample(i,j+1,seed)+a*sample(i+1,j+1,seed);
  return .5+.5*((1-b)*top+b*bottom);
}

/** Fold the four octaves around each crest, with smaller crests strongest on a ridge. Pure. */
export function ridged(x:number,z:number,scale:number,seed:number,octaves=4) {
  let total=0,norm=0,amplitude=1,weight=1;
  for (let k=0;k<octaves;k++) {
    const crest=(1-Math.abs(2*field(x,z,scale,seed+k)-1))**2;
    total+=crest*weight*amplitude;
    norm+=amplitude;
    amplitude*=.5;
    weight=Math.min(1,crest*1.6);
    scale*=.5;
  }
  return total/norm;
}

/** Propagate low points up to the grade limit before adding the fine rock steps.
 * Only the relief is capped. Two authored road levels can be much steeper. Pure. */
export function slopes(values:Float64Array,{w,h,dx,dz}:Grid,limit=1.4) {
  const across=limit*dx,along=limit*dz;
  for (let row=0;row<values.length;row+=w) {
    for (let k=row+1;k<row+w;k++) values[k]=Math.min(values[k],values[k-1]+across);
    for (let k=row+w-2;k>=row;k--) values[k]=Math.min(values[k],values[k+1]+across);
  }
  for (let k=w;k<w*h;k++) values[k]=Math.min(values[k],values[k-w]+along);
  for (let k=(h-1)*w-1;k>=0;k--) values[k]=Math.min(values[k],values[k+w]+along);
}

/** Song Alpine erosion in the local downhill frame. Blend sixteen neighbouring wave
 * origins and turn the next, finer gullies into the slope left by the last ones. Pure. */
export function furrows(x:number,z:number,gx:number,gz:number,pitch:number,seed:number) {
  // Grass holds the soil below ten degrees. Keep at least six samples per wavelength.
  const gate=ease((Math.hypot(gx,gz)-.17)/.42);
  if (!gate) return {cut:0,crest:0};
  let cut=0,crest=0,share=0,weight=1;
  for (let size=120;size>=Math.max(14,6*pitch);size/=2,seed+=2) {
    const length=Math.max(1e-6,Math.hypot(gx,gz)),sx=-gz/length,sz=gx/length;
    const u=x/size,v=z/size,i=Math.floor(u),j=Math.floor(v);
    let c=0,s=0;
    for (let b=j-1;b<=j+2;b++) for (let a=i-1;a<=i+2;a++) {
      const du=a+.5*sample(a,b,seed)-u,dv=b+.5*sample(a,b,seed+1)-v;
      const r2=du*du+dv*dv;
      if (r2>2.26) continue;
      const influence=Math.exp(-2*r2)-.0111;
      const phase=2*Math.PI*(du*sx+dv*sz);
      c+=influence*Math.cos(phase);
      s+=influence*Math.sin(phase);
    }
    const norm=Math.max(1e-6,Math.hypot(c,s));
    const depth=.085*size*gate,grade=2*Math.PI/size*depth*s/norm;
    cut+=depth*c/norm;
    gx+=grade*sx;
    gz+=grade*sz;
    crest+=weight*c/norm;
    share+=weight;
    weight*=.7;
  }
  return {cut,crest:crest/(share || 1)*gate};
}

/** Coarse meadow and limestone relief from songalpine.relief. Pure. */
function peaks(grid:Grid,{width,relief,scale,seed}:GeneratedTerrain) {
  const {w,h,x0,z0,dx,dz,clear,base}=grid;
  const values=new Float64Array(base.length);
  // Keep the 120 m meadow. A deliberately narrower land strip compresses only the distant foothills.
  const reach=520*Math.min(1,(width-120)/(DEFAULT_ALPINE.width-120));
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const x=x0+i*dx,z=z0+j*dz,d=clear[k];
    const meadow=9*(field(x,z,260,seed)-.5)+5*(field(x,z,95,seed+1)-.5)+2*(field(x,z,37,seed+2)-.5);
    const rise=ease((d-120)/reach);
    const saddles=.55+.45*field(x,z,2100,seed+7);
    const foot=40*ease((d-90)/400);
    const ridge=rise ? rise*(foot+saddles*(110+380*ridged(x,z,scale,seed+3))) : 0;
    values[k]=(meadow+ridge)*relief/DEFAULT_ALPINE.relief;
  }
  slopes(values,grid);
  for (let k=0;k<values.length;k++) values[k]+=base[k];
  return values;
}

/** Lift the soft ledge slowly and the hard bed steeply, like songalpine._terrace.
 * The riser spans at least two fine terrain samples to avoid a stairstep silhouette. Pure. */
function terrace(y:number,band:number,level:number,riser:number,ledge:number,least:number) {
  const f=(y+level)/band-Math.floor((y+level)/band);
  const width=Math.min(.7,Math.max(riser,least/band));
  return band*(1-ledge)*(ease((f+width-1)/width)-f);
}

/** Rock styles share a broad slope, then trade places across the pass in 650 m regions. Pure. */
function rockSteps(seed:number,pitch:number) {
  const heading=Math.PI*sample(0,0,seed),dip=Math.tan((22.5+4.5*sample(0,1,seed))*Math.PI/180);
  const tiltX=dip*Math.cos(heading),tiltZ=dip*Math.sin(heading);
  return (x:number,z:number,y:number,gradient:number)=>{
    const angle=Math.atan(gradient)*180/Math.PI;
    if (angle<=8) return 0;
    const n=(size:number,channel:number)=>field(x,z,size,seed+channel);
    const a=n(650,0),b=n(650,1),c=n(650,2),d=n(650,3),high=Math.max(a,b,c,d);
    const green=n(520,4),least=Math.max(10,2*pitch)*gradient;
    const patch=(v:number)=>Math.exp(40*(v-high));
    const bands=patch(a),walls=patch(b),slabs=patch(c),crags=patch(d);
    const gate=(low:number,span:number,grass:number)=>ease((angle-low)/span)*ease((green-grass)/.22);
    let delta=0;
    if (bands>.01) {
      const band=26+30*n(520,5);
      const level=band*(1.4*(n(320,6)-.5)+.5*(n(90,7)-.5)+.16*(n(50,8)-.5));
      delta+=bands*gate(18,14,.35)*ease((n(190,9)-.22)/.4)*terrace(y,band,level,.10+.12*n(240,10),.32,least);
    }
    if (walls>.01) {
      const band=90+80*n(700,11);
      const level=band*(n(420,12)-.5+.3*(n(85,13)-.5)+.06*(n(45,14)-.5));
      delta+=walls*gate(8,12,-.25)*terrace(y,band,level,.15+.10*n(300,15),.10,least);
    }
    if (slabs>.01) {
      const level=75*(1.1*(n(380,16)-.5)+.3*(n(110,17)-.5)+.08*(n(50,18)-.5));
      // Some whole slabs have slid off. An unbroken flight of ledges looks like a staircase.
      delta+=slabs*gate(15,12,.15)*ease((n(230,21)-.3)/.3)*terrace(y+x*tiltX+z*tiltZ,75,level,.12,0,least);
    }
    if (crags>.01) {
      const crest=(1-Math.abs(2*n(150,19)-1))**2+.4*(1-Math.abs(2*n(70,20)-1))**2;
      delta+=crags*gate(20,14,.2)*24*(crest-.55);
    }
    return delta/(bands+walls+slabs+crags);
  };
}

/** Sample Song's shared mountain refinement on Studio's irregular terrain. The road and the two-metre
 * shoulder remain exact, including the inside of a switchback and both pit tapers. Pure. */
export function mountainHeights(grid:Grid,settings:GeneratedTerrain,values:Float64Array=peaks(grid,settings)) {
  const {w,h,x0,z0,dx,dz,datum}=grid;
  const slope=new Float64Array(values.length),erosion=new Float64Array(values.length),ribs=new Float64Array(values.length);
  const pitch=Math.max(dx,dz),strength=Math.min(1,settings.relief/LANDSCAPES[settings.form].relief);
  for (let j=0,k=0;j<h;j++) for (let i=0;i<w;i++,k++) {
    const x=(values[i+1<w ? k+1 : k]-values[i ? k-1 : k])/(i && i+1<w ? 2*dx : dx);
    const z=(values[j+1<h ? k+w : k]-values[j ? k-w : k])/(j && j+1<h ? 2*dz : dz);
    slope[k]=Math.hypot(x,z);
    if (slope[k]<=.17 || !strength) continue;
    const {cut,crest}=furrows(x0+i*dx,z0+j*dz,x,z,pitch,settings.seed+41);
    erosion[k]=cut;
    ribs[k]=crest;
  }
  const step=rockSteps(settings.seed+8,pitch/2);
  const height=(x:number,z:number,d:number)=>{
    const u=(x-x0)/dx,v=(z-z0)/dz,y=at(values,w,h,u,v);
    // The finer limestone formations fade in 35–90 m outside the road. Suppress the
    // foot of the distant terraces in low meadows and when the relief control is at zero.
    // The lower Tijuca terraces carry houses. Erode the domes above the roofs more strongly.
    const near=ease((d-35)/55)*(settings.form==="favelas" ? .12+.65*ease((d-155)/115) : 1);
    if (!near || !settings.relief) return datum+y;
    const gradient=at(slope,w,h,u,v);
    const rough=2*(field(x,z,34,settings.seed+29)-.5)+.5*(field(x,z,13,settings.seed+30)-.5);
    const wash=at(erosion,w,h,u,v);
    const cut=wash+step(x,z,y+.7*near*wash,gradient)+rough*ease((gradient-.17)/.42);
    // At the foot a 170 m limestone bed can be thicker than the entire foothill.
    // Taper erosion into the valley floor, allowing only the 8 m of meadow undulations below it.
    const room=8+Math.max(0,y-at(grid.base,w,h,u,v));
    const delta=cut<0 ? room*Math.tanh(cut/room) : cut;
    // songredwood.landscape softens the Alpine cuts beneath its forest floor.
    return datum+y+near*delta*strength*(settings.form==="redwood" ? .12 : 1);
  };
  const crest=(x:number,z:number,d:number)=>at(ribs,w,h,(x-x0)/dx,(z-z0)/dz)*ease((d-35)/55)*strength;
  return {height,crest};
}
