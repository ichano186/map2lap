import {frame, type markers} from "./markers";
import type {Scene} from "./scene";
import {canvas, png} from "./textures";

/** AC map coordinates are x and z, with both offsets expressed in world metres. */
export async function acMap({closed,deck}:Scene,{start,finish,rows}:ReturnType<typeof markers>) {
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for (const {left,right} of rows) for (const {x,y} of [left,right]) {
    x0=Math.min(x,x0); x1=Math.max(x,x1);
    z0=Math.min(y,z0); z1=Math.max(y,z1);
  }
  const margin=24, scale=Math.max(.25,(x1-x0)/1500,(z1-z0)/1500);
  const w=Math.ceil((x1-x0)/scale)+2*margin,h=Math.ceil((z1-z0)/scale)+2*margin;
  const x=(value:number)=>(value-x0)/scale+margin, z=(value:number)=>(value-z0)/scale+margin;
  const g=canvas(w,h);
  g.fillStyle="#ffffff";
  for (let i=1;i<rows.length;i++) {
    g.beginPath();
    for (const p of [rows[i-1].left,rows[i].left,rows[i].right,rows[i-1].right]) g.lineTo(x(p.x),z(p.y));
    g.fill();
  }
  g.beginPath();
  for (const p of rows) g.lineTo(x(p.x),z(p.y));
  g.lineJoin="round";
  g.lineWidth=4;
  g.strokeStyle="#ffffff";
  g.stroke();
  function dot(station:number,colour:string) {
    const [east,,south]=frame(deck,station).surface(0);
    g.fillStyle=colour;
    g.beginPath();
    g.arc(x(east),z(south),9,0,Math.PI*2);
    g.fill();
  }
  if (!closed) dot(finish,"#e9524d");
  dot(start,"#2ab692");
  const shrink=365/Math.max(w,h);
  const outline=canvas(Math.round(w*shrink),Math.round(h*shrink)),preview=canvas(355,200);
  outline.drawImage(g.canvas,0,0,outline.canvas.width,outline.canvas.height);
  const fit=Math.min(325/w,170/h);
  const sky=preview.createLinearGradient(0,0,355,200);
  sky.addColorStop(0,"#203f44");
  sky.addColorStop(1,"#151f2c");
  preview.fillStyle=sky;
  preview.fillRect(0,0,355,200);
  preview.drawImage(g.canvas,(355-w*fit)/2,(200-h*fit)/2,w*fit,h*fit);
  const ini=["[PARAMETERS]","WIDTH="+w,"HEIGHT="+h,"MARGIN="+margin,"SCALE_FACTOR="+scale,
    "X_OFFSET="+(margin*scale-x0),"Z_OFFSET="+(margin*scale-z0),"DRAWING_SIZE=10","MAX_SIZE=1000",""].join("\n");
  const line=[" ",...rows.map(p=>p.x.toFixed(3)+" "+p.y.toFixed(3)),""].join("\n");
  return {ini,line,map:await png(g),outline:await png(outline),preview:await png(preview)};
}
