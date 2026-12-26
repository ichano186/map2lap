import * as THREE from "three";
import {stackedVariationShader} from "./colourBlend";
import {groundScan,type GroundScan} from "../../studio/ground/library";
import {dyed} from "../../studio/terrainPalette";
import type {Dye} from "../../studio/terrainSkin";
import {groundMask, squares} from "../../studio/ground/mask";
import {MAX_TEXTURES, paletteOf, type GroundStroke} from "../../studio/ground/strokes";

/** What the ground shader needs for painted textures. All pictures share one sampler, since a graphics card only promises sixteen. */
export const PAINT_SHADER = `
  ${stackedVariationShader}
  uniform sampler2D paintMask;
  uniform sampler2DArray paintMaps,paintNormals;
  uniform vec3 paintBox;
  uniform ivec2 paintSquares;
  uniform int paintCount;
  uniform vec4 paintSlots[${MAX_TEXTURES}];
  /** How much of the last place is painted. */
  float painted=0.;
  /** The light on the land by day, in display colours. */
  vec3 daylight(vec3 up) { return vec3(.54,.60,.67)+vec3(.80,.76,.61)*max(0.,dot(up,normalize(vec3(-.72,.74,-.45)))); }
  void paint(vec2 at,float light,inout vec3 colour,inout vec3 relief) {
    if (paintCount==0) return;
    // The rim of each square of the mask is empty, and beside it that rim goes on.
    vec2 spot=clamp((at-paintBox.xy)/paintBox.z,0.,1.),dx=dFdx(at),dy=dFdy(at),size=paintBox.z*vec2(paintSquares);
    vec3 paints=vec3(0.);
    vec2 bumps=vec2(0.);
    float all=0.;
    for (int k=0;4*k<paintCount;k++) {
      vec2 square=vec2(k%paintSquares.x,k/paintSquares.x);
      vec4 shares=textureGrad(paintMask,(spot+square)/vec2(paintSquares),dx/size,dy/size);
      for (int i=0;i<4 && 4*k+i<paintCount;i++) {
        vec4 slot=paintSlots[4*k+i];
        float share=shares[i]*slot.w;
        if (share==0.) continue;
        vec3 uv=vec3(at/slot.xy,slot.z);
        // Shifted from place to place as CSP does it in AC (kn5.ts, tilingFix), so the repeats do not show.
        vec3 photo;
        vec2 bump;
        m2lVaryStacked(paintMaps,paintNormals,at,uv,dx/slot.xy,dy/slot.xy,photo,bump);
        paints+=share*photo;
        bumps+=share*(bump*2.-1.);
        all+=share;
      }
    }
    painted=all=min(1.,all);
    colour=colour*(1.-all)+light*paints;
    relief*=1.-all;
    // The Library's green points up in the picture, which is towards -Z.
    relief.xz+=bumps*vec2(1.,-1.);
  }`;

/** Lay the paint over a lit material as well, after its own picture and relief and before its light. Runoff has a mesh of its own, so the land's
 * shader does not reach it. */
export function coat(material: THREE.Material, uniforms: ReturnType<typeof studioGroundPaint>["uniforms"]) {
  material.onBeforeCompile = shader => {
    // The same objects as in the shader of the land, so both change together.
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 paintAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\npaintAt=(modelMatrix*vec4(position,1.)).xz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 paintAt;\n"+"uniform bool paintDay;\nvec3 paintOnly=vec3(0.),paintFacing=vec3(0.,1.,0.);\n"+PAINT_SHADER)
      .replace("#include <emissivemap_fragment>", COAT).replace("#include <opaque_fragment>", COAT_LIGHT);
  };
  material.customProgramCacheKey = () => "studio-coat-2";
}
// The paint mixes the colours of pictures, not of light, as the land and AC do.
export const COAT = `
  #include <emissivemap_fragment>
  if (paintCount>0) {
    vec3 paintUp=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
    vec3 paintRelief=inverseTransformDirection(normal,viewMatrix)-paintUp;
    vec3 paintColour=sRGBTransferOETF(vec4(diffuseColor.rgb,1.)).rgb,paintUnder=paintColour;
    paint(paintAt,1.,paintColour,paintRelief);
    paintOnly=(paintColour-paintUnder*(1.-painted))/max(painted,.001);
    paintFacing=normalize(paintUp+paintRelief-paintUp*dot(paintRelief,paintUp));
    diffuseColor.rgb=sRGBTransferEOTF(vec4(paintColour,1.)).rgb;
    normal=normalize((viewMatrix*vec4(paintFacing,0.)).xyz);
    #ifdef USE_EMISSIVEMAP
      totalEmissiveRadiance=emissive*diffuseColor.rgb;
    #endif
  }`;

