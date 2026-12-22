import{qb as n}from"./chunk-jyzb5r94.js";import{Hb as u}from"./chunk-52be9c1y.js";import{we as s}from"./chunk-f5zxmk3m.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
