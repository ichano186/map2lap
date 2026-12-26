import{Oh as n}from"./chunk-zyqwsbmn.js";import{Hj as u}from"./chunk-5v68w52n.js";import{ym as s}from"./chunk-whbprfm9.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
