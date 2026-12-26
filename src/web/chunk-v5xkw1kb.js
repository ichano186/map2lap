import{Ni as n}from"./chunk-wcvrbnxe.js";import{gk as u}from"./chunk-88pk44e7.js";import{Vm as s}from"./chunk-amewvgda.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
