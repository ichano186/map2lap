import{bj as n}from"./chunk-mv518v7p.js";import{yl as u}from"./chunk-2814xpr2.js";import{po as s}from"./chunk-3vwgy2y4.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as ni,m as oi};
