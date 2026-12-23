import {board} from "../designSigns";
import {colours,panorama,PLANET_DETAIL} from "../terrainPalette";
import {shader,textureKey} from "./kn5";
import {maskPng} from "./mask";
import type {Kit, Part, Scene, Textures} from "./scene";
import {bakePiece,groundGrid} from "../ground/pieces";
import {sheetOf} from "../ground/strokes";

export function canvas(width:number,height:number) {
  const g=new OffscreenCanvas(width,height).getContext("2d");
  if (!g) throw new Error("Could not create an image for this track.");
  return g;
}

export async function png(g:OffscreenCanvasRenderingContext2D) {
  return new Uint8Array(await (await g.canvas.convertToBlob({type:"image/png"})).arrayBuffer());
}

/** Repeatable grain for the two baked surfaces. Pure. */
function grain(x:number,y:number) {
  const h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495);
  return ((Math.imul(h^(h>>>16),0x7feb352d)>>>16)/65535)-.5;
}

/** One twelve-metre repeat with edge paint, a centre dash and darker wheel paths. */
function asphalt() {
  const g=canvas(512,512), pixels=g.createImageData(512,512);
  for (let x=0;x<512;x++) {
    const tyre=Math.exp(-(((x%128-64)/30)**2));
    for (let y=0;y<512;y++) {
      const paint=(x>=9 && x<17) || (x>=495 && x<503) || (Math.abs(x-256)<4 && y<220);
      const v=(paint ? 222 : 78-8*tyre)+23*grain(x,y)+7*grain(x>>2,y>>2);
      const i=4*(y*512+x);
      pixels.data[i]=v; pixels.data[i+1]=v+3; pixels.data[i+2]=v+6; pixels.data[i+3]=255;
    }
  }
  g.putImageData(pixels,0,0);
  return png(g);
}

const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));

/** Bake the preview palette, slope, shoulders and contact shadows onto the top triangles.
 * The shorter axis follows the aspect ratio so a long route spends pixels along the road. */
async function landscape(scene:Scene,result:Textures) {
  const {bounds,shadows,distances,plan,painted}=scene;
  const {position,uv,indices:t,normal,weights,material,tint}=painted?.whole ?? scene.meshes[1].parts[0];
  const palette=colours[plan.fastDesign?.world ?? "plain"].map(rgb=>[rgb>>16,(rgb>>8)&255,rgb&255]);
  const {w,h}=groundGrid(bounds);
  const g=canvas(w,h), image=g.createImageData(w,h), pixels=image.data;
  const mask=weights ? new Uint8Array(w*h*4) : null;
  let low=Infinity,high=-Infinity;
  for (let i=1;i<position.length;i+=3) { low=Math.min(low,position[i]); high=Math.max(high,position[i]); }
  const span=Math.max(1,high-low);
  // The unpainted area across a cliff is rock. Filtering the edge must not leak bright grass.
  const fill=material.layers ? [202,202,202] : palette[0];
  for (let k=0;k<pixels.length;k+=4) {
    pixels.set(fill,k);
    pixels[k+3]=255;
    if (mask) mask[k+1]=255;
  }
  for (let i=0;i<t.length;i+=3) {
    const a=t[i], b=t[i+1], c=t[i+2];
    const ax=uv[2*a]*w-.5,ay=uv[2*a+1]*h-.5;
    const bx=uv[2*b]*w-.5,by=uv[2*b+1]*h-.5;
    const cx=uv[2*c]*w-.5,cy=uv[2*c+1]*h-.5;
    const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    if (!det) continue;
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
    const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
    for (let y=top;y<=bottom;y++) for (let x=left;x<=right;x++) {
      const v=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det, r=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det, u=1-v-r;
      if (u<0 || v<0 || r<0) continue;
      const level=(u*position[3*a+1]+v*position[3*b+1]+r*position[3*c+1]-low)/span;
      const slope=u*normal[3*a+1]+v*normal[3*b+1]+r*normal[3*c+1];
      const edge=u*distances[a]+v*distances[b]+r*distances[c];
      const noise=grain(x,y), shade=shadows.pixels[Math.floor(y*shadows.height/h)*shadows.width+Math.floor(x*shadows.width/w)];
      const offset=(y*w+x)*4;
      if (material.layers) {
        if (tint) {
          const light=(1-shade/255)*(1+.07*noise);
          for (let j=0;j<3;j++) {
            pixels[offset+j]=light*(u*tint[4*a+j]+v*tint[4*b+j]+r*tint[4*c+j]);
          }
          continue;
        }
        if (mask && weights) {
          for (let j=0;j<4;j++) {
            mask[offset+j]=Math.round(255*clamp(u*weights[4*a+j]+v*weights[4*b+j]+r*weights[4*c+j]));
          }
        }
        // As in songalpine._tones the macro image modulates the actual detail scans.
        const broad=grain(x>>5,y>>5);
        const light=(1-shade/255)*(196+19*level+14*noise+10*broad);
        pixels[offset]=light*(1+.04*broad);
        pixels[offset+1]=light;
        pixels[offset+2]=light*(1-.05*broad);
        continue;
      }
      const light=(1-shade/255)*(.98+.19*noise+.11*grain(x>>2,y>>2));
      const rock=clamp((.9-slope+.09*noise)/.31),gravel=clamp(1.35-edge+.2*noise);
      for (let j=0;j<3;j++) {
        const grass=mix(palette[0][j],palette[1][j],.2+.56*level+.16*noise);
        pixels[(y*w+x)*4+j]=light*mix(mix(grass,palette[2][j],rock),palette[3][j],gravel);
      }
    }
  }
  g.putImageData(image,0,0);
  result.set("ground",await png(g));
  if (mask) result.set("ground_mask",maskPng(w,h,mask));
  else if (material.layers) result.set("ground_mask",maskPng(1,1,Uint8Array.of(255,0,0,0)));
  if (!painted) return;
  result.set("paint_white",maskPng(1,1,Uint8Array.of(255,255,255,255)));
  painted.pieces.forEach((piece,i)=>{
    const baked=bakePiece(piece,painted.strokes,painted.palette,painted.grid,pixels,mask);
    result.set("paint_ground_"+i,maskPng(baked.w,baked.h,baked.light));
    result.set("paint_mask_"+i,maskPng(baked.w,baked.h,baked.mask));
  });
}

