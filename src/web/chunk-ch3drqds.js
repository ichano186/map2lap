import{ji as n}from"./chunk-kxb7xzmg.js";import{Ej as u}from"./chunk-aaxbf4rx.js";import{rm as s}from"./chunk-6axeaqbe.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
