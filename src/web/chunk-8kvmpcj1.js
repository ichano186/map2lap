import{mm as n}from"./chunk-vqgtajjy.js";import{om as u}from"./chunk-xcve85zm.js";import{pm as s}from"./chunk-xv0w4a5x.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
