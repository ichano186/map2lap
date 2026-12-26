import{ej as n}from"./chunk-m1njar3g.js";import{Bl as u}from"./chunk-cm0eznjx.js";import{so as s}from"./chunk-8k1yenwf.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as qi,m as ri};
