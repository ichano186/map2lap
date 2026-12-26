import{pm as n}from"./chunk-srfw08gv.js";import{rm as u}from"./chunk-09ztzbas.js";import{sm as s}from"./chunk-3880x5m8.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
