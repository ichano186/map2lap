import{ii as n}from"./chunk-3zkxceer.js";import{Dj as u}from"./chunk-1rtw7nbw.js";import{qm as s}from"./chunk-wyvvv295.js";var i=s(u(),1);function f(r,o,t,e="error"){n.post({id:r,title:o,message:t,tone:e,onDismiss:()=>n.remove(r)})}function m(r,o,t){i.useEffect(()=>{if(t)f(r,o,t);return()=>n.remove(r)},[r,o,t])}
export{f as p,m as q};
