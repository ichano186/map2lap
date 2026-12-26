import{fi as n}from"./chunk-q3vhtg5b.js";import{Aj as u}from"./chunk-fp5erypq.js";import{nm as s}from"./chunk-6f6wa3mj.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
