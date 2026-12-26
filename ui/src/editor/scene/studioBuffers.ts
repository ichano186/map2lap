import * as THREE from "three";

// About one 4 MP float buffer per frame, leaving room for the scene and input.
// Even a single index array of a long mountain pass can be over 100 MB.
const FRAME=16*1024**2;
// Tiny models also require a VAO and driver calls for each attribute.
const MESHES=128;

function format(gl:WebGL2RenderingContext,array:THREE.TypedArray) {
  if (array instanceof Float32Array) return gl.FLOAT;
  if (array instanceof Uint32Array) return gl.UNSIGNED_INT;
  if (array instanceof Uint16Array) return gl.UNSIGNED_SHORT;
  if (array instanceof Uint8Array) return gl.UNSIGNED_BYTE;
}

type Range={start:number;count:number};

/** Adjacent sculpted triples share a write. Include edits to bytes already sent if
 * a brush changes the mesh between the first and last chunk. */
function merge(ranges:Range[]) {
  ranges.sort((a,b)=>a.start-b.start);
  const merged:Range[]=[];
  for (const {start,count} of ranges) {
    const last=merged.at(-1);
    if (last && last.start+last.count>=start) last.count=Math.max(last.count,start+count-last.start);
    else merged.push({start,count});
  }
  return merged;
}

/** A GPU view of the same mesh. Picking, groups, subdivision and lighting retain the
 * worker's original CPU arrays. No intermediate interleaving or second copy. */
function staged(gl:WebGL2RenderingContext,source:THREE.BufferGeometry) {
  const view=new THREE.BufferGeometry(),buffers:WebGLBuffer[]=[];
  const fields:((bytes:number)=>number)[]=[];
  function field(a:THREE.BufferAttribute,index=false) {
    const {array,itemSize,count,normalized}=a, size=array.BYTES_PER_ELEMENT;
    const target=index ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
    const buffer=gl.createBuffer()!;
    buffers.push(buffer);
    const gpu=new THREE.GLBufferAttribute(buffer,format(gl,array)!,itemSize,size as 1|2|4,count,normalized);
    let version=a.version,allocated=false,ranges=[{start:0,count:array.length}];
    a.clearUpdateRanges();
    fields.push(bytes=>{
      if (version!==a.version) {
        ranges=a.updateRanges.length ? merge([...ranges,...a.updateRanges]) : [{start:0,count:array.length}];
        a.clearUpdateRanges();
        version=a.version;
      }
      if (!ranges.length || bytes<size) return ranges.length ? -1 : bytes;
      // The element buffer belongs to the last VAO used by Three. Leave it intact.
      const prior=index ? gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING) : null;
      gl.bindBuffer(target,buffer);
      if (!allocated) { gl.bufferData(target,array.byteLength,a.usage); allocated=true; }
      let i=0;
      while (i<ranges.length && bytes>=size) {
        const part=ranges[i],n=Math.min(part.count,Math.floor(bytes/size));
        if (n) gl.bufferSubData(target,part.start*size,array,part.start,n);
        bytes-=n*size;
        part.start+=n;
        part.count-=n;
        if (!part.count) i++;
      }
      gl.bindBuffer(target,prior);
      ranges.splice(0,i);
      return ranges.length ? -1 : bytes;
    });
    // BatchedMesh reads element sizes and computes group bounds via getX/Y/Z.
    return Object.assign(new THREE.BufferAttribute(array,itemSize,normalized),gpu);
  }
  for (const [key,attr] of Object.entries(source.attributes)) view.setAttribute(key,field(attr as THREE.BufferAttribute));
  if (source.index) view.setIndex(field(source.index,true));
  return {
    prepare(bytes:number) {
      for (const send of fields) {
        bytes=send(bytes);
        if (bytes<0) break;
      }
      return bytes;
    },
    geometry() {
      view.groups=source.groups;
      view.drawRange=source.drawRange;
      view.boundingBox=source.boundingBox;
      if (!source.boundingSphere) {
        if (source.boundingBox) source.boundingSphere=source.boundingBox.getBoundingSphere(new THREE.Sphere());
        else source.computeBoundingSphere();
      }
      view.boundingSphere=source.boundingSphere;
      return view;
    },
    dispose() {
      view.dispose();
      // A replacement may arrive before Three has drawn a single group.
      for (const buffer of buffers) gl.deleteBuffer(buffer);
    },
  };
}

/** Limit new buffer bytes as well as object count. Ordinary meshes go straight
 * through Three. Large ones wait until all their attributes and indices agree. */
export function studioBuffers(gl:WebGL2RenderingContext,bytes=FRAME) {
  let left=bytes,small=MESHES,seen=new WeakSet<THREE.BufferGeometry|THREE.InstancedBufferAttribute>();
  const stages=new Map<THREE.BufferGeometry,ReturnType<typeof staged>>();
  function release({target}: {target:THREE.BufferGeometry}) {
    target.removeEventListener("dispose",release);
    stages.get(target)?.dispose();
    stages.delete(target);
  }
  function allow(size:number,poses?:THREE.InstancedBufferAttribute) {
    const fresh=poses && !seen.has(poses);
    if (fresh) size+=poses.array.byteLength;
    if (size>left && left!==bytes) return false;
    if (fresh) seen.add(poses);
    left=Math.max(0,left-size);
    return true;
  }
  function prepare(geometry:THREE.BufferGeometry,canDraw=true,poses?:THREE.InstancedBufferAttribute) {
    if (seen.has(geometry)) return canDraw && allow(0,poses) ? geometry : undefined;
    let stage=stages.get(geometry);
    if (!stage) {
      if (!small || left<1) return;
      const attrs=Object.values(geometry.attributes);
      let size=geometry.index?.array.byteLength ?? 0;
      for (const a of attrs) size+=a.count*a.itemSize*a.array.BYTES_PER_ELEMENT;
      if (size<=bytes || !attrs.every(a=>a instanceof THREE.BufferAttribute && format(gl,a.array))) {
        if (!canDraw || !allow(size,poses)) return;
        seen.add(geometry);
        small--;
        return geometry;
      }
      stage=staged(gl,geometry);
      stages.set(geometry,stage);
      geometry.addEventListener("dispose",release);
    }
    const remaining=stage.prepare(left);
    left=Math.max(0,remaining);
    return remaining>=0 && canDraw && allow(0,poses) ? stage.geometry() : undefined;
  }
  return {
    begin(){left=bytes; small=MESHES;},
    prepare,
    reset(){
      for (const target of stages.keys()) release({target});
      seen=new WeakSet();
    },
  };
}
