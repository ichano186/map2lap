import{Oh as n}from"./chunk-sf1qq1wz.js";import{Ij as u}from"./chunk-gmbc912r.js";import{zm as s}from"./chunk-zydgdk35.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
