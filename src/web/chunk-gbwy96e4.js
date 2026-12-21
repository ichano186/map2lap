import{nb as n}from"./chunk-yhzsnfzn.js";import{pb as u}from"./chunk-zhfdqhm1.js";import{be as s}from"./chunk-bydc0xw8.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
