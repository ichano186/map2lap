import{Ti as n}from"./chunk-9hkep4df.js";import{ol as u}from"./chunk-9y5mt1hd.js";import{fo as s}from"./chunk-7vp8pfze.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as di,m as ei};
