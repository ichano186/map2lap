import{yb as n}from"./chunk-c0h38098.js";import{cd as u}from"./chunk-sg35ssph.js";import{Vf as s}from"./chunk-vmtj20qy.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
