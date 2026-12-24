import{Ub as n}from"./chunk-cw67k7q0.js";import{zd as u}from"./chunk-72hwqn0c.js";import{qg as s}from"./chunk-nkqxqs27.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
