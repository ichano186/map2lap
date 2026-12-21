import{qb as n}from"./chunk-89n04qwm.js";import{sb as u}from"./chunk-vhe6pn2p.js";import{fe as s}from"./chunk-e0s8echg.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as a,m as b};
