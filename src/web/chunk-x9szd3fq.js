import{Hi as n}from"./chunk-wkx6ddsx.js";import{ak as u}from"./chunk-5v286a8q.js";import{Pm as s}from"./chunk-9x2563ga.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
