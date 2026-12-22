import {crc32} from "./crc";
import {clamp} from "./curves";
import {smooth} from "./landscape";

/** One value per lattice corner. Wrap each product like NumPy uint64, even at negative positions. Pure. */
function cell(i:number,j:number,k:number,seed:bigint) {
  const wrap=(v:bigint)=>BigInt.asUintN(64,v);
  let h=seed^wrap(BigInt(i)*0xd6e8feb86659fd93n);
  h=wrap((h^(h>>29n))+BigInt(j)*0xa0761d6478bd642fn);
  h=wrap((h^(h>>32n))*0xe7037ed1a0b428dbn+BigInt(k)*0x8ebc6af09c88c6e3n);
  h=wrap((h^(h>>29n))*0x589965cc75374cc3n);
  return Number((h^(h>>32n))>>11n)/2**52-1;
}

const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

/** A separate cache per frequency, discarded with this edit. Neighbouring faces sample the same cells. Pure. */
function field(seed:number,along:number,up:number,sharp=0) {
  const key=BigInt.asUintN(64,BigInt(seed)*0x9e3779b97f4a7c15n);
  const values=new Map<number,number>();
  function value(i:number,j:number,k:number) {
    // Pack signed cell coordinates only inside their exact range. Distant imports use the full hash.
    if (Math.abs(i)>=131072 || Math.abs(j)>=65536 || Math.abs(k)>=131072) return cell(i,j,k,key);
    const id=(i*131072+j)*262144+k;
    let v=values.get(id);
    if (v===undefined) { v=cell(i,j,k,key); values.set(id,v); }
    return v;
  }
  const fade=(t:number)=>smooth(clamp((t-sharp/2)/(1-sharp),0,1));
  return (x:number,y:number,z:number)=>{
    x/=along; y/=up; z/=along;
    const i=Math.floor(x), j=Math.floor(y), k=Math.floor(z);
    const u=fade(x-i), v=fade(y-j), w=fade(z-k);
    const a=mix(value(i,j,k),value(i+1,j,k),u), b=mix(value(i,j+1,k),value(i+1,j+1,k),u);
    const c=mix(value(i,j,k+1),value(i+1,j,k+1),u), d=mix(value(i,j+1,k+1),value(i+1,j+1,k+1),u);
    return mix(mix(a,b,v),mix(c,d,v),w);
  };
}

/** Song Tracks' Alpine rock, in metres along the horizontal wall normal. Pure. */
export function rockField(seed:number) {
  const s=crc32(new TextEncoder().encode("alpine/rock/"+seed));
  // Long vertical ribs, shorter blocky joints and a tilted bed every 8.5 m.
  const tall=field(s,26,110), short=field(s+1,10,42);
  const blocks=field(s+10,13,9,.55), joints=field(s+11,6.5,5,.55);
  const tilt=field(s+20,90,400), bend=field(s+21,17,60), reveal=field(s+23,75,60);
  const layer=BigInt.asUintN(64,BigInt(s+22)*0x9e3779b97f4a7c15n);
  const rib=(v:number)=>1-1.5*Math.exp(-Math.abs(v)/.12)+.8*(Math.abs(v)-.4);
  return (x:number,y:number,z:number)=>{
    const ribs=1.9*rib(tall(x,y,z))+.9*rib(short(x,y,z));
    const broken=.9*blocks(x,y,z)+.45*joints(x,y,z);
    const level=(y+7*tilt(x,y,z)+1.2*bend(x,y,z))/8.5;
    const k=Math.floor(level), t=smooth(clamp((level-k-.7)/.3,0,1));
    const bed=mix(cell(k,0,0,layer),cell(k+1,0,0,layer),t);
    return ribs+broken+1.5*bed*clamp(.65+1.1*reveal(x,y,z),0,1);
  };
}
