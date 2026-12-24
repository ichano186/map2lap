import{Bb as n}from"./chunk-v5vdj5qz.js";import{fd as u}from"./chunk-8z9n34tg.js";import{Xf as s}from"./chunk-wk0q8d23.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
