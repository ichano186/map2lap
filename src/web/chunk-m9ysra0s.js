import{zb as n}from"./chunk-ba2sw2a5.js";import{nd as u}from"./chunk-4g1k5p4t.js";import{dg as s}from"./chunk-4naqenyn.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
