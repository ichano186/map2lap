import{Ki as n}from"./chunk-fn5vka97.js";import{el as u}from"./chunk-htpp25xg.js";import{Xn as s}from"./chunk-mwmjjn67.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Wh,m as Xh};
