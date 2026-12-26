import{Pi as n}from"./chunk-nr080h9p.js";import{kl as u}from"./chunk-nstx47wq.js";import{bo as s}from"./chunk-b53r522c.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as $h,m as ai};
