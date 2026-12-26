import{ei as n}from"./chunk-8qbp57av.js";import{zj as u}from"./chunk-3av38m17.js";import{mm as s}from"./chunk-q777j8w6.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
