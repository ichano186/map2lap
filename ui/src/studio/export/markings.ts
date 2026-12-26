import {STRIPS} from "../pavement";
import {frame, type markers} from "./markers";
import type {Mesh, Part, Scene} from "./scene";

/** Sample painted strips on the deck itself. Three centimetres keep the paint clear
 * of the asphalt at a distance, matching scenery/gates.py. */
function paint(deck:Scene["deck"],texture:string,closed:boolean) {
  const position:number[]=[],normal:number[]=[],uv:number[]=[],indices:number[]=[];
  const lap=closed ? deck.stations.at(-1)! : 0;
  function strip(s:number,length:number,left:number,right:number,u=1,v=0,span=1) {
    const steps=Math.ceil(length/.10),columns=Math.ceil((right-left)*STRIPS);
    for (let i=0;i<=steps;i++) {
      const at=s+length*i/steps;
      const row=frame(deck,lap && (at<0 || at>lap) ? (at%lap+lap)%lap : at);
      for (let j=0;j<=columns;j++) {
        const a=position.length/3, b=a+columns+1;
        const [x,y,z]=row.surface(left+(right-left)*j/columns);
        position.push(x,y+.03,z);
        normal.push(...row.up);
        uv.push(u*j/columns,v+span*i/steps);
        if (j<columns && i<steps) indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const part=():Part=>({position:Float32Array.from(position),normal:Float32Array.from(normal),
    uv:Float32Array.from(uv),indices:Uint32Array.from(indices),material:{name:texture,texture}});
  return {strip,part};
}

/** Two 60 cm squares per repeat. The two halves of a lap line meet at station zero. Pure. */
export function markings({deck,closed,gridPaint}:Scene,{start,finish,grid}:ReturnType<typeof markers>):Mesh {
  const line=paint(deck,"timing",closed), boxes=paint(deck,"grid",closed);
  const prints=gridPaint ? deck.facets?.prints : undefined;
  for (const s of closed ? [start] : [start,finish]) {
    if (prints?.some(p=>p.owner===(s===start ? "start" : "finish"))) continue;
    const repeat=Math.round(frame(deck,s).width/1.2);
    line.strip(s-.6,.6,-.5,.5,repeat,0,.5);
    line.strip(closed && s===deck.stations.at(-1) ? 0 : s,.6,-.5,.5,repeat,.5,.5);
  }
  if (!prints?.some(p=>typeof p.owner==="number")) for (const {s,offset,width} of grid) {
    // The 2.6 m bracket clears the mirrors. Its crossbar is just beyond a 2.5 m nose.
    const left=offset-1.3/width,right=offset+1.3/width;
    boxes.strip(s+2.65,.10,left,right);
    boxes.strip(s+1.95,.70,left,left+.10/width);
    boxes.strip(s+1.95,.70,right-.10/width,right);
  }
  return {name:"nocol_studio_lines",parts:[line.part(),boxes.part()].filter(part=>part.indices.length)};
}
