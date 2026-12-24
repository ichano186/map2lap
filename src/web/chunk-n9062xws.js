import{Nb as n}from"./chunk-cxk1vq2h.js";import{Cd as u}from"./chunk-y3h10j7x.js";import{tg as s}from"./chunk-hagmw8nc.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