/** By day the paint has the light of the land, which has a shader of its own. Else the same paint would change its brightness at the rim of the runoff. */
export const COAT_LIGHT = `
  if (paintDay && painted>0.) {
    vec3 paintLit=sRGBTransferOETF(vec4(outgoingLight,1.)).rgb;
    outgoingLight=sRGBTransferEOTF(vec4(min(vec3(1.),mix(paintLit,paintOnly*daylight(paintFacing),painted)),1.)).rgb;
  }
  #include <opaque_fragment>`;

/** The preview shows every texture at this size. The export takes the Library's own. */
const SIDE = 1024, LAYER = 4*SIDE*SIDE;

/** Pictures of the same size on top of each other, with room for more. */
function stack() {
  let map = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), sent = false;
  map.needsUpdate = true;
  return {
    get map() { return map; },
    put(layer: number, pixels: Uint8ClampedArray) {
      const data = map.image.data as Uint8Array<ArrayBuffer>;
      if ((layer+1)*LAYER > data.length) {
        let depth = 1;
        while (depth <= layer) depth *= 2;
        const more = new Uint8Array(depth*LAYER);
        if (data.length >= LAYER) more.set(data);
        map.dispose();
        const next = map = new THREE.DataArrayTexture(more, SIDE, SIDE, depth);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.magFilter = THREE.LinearFilter;
        map.minFilter = THREE.LinearMipmapLinearFilter;
        map.generateMipmaps = true;
        map.anisotropy = 8;
        sent = false;
        map.onUpdate = () => { if (next === map) sent = true; };
      }
      (map.image.data as Uint8Array).set(pixels, layer*LAYER);
      // Before the first upload all of it goes anyway.
      if (sent) map.addLayerUpdate(layer);
      map.needsUpdate = true;
    },
  };
}

/** down: its green points down and has to be turned. */
async function pixelsOf(picture: Blob | undefined, dye?: Dye, down = false) {
  const g = new OffscreenCanvas(SIDE, SIDE).getContext("2d", {willReadFrequently: true})!;
  // Level ground for a texture without relief.
  g.fillStyle = "rgb(128,128,255)";
  g.fillRect(0, 0, SIDE, SIDE);
  if (picture) {
    const image = await createImageBitmap(picture, {resizeWidth: SIDE, resizeHeight: SIDE, resizeQuality: "high"});
    g.drawImage(image, 0, 0);
    image.close();
  }
  const {data} = g.getImageData(0, 0, SIDE, SIDE);
  if (dye) dyed(data, dye);
  if (picture && down) for (let i = 1; i < data.length; i += 4) data[i] = 255-data[i];
  return data;
}

