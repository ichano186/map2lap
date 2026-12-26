import{Oi as n}from"./chunk-pd291vkw.js";import{hk as u}from"./chunk-ekjehqsb.js";import{Wm as s}from"./chunk-5spj899a.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
