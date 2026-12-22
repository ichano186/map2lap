import{$a as n}from"./chunk-wfw36e2h.js";import{yc as u}from"./chunk-ww8cjd7q.js";import{nf as s}from"./chunk-74recnnt.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
