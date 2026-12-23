import{rb as n}from"./chunk-s1bxrbjb.js";import{Hb as u}from"./chunk-xym7h2nc.js";import{we as s}from"./chunk-f5zxmk3m.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