/** The strokes of the texture brush on the land of the preview. changed: called when a texture has arrived from the Library. */
export function studioGroundPaint(changed: () => void) {
  const empty = new THREE.DataTexture(new Uint8Array(4), 1, 1), mask = groundMask(), colours = stack(), reliefs = stack();
  empty.needsUpdate = true;
  const slots = Array.from({length: MAX_TEXTURES}, () => new THREE.Vector4(1, 1, 0, 0));
  const pavingSlot=new THREE.Vector4(1,1,0,0);
  const uniforms = {pavingSlot:{value:pavingSlot},paintMask: {value: empty}, paintMaps: {value: colours.map}, paintNormals: {value: reliefs.map}, paintBox: {value: new THREE.Vector3()},
    paintSquares: {value: new THREE.Vector2(1, 1)}, paintCount: {value: 0}, paintDay: {value: true}, paintSlots: {value: slots}};
  /** The texture in each layer of the stacks and how many metres it covers. */
  const layers: {id: string; repeat: [number, number]}[] = [], asked = new Set<string>();
  let palette: string[] = [], sent = false, gone = false;
  // The asphalt shares the brush's two samplers without taking up a palette entry.
  let street=false;
  const used=(id:string)=>id ? palette.includes(id) : street;
  /** Land under a texture that has not arrived shows as it is. */
  const arrange = () => {
    const road=layers.findIndex(l=>!l.id);
    if (street && road>=0) pavingSlot.set(...layers[road].repeat,road,1);
    else pavingSlot.w=0;
    uniforms.paintCount.value = palette.length;
    palette.forEach((id, i) => {
      const layer = layers.findIndex(l => l?.id === id), [across, along] = layers[layer]?.repeat ?? [1, 1];
      slots[i].set(across, along, Math.max(0, layer), layer < 0 ? 0 : 1);
    });
  };
  const load = async (id: string,scan?:GroundScan) => {
    const {repeat, colour, normal, down, dye} = scan ?? await groundScan(id), [paints, bumps] = await Promise.all([pixelsOf(colour, dye), pixelsOf(normal, undefined, down)]);
    // Undone in the meantime. It is asked for again when it returns.
    if (gone || !used(id)) { asked.delete(id); return; }
    const free = layers.findIndex(l => !used(l.id)), layer = free < 0 ? layers.length : free;
    if (free >= 0) asked.delete(layers[free].id);
    layers[layer] = {id, repeat};
    colours.put(layer, paints);
    reliefs.put(layer, bumps);
    uniforms.paintMaps.value = colours.map;
    uniforms.paintNormals.value = reliefs.map;
    arrange();
    changed();
  };
  return {
    uniforms,
    pavement(scan:GroundScan|null) {
      street=!!scan;
      arrange();
      if (!scan || asked.has("")) return;
      asked.add("");
      return load("",scan);
    },
    /** Returns whether the picture changed. */
    update(strokes: readonly GroundStroke[]) {
      const window = mask.update(strokes), {now} = mask;
      if (!window) return false;
      palette = now?.palette ?? [];
      // A failed texture is not asked for again with every move of the mouse. The panel tells which one is missing.
      for (const id of paletteOf(strokes)) if (!asked.has(id)) { asked.add(id); load(id).catch(() => setTimeout(() => asked.delete(id), 5000)); }
      arrange();
      if (!now) return true;
      if (window === "all") {
        if (uniforms.paintMask.value !== empty) uniforms.paintMask.value.dispose();
        const map = new THREE.DataTexture(now.data, now.box.px*now.across, now.box.px*now.down);
        map.magFilter = THREE.LinearFilter;
        map.minFilter = THREE.LinearMipmapLinearFilter;
        map.generateMipmaps = map.needsUpdate = true;
        sent = false;
        map.onUpdate = () => { sent = true; };
        uniforms.paintMask.value = map;
        uniforms.paintBox.value.set(now.box.x, now.box.z, now.box.side);
        uniforms.paintSquares.value.set(now.across, now.down);
        return true;
      }
      // Send only the rows that changed. Before the first upload all of it goes anyway.
      const map = uniforms.paintMask.value, {left, right, top, bottom} = window;
      if (sent) for (const start of squares(now)) for (let j = top; j < bottom; j++) map.addUpdateRange(start+4*(j*now.planes.row+left), 4*(right-left));
      map.needsUpdate = true;
      return true;
    },
    dispose() {
      gone = true;
      empty.dispose();
      for (const {value} of [uniforms.paintMask, uniforms.paintMaps, uniforms.paintNormals]) value.dispose();
    },
  };
}
