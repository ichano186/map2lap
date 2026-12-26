import type {Layout} from "../layout";
import {validGeo} from "../project";
import {readText,type TrackSource} from "./files";

/** The route header has more precision than Content Manager's two rounded geotags. Pure. */
function origin(route:string,tags:unknown) {
  const header=route.slice(0,route.indexOf("\n")+1 || route.length).trim();
  if (/^anchor\b/.test(header)) {
    const pair=header.split(/\s+/).slice(1).map(Number);
    if (!validGeo(pair)) throw new Error("The track has an invalid geographic anchor.");
    return pair;
  }
  if (!Array.isArray(tags) || !tags.every(t=>typeof t==="number" || typeof t==="string" && t.trim())) return;
  const pair=tags.map(Number);
  if (validGeo(pair)) return pair;
}

/** Carry the place and credits, leaving the old title, route length and author with the original. */
export async function trackMetadata({files,licenses}:TrackSource,route:string):Promise<Pick<Layout,"geo"|"city"|"country"|"credits">> {
  const text=await readText(files.get("ui/ui_track.json"));
  const {city,country,geotags,description}=text ? JSON.parse(text) : {};
  const geo=origin(route,geotags);
  const at=typeof description==="string" ? description.indexOf("Map data ©") : -1;
  const map=at>=0 ? description.slice(at) : undefined;
  const credits={...map && {map},...licenses?.length && {licenses:[...new Set(licenses)]}};
  return {...geo && {geo},...city && {city},...country && {country},...(map || licenses?.length) && {credits}};
}
