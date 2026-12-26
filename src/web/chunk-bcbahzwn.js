import{Ni as n}from"./chunk-gyjrvqg4.js";import{il as u}from"./chunk-7kvk3sq2.js";import{$n as s}from"./chunk-6anptzws.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Zh,m as _h};
