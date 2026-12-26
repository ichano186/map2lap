import{Ki as n}from"./chunk-3sent5qr.js";import{fl as u}from"./chunk-3yk38qsq.js";import{Yn as s}from"./chunk-fraxvts2.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Wh,m as Xh};
