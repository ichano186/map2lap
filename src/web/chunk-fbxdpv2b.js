import{Tb as n}from"./chunk-ccqwqdcm.js";import{Ad as u}from"./chunk-1sqvj14t.js";import{rg as s}from"./chunk-a8j4345m.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
