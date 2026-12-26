import{cj as n}from"./chunk-99nwwwgn.js";import{zl as u}from"./chunk-t348tjs8.js";import{qo as s}from"./chunk-4pn2dzwv.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as oi,m as pi};
