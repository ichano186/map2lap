import{lb as n}from"./chunk-vgh3nhcc.js";import{Ab as u}from"./chunk-sj7b3xqw.js";import{ne as s}from"./chunk-8rdvqt0h.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
