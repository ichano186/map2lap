import {expect,test} from "bun:test";
import {encodePaving,pavingAtlas,type PavingAtlas} from "./pavingMask";
import {pavingUpload} from "./pavingUpload";

/** Match texelFetch and the layer lookup in the terrain shader, including empty cells. */
function check(source:PavingAtlas) {
  const {pixels,width,depth,size,header,across,down,left,top}=pavingUpload(source);
  expect([across,down,left,top,size]).toEqual([source.across,source.down,source.left,source.top,source.size]);
  expect(pixels.length).toBe(width*width*depth);
  expect(depth).toBeLessThanOrEqual(256);
  const columns=width/size;
  for (let k=0;k<source.index.length;k++) {
    const n=pixels[2*k]+256*pixels[2*k+1]-1;
    expect(n+1).toBe(source.index[k]);
    if (n<0) continue;
    const layer=header+Math.floor(n/(columns*columns));
    const row=(Math.floor(n/columns)%columns)*size;
    for (const j of [0,1,Math.floor(size/2),size-2,size-1]) {
      const start=(layer*width+row+j)*width+n%columns*size;
      const from=(n*size+j)*size;
      expect(pixels.subarray(start,start+size)).toEqual(source.tiles.slice(from,from+size));
    }
  }
}

test("one preview sampler holds the street lookup and every distance tile with its border",()=>{
  const pixels=new Uint8Array(256*256);
  for (let i=0;i<256;i++) pixels.fill(255,i*256,i*257);
  check(pavingAtlas([encodePaving(-256,-512,256,pixels)!,encodePaving(256,-512,256,pixels)!])!);
});

test("a sparse street map and more than 255 occupied cells fit the WebGL2 layer budget",()=>{
  const size=19,tiles=Uint8Array.from({length:520*size**2},(_,i)=>(i+i%421)%251);
  const index=new Uint16Array(311*23);
  for (let i=0;i<520;i++) index[i*13]=i+1;
  check({index,tiles,size,left:-512,top:256,across:311,down:23});
});
