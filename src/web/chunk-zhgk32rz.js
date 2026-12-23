import{$a as n}from"./chunk-703wkczs.js";import{Fc as u}from"./chunk-3shd2v3k.js";import{vf as s}from"./chunk-dz47pvxt.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
