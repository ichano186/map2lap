import{Mi as n}from"./chunk-f96qwqtf.js";import{hl as u}from"./chunk-r07dnrdk.js";import{_n as s}from"./chunk-ex1vk3nf.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Yh,m as Zh};
