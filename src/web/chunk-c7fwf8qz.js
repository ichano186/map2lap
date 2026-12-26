import{Yi as n}from"./chunk-jvyp9zh4.js";import{tl as u}from"./chunk-qet154w8.js";import{ko as s}from"./chunk-tenzfhww.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as ii,m as ji};
