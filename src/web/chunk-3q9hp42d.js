import{Ji as n}from"./chunk-1yrhj4c3.js";import{dl as u}from"./chunk-y24zwrp2.js";import{Wn as s}from"./chunk-w2yfxq5x.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Vh,m as Wh};
