import{aj as n}from"./chunk-ykbsrvef.js";import{xl as u}from"./chunk-jgajkny6.js";import{oo as s}from"./chunk-mwygyy1f.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as mi,m as ni};
