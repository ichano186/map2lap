import{qb as n}from"./chunk-dkptq564.js";import{Fb as u}from"./chunk-1qm7zp5c.js";import{se as s}from"./chunk-en2ptn6w.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
