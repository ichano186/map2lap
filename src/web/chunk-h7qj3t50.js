import{rj as n}from"./chunk-s37ry96n.js";import{Ol as u}from"./chunk-vxnes7zx.js";import{Fo as s}from"./chunk-teb3c6wy.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Di,m as Ei};
