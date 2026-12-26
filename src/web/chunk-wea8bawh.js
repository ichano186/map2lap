import{oj as n}from"./chunk-sreren95.js";import{Ll as u}from"./chunk-sn2ardzw.js";import{Co as s}from"./chunk-73dgwy9q.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Ai,m as Bi};
