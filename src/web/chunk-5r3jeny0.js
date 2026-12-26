import{Fi as n}from"./chunk-etxs9jy3.js";import{$k as u}from"./chunk-t9r6dc3g.js";import{Sn as s}from"./chunk-at9rsvf9.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Rh,m as Sh};
