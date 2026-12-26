import{mj as n}from"./chunk-esnch5h0.js";import{Jl as u}from"./chunk-jd8yefed.js";import{Ao as s}from"./chunk-kxfz81af.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as yi,m as zi};
