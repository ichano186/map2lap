import{Ii as n}from"./chunk-6wefnn5t.js";import{cl as u}from"./chunk-p0jc8ws9.js";import{Vn as s}from"./chunk-jbje28ss.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as Uh,m as Vh};
