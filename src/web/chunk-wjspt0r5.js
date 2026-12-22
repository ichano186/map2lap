import{rb as n}from"./chunk-1aghg2a6.js";import{Gb as u}from"./chunk-rcbssf1b.js";import{ue as s}from"./chunk-nbmtq670.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
