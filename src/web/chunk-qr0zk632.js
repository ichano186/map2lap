import{hb as n}from"./chunk-garb6c9k.js";import{Nc as u}from"./chunk-ddfnjmv2.js";import{Df as s}from"./chunk-bnyez1cn.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
