/** The model catalogue of tools/studio_scenery.py --export. */
export interface Catalogue {
  cutouts?:Record<string,{width:number;height:number;data:string}>;
  models:Record<string,unknown>; sheets:Record<string,string>; shells:Record<string,unknown>; ground:Record<string,unknown>;
  roads:Record<string,unknown>; surfaces:Record<string,unknown>; files:Record<string,string>; version:string; trackVersion:string;
  effects:{assets:Record<string,string>; worlds:Record<string,unknown>};
}
/** Where the page finds its Studio files: names below /studio/, texts beside the page's scripts. */
export interface StudioSources {models:string[]; index:string; texts:string}
/** The pictures of a ground by their names in the catalogue. */
export interface GroundNames {colour:string; normal?:string; repeat:[number,number]}

const hash=(data:string|Uint8Array)=>Bun.hash(data).toString(36);

/** Whether an effect is a script, a shader or a configuration. Pictures and models are never valid UTF-8 without a zero byte. Pure. */
function isText(base64:string) {
  const data=Buffer.from(base64,"base64");
  try { return !data.includes(0) && new TextDecoder("utf-8",{fatal:true}).decode(data)!==undefined; } catch { return false; }
}

const pick=<T>(all:Record<string,T>,keep:(key:string)=>boolean)=>Object.fromEntries(Object.entries(all).filter(([key])=>keep(key)));

/**
 * Cut the catalogue into files named by their content, so that an update loads only what changed: one per picture, one per world for
 * the models that only it uses, one for those of several worlds, one for roads, tunnels, grounds and the binary effects, and an index
 * of the pictures. They are assets (assets/studio, tools/make_assets.py). What changes with the code goes into the texts instead,
 * which lie in src/web and so in the release's archive: scripts, shaders, configurations and the version numbers. Pure.
 */
export function splitKit(c:Catalogue,worlds:Record<string,Set<string>>,grounds:Record<string,GroundNames>) {
  const files=new Map<string,Uint8Array<ArrayBuffer>>();
  const store=(kind:string,data:Uint8Array<ArrayBuffer>,type:string)=>{
    const name=`${kind}-${hash(data)}.${type}`;
    files.set(name,data);
    return name;
  };
  const pack=(kind:string,part:object)=>store(kind,Bun.gzipSync(Buffer.from(JSON.stringify(part)),{level:9}),"bin");
  const users=(key:string)=>Object.keys(worlds).filter(world=>worlds[world].has(key));
  const owner=Object.fromEntries(Object.keys(c.models).map(key=>{
    const all=users(key);
    if (!all.length) throw new Error(`No world uses the Studio model ${key}`);
    return [key,all.length===1 ? all[0] : ""];
  }));
  const models=Object.keys(worlds).filter(world=>Object.values(owner).includes(world))
    .map(world=>pack("world-"+world,{models:pick(c.models,key=>owner[key]===world)}));
  models.push(pack("shared",{models:pick(c.models,key=>!owner[key])}));
  // Share the leaf silhouettes across worlds without replacing their model and picture files.
  if (c.cutouts) models.push(pack("cutouts",{cutouts:c.cutouts}));
  const {assets,worlds:scripts}=c.effects, text=(key:string)=>isText(assets[key]);
  models.push(pack("parts",{shells:c.shells,ground:c.ground,roads:c.roads,surfaces:c.surfaces,effects:{assets:pick(assets,key=>!text(key))}}));
  const sheets=Object.fromEntries(Object.entries(c.sheets).map(([name,base64])=>[name,store("picture",new Uint8Array(Buffer.from(base64,"base64")),"webp")]));
  const index=store("index",new Uint8Array(Buffer.from(JSON.stringify({sheets,grounds}))),"json");
  const data=JSON.stringify({files:c.files,version:c.version,trackVersion:c.trackVersion,effects:{assets:pick(assets,text),worlds:scripts}});
  const texts={name:`studio-texts-${hash(data)}.json`,data};
  return {files,texts,sources:{models,index,texts:texts.name} satisfies StudioSources};
}
