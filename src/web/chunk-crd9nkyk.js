import{Qb as n}from"./chunk-eshyppf9.js";import{Fd as u}from"./chunk-y0yzyn3e.js";import{wg as s}from"./chunk-mvf7sawe.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
