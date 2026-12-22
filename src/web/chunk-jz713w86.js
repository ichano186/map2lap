import{rb as n}from"./chunk-5r6ppz84.js";import{Gb as u}from"./chunk-rtsapv5t.js";import{te as s}from"./chunk-sb0pf6bk.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
