import{Oi as n}from"./chunk-snqb9crx.js";import{jl as u}from"./chunk-31400rce.js";import{ao as s}from"./chunk-j3ytphne.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as _h,m as $h};
