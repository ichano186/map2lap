import{Hi as n}from"./chunk-e2844x8w.js";import{ak as u}from"./chunk-qde2e2zt.js";import{Om as s}from"./chunk-byz3qvss.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