/** A scan's green channel points down in DirectX (AC) and up in glTF. Retain the original leaf alpha. */
async function sheet(encoded:Blob,invertGreen:boolean,detail=false) {
  const image=await createImageBitmap(encoded);
  const g=canvas(image.width,image.height);
  g.drawImage(image,0,0);
  image.close();
  if (invertGreen || detail) {
    const data=g.getImageData(0,0,g.canvas.width,g.canvas.height);
    if (invertGreen) for (let i=1;i<data.data.length;i+=4) data.data[i]=255-data.data[i];
    // Keep every texel. The macro field in AC and the vertex colours in glTF
    // multiply this detail scan exactly as in the Studio shader.
    if (detail) for (let i=0;i<data.data.length;i+=4) for (let j=i;j<i+3;j++) {
      data.data[j]=mix(255,data.data[j],PLANET_DETAIL);
    }
    g.putImageData(data,0,0);
  }
  return png(g);
}

/** Convert the packed WebP sheets to portable PNG, retaining leaf alpha. AC also needs solid swatches. */
export async function textures(scene:Scene,kit:Kit,ac:boolean) {
  const result:Textures=new Map();
  if (scene.meshes[0].parts[0].material.texture==="road") result.set("road",await asphalt());
  if (scene.meshes[1].parts[0].material.texture==="ground") await landscape(scene,result);
  if (scene.painted) for (const [id,{colour,normal}] of Object.entries(kit.paints ?? {})) {
    result.set(sheetOf(id),await sheet(colour,false));
    if (normal) result.set(sheetOf(id)+"_nm",await sheet(normal,true));
  }
  if (ac) {
    const sky=panorama(scene.plan.fastDesign?.world);
    if (sky && sky!=="alpine_sky") result.set(sky,await sheet(kit.sheets[sky],false));
    const g=canvas(64,64);
    g.fillStyle="#ecece7";
    g.fillRect(0,0,64,64);
    result.set("grid",await png(g));
    g.fillStyle="#242629";
    g.fillRect(0,0,32,32);
    g.fillRect(32,32,32,32);
    result.set("timing",await png(g));
  }
  return finishes(scene.meshes.flatMap(m=>m.parts),kit,ac,result,key=>board(key,scene.plan.fastDesign!.world,scene.plan.name));
}

/** The pictures of these parts' materials that are not in result yet. title: draws a sign that carries the name of the track. */
export async function finishes(parts:readonly Pick<Part,"material"|"tint">[],kit:Pick<Kit,"sheets">,ac:boolean,result:Textures=new Map(),title?:(key:string)=>OffscreenCanvasRenderingContext2D) {
  for (const {material,tint} of parts) {
    if (material.layers || material.normalMap) {
      for (const key of Object.values(shader(material).maps)) {
        if (result.has(key)) continue;
        result.set(key,key==="flat_normal" ? maskPng(1,1,Uint8Array.of(128,128,255,255))
          : await sheet(kit.sheets[key===material.texture ? material.source ?? key : key],
            !ac && key===material.normalMap,!!tint && key===material.layers?.tiles[0].texture));
      }
      continue;
    }
    const key=textureKey(material);
    if (result.has(key)) continue;
    if (title && key.startsWith("title_")) {
      result.set(key,await png(title(key)));
    } else if (key==="lens") {
      result.set(key,maskPng(1,1,Uint8Array.of(70,8,8,255)));
    } else if (material.texture) {
      result.set(key,await sheet(kit.sheets[material.source ?? key],false,!!tint));
    } else if (ac) {
      const g=canvas(4,4);
      const rgb=material.colour!.slice(0,3).map(v=>Math.round(255*Math.pow(v,1/2.2)));
      g.fillStyle="rgb("+rgb.join(",")+")";
      g.fillRect(0,0,4,4);
      result.set(key,await png(g));
    }
  }
  return result;
}
