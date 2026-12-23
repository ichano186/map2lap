import{yb as n}from"./chunk-44sx82x8.js";import{dd as u}from"./chunk-895kvvsz.js";import{Wf as s}from"./chunk-eer1nnzy.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
