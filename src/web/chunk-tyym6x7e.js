var rr="187",or={LEFT:0,MIDDLE:1,RIGHT:2,ROTATE:0,DOLLY:1,PAN:2},sr={ROTATE:0,PAN:1,DOLLY_PAN:2,DOLLY_ROTATE:3},Dh=0,No=1,Uh=2;var jr=1,$l=2,Is=3,hn=0,Ze=1,P=2,ts=0,js=1,ar=2,Do=3,Uo=4,ki=5;var lr=100,Fh=101,Oh=102,Bh=103,zh=104,Gh=200,Gr=201,kh=202,Hh=203,Zr=204,cr=205,Wh=206,Vh=207,Xh=208,qh=209,Yh=210,Zh=211,Jh=212,$h=213,Kh=214,Qh=0,jh=1,tu=2,da=3,Kl=4,eu=5,nu=6,iu=7,su=0,ru=1,au=2,ci=0,Fo=1,Oo=2,Bo=3,Pn=4,zo=5,Go=6,ko=7;var tr=301,Ps=302,ns=303,Ta=304,Ee=1e3,mn=1001,Jl=1002,Zt=1003,ql=1004;var $r=1005;var ie=1006,is=1007;var Te=1008;var Ct=1009,ou=1010,lu=1011,er=1012,Ho=1013,Di=1014,Si=1015,Pt=1016,Wo=1017,Vo=1018,es=1020,cu=35902,hu=35899,uu=1021,Ql=1022,ct=1023,Ls=1026,Fi=1027,Ln=1028,Xo=1029,ls=1030,qo=1031;var Yo=1033,rs=33776,Aa=33777,Ai=33778,Ui=33779,Zo=35840,Jo=35841,$o=35842,Ko=35843,fa=36196,Qo=37492,jo=37496,tl=37488,el=37489,Ra=37490,nl=37491,il=37808,sl=37809,rl=37810,al=37811,ol=37812,ll=37813,cl=37814,hl=37815,ul=37816,dl=37817,fl=37818,pl=37819,ml=37820,gl=37821,ha=36492,ma=36494,pa=36495,_l=36283,xl=36284,Ca=36285,vl=36286;var Iu=2300,ec=2301;var Wu=0,ga=1,os=2;var yl=0,du=1,Ci="",ce="srgb",ut="srgb-linear",Sl="linear",_n="srgb";var fu=512,pu=513,mu=514,Ml=515,gu=516,_u=517,bl=518,Tl=519;var ss=35048;var El="300 es",Al=2e3,Ou=2001;function Id(t){for(let e=t.length-1;e>=0;--e)if(t[e]>=65535)return!0;return!1}function Pd(t){return ArrayBuffer.isView(t)&&!(t instanceof DataView)}function ws(t){return document.createElementNS("http://www.w3.org/1999/xhtml",t)}function xu(){let t=ws("canvas");return t.style.display="block",t}var Uc={},Rs=null;function Js(...t){let e="THREE."+t.shift();if(Rs)Rs("log",e,...t);else console.log(e,...t)}function vu(t){let e=t[0];if(typeof e==="string"&&e.startsWith("TSL:")){let n=t[1];if(n&&n.isStackTrace)t[0]+=" "+n.getLocation();else t[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return t}function Ce(...t){t=vu(t);let e="THREE."+t.shift();if(Rs)Rs("warn",e,...t);else{let n=t[0];if(n&&n.isStackTrace)console.warn(n.getError(e));else console.warn(e,...t)}}function Ve(...t){t=vu(t);let e="THREE."+t.shift();if(Rs)Rs("error",e,...t);else{let n=t[0];if(n&&n.isStackTrace)console.error(n.getError(e));else console.error(e,...t)}}function Ki(...t){let e=t.join(" ");if(e in Uc)return;Uc[e]=!0,Ce(...t)}function yu(t,e,n){return new Promise(function(s,r){function o(){switch(t.clientWaitSync(e,t.SYNC_FLUSH_COMMANDS_BIT,0)){case t.WAIT_FAILED:r();break;case t.TIMEOUT_EXPIRED:setTimeout(o,n);break;default:s()}}setTimeout(o,n)})}var Su={[0]:0,[2]:6,[4]:4,[3]:5,[1]:1,[6]:2,[7]:7,[5]:3};class hi{addEventListener(t,e){if(this._listeners===void 0)this._listeners={};let n=this._listeners;if(n[t]===void 0)n[t]=[];if(n[t].indexOf(e)===-1)n[t].push(e)}hasEventListener(t,e){let n=this._listeners;if(n===void 0)return!1;return n[t]!==void 0&&n[t].indexOf(e)!==-1}removeEventListener(t,e){let n=this._listeners;if(n===void 0)return;let s=n[t];if(s!==void 0){let r=s.indexOf(e);if(r!==-1)s.splice(r,1)}}dispatchEvent(t){let e=this._listeners;if(e===void 0)return;let n=e[t.type];if(n!==void 0){t.target=this;let s=n.slice(0);for(let r=0,o=s.length;r<o;r++)s[r].call(this,t);t.target=null}}}var zn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Fc=1234567,Xs=Math.PI/180,Qi=180/Math.PI;function ni(){let t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,n=Math.random()*4294967295|0,s=Math.random()*4294967295|0;return(zn[t&255]+zn[t>>8&255]+zn[t>>16&255]+zn[t>>24&255]+"-"+zn[e&255]+zn[e>>8&255]+"-"+zn[e>>16&15|64]+zn[e>>24&255]+"-"+zn[n&63|128]+zn[n>>8&255]+"-"+zn[n>>16&255]+zn[n>>24&255]+zn[s&255]+zn[s>>8&255]+zn[s>>16&255]+zn[s>>24&255]).toLowerCase()}function Xe(t,e,n){return Math.max(e,Math.min(n,t))}function wl(t,e){return(t%e+e)%e}function Ld(t,e,n,s,r){return s+(t-e)*(r-s)/(n-e)}function Nd(t,e,n){if(t!==e)return(n-t)/(e-t);else return 0}function qs(t,e,n){return(1-n)*t+n*e}function Dd(t,e,n,s){return qs(t,e,1-Math.exp(-n*s))}function Ud(t,e=1){return e-Math.abs(wl(t,e*2)-e)}function Fd(t,e,n){if(t<=e)return 0;if(t>=n)return 1;return t=(t-e)/(n-e),t*t*(3-2*t)}function Od(t,e,n){if(t<=e)return 0;if(t>=n)return 1;return t=(t-e)/(n-e),t*t*t*(t*(t*6-15)+10)}function Bd(t,e){return t+Math.floor(Math.random()*(e-t+1))}function zd(t,e){return t+Math.random()*(e-t)}function Gd(t){return t*(.5-Math.random())}function kd(t){if(t!==void 0)Fc=t;let e=Fc+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function Hd(t){return t*Xs}function Wd(t){return t*Qi}function Vd(t){return t>0&&Number.isInteger(t)&&2**Math.round(Math.log2(t))===t}function Xd(t){return Math.pow(2,Math.ceil(Math.log(t)/Math.LN2))}function Rl(t){return Math.pow(2,Math.floor(Math.log(t)/Math.LN2))}function qd(t,e,n,s,r){let{cos:o,sin:c}=Math,d=o(n/2),p=c(n/2),g=o((e+s)/2),x=c((e+s)/2),y=o((e-s)/2),v=c((e-s)/2),S=o((s-e)/2),A=c((s-e)/2);switch(r){case"XYX":t.set(d*x,p*y,p*v,d*g);break;case"YZY":t.set(p*v,d*x,p*y,d*g);break;case"ZXZ":t.set(p*y,p*v,d*x,d*g);break;case"XZX":t.set(d*x,p*A,p*S,d*g);break;case"YXY":t.set(p*S,d*x,p*A,d*g);break;case"ZYZ":t.set(p*A,p*S,d*x,d*g);break;default:Ce("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+r)}}function Ia(t){switch(t.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function Cl(t,e){if(e.constructor===Float32Array)return t;let n=Ia(e);if(n===void 0)throw Error("THREE.MathUtils: Invalid component type.");return Math.max(t/n,-1)}function Il(t,e){if(e.constructor===Float32Array)return t;let n=Ia(e);if(n===void 0)throw Error("THREE.MathUtils: Invalid component type.");return Math.round(t*n)}var H={DEG2RAD:Xs,RAD2DEG:Qi,generateUUID:ni,clamp:Xe,euclideanModulo:wl,mapLinear:Ld,inverseLerp:Nd,lerp:qs,damp:Dd,pingpong:Ud,smoothstep:Fd,smootherstep:Od,randInt:Bd,randFloat:zd,randFloatSpread:Gd,seededRandom:kd,degToRad:Hd,radToDeg:Wd,isPowerOfTwo:Vd,ceilPowerOfTwo:Xd,floorPowerOfTwo:Rl,setQuaternionFromProperEuler:qd,normalize:Il,denormalize:Cl};class a{static{this.prototype.isVector2=!0}constructor(t=0,e=0){this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw Error("THREE.Vector2: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw Error("THREE.Vector2: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){let e=this.x,n=this.y,s=t.elements;return this.x=s[0]*e+s[3]*n+s[6],this.y=s[1]*e+s[4]*n+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=Xe(this.x,t.x,e.x),this.y=Xe(this.y,t.y,e.y),this}clampScalar(t,e){return this.x=Xe(this.x,t,e),this.y=Xe(this.y,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Xe(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(Xe(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y;return e*e+n*n}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){let n=Math.cos(e),s=Math.sin(e),r=this.x-t.x,o=this.y-t.y;return this.x=r*n-o*s+t.x,this.y=r*s+o*n+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}}class we{constructor(t=0,e=0,n=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=n,this._w=s}static slerpFlat(t,e,n,s,r,o,c){let d=n[s+0],p=n[s+1],g=n[s+2],x=n[s+3],y=r[o+0],v=r[o+1],S=r[o+2],A=r[o+3];if(x!==A||d!==y||p!==v||g!==S){let L=d*y+p*v+g*S+x*A;if(L<0)y=-y,v=-v,S=-S,A=-A,L=-L;let b=1-c;if(L<.9995){let T=Math.acos(L),O=Math.sin(T);b=Math.sin(b*T)/O,c=Math.sin(c*T)/O,d=d*b+y*c,p=p*b+v*c,g=g*b+S*c,x=x*b+A*c}else{d=d*b+y*c,p=p*b+v*c,g=g*b+S*c,x=x*b+A*c;let T=1/Math.sqrt(d*d+p*p+g*g+x*x);d*=T,p*=T,g*=T,x*=T}}t[e]=d,t[e+1]=p,t[e+2]=g,t[e+3]=x}static multiplyQuaternionsFlat(t,e,n,s,r,o){let c=n[s],d=n[s+1],p=n[s+2],g=n[s+3],x=r[o],y=r[o+1],v=r[o+2],S=r[o+3];return t[e]=c*S+g*x+d*v-p*y,t[e+1]=d*S+g*y+p*x-c*v,t[e+2]=p*S+g*v+c*y-d*x,t[e+3]=g*S-c*x-d*y-p*v,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,n,s){return this._x=t,this._y=e,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){let{_x:n,_y:s,_z:r,_order:o}=t,{cos:c,sin:d}=Math,p=c(n/2),g=c(s/2),x=c(r/2),y=d(n/2),v=d(s/2),S=d(r/2);switch(o){case"XYZ":this._x=y*g*x+p*v*S,this._y=p*v*x-y*g*S,this._z=p*g*S+y*v*x,this._w=p*g*x-y*v*S;break;case"YXZ":this._x=y*g*x+p*v*S,this._y=p*v*x-y*g*S,this._z=p*g*S-y*v*x,this._w=p*g*x+y*v*S;break;case"ZXY":this._x=y*g*x-p*v*S,this._y=p*v*x+y*g*S,this._z=p*g*S+y*v*x,this._w=p*g*x-y*v*S;break;case"ZYX":this._x=y*g*x-p*v*S,this._y=p*v*x+y*g*S,this._z=p*g*S-y*v*x,this._w=p*g*x+y*v*S;break;case"YZX":this._x=y*g*x+p*v*S,this._y=p*v*x+y*g*S,this._z=p*g*S-y*v*x,this._w=p*g*x-y*v*S;break;case"XZY":this._x=y*g*x-p*v*S,this._y=p*v*x-y*g*S,this._z=p*g*S+y*v*x,this._w=p*g*x+y*v*S;break;default:Ce("Quaternion: .setFromEuler() encountered an unknown order: "+o)}if(e===!0)this._onChangeCallback();return this}setFromAxisAngle(t,e){let n=e/2,s=Math.sin(n);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(t){let e=t.elements,n=e[0],s=e[4],r=e[8],o=e[1],c=e[5],d=e[9],p=e[2],g=e[6],x=e[10],y=n+c+x;if(y>0){let v=.5/Math.sqrt(y+1);this._w=.25/v,this._x=(g-d)*v,this._y=(r-p)*v,this._z=(o-s)*v}else if(n>c&&n>x){let v=2*Math.sqrt(1+n-c-x);this._w=(g-d)/v,this._x=.25*v,this._y=(s+o)/v,this._z=(r+p)/v}else if(c>x){let v=2*Math.sqrt(1+c-n-x);this._w=(r-p)/v,this._x=(s+o)/v,this._y=.25*v,this._z=(d+g)/v}else{let v=2*Math.sqrt(1+x-n-c);this._w=(o-s)/v,this._x=(r+p)/v,this._y=(d+g)/v,this._z=.25*v}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let n=t.dot(e)+1;if(n<1e-8)if(n=0,Math.abs(t.x)>Math.abs(t.z))this._x=-t.y,this._y=t.x,this._z=0,this._w=n;else this._x=0,this._y=-t.z,this._z=t.y,this._w=n;else this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=n;return this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(Xe(this.dot(t),-1,1)))}rotateTowards(t,e){let n=this.angleTo(t);if(n===0)return this;let s=Math.min(1,e/n);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();if(t===0)this._x=0,this._y=0,this._z=0,this._w=1;else t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t;return this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){let{_x:n,_y:s,_z:r,_w:o}=t,{_x:c,_y:d,_z:p,_w:g}=e;return this._x=n*g+o*c+s*p-r*d,this._y=s*g+o*d+r*c-n*p,this._z=r*g+o*p+n*d-s*c,this._w=o*g-n*c-s*d-r*p,this._onChangeCallback(),this}slerp(t,e){let{_x:n,_y:s,_z:r,_w:o}=t,c=this.dot(t);if(c<0)n=-n,s=-s,r=-r,o=-o,c=-c;let d=1-e;if(c<.9995){let p=Math.acos(c),g=Math.sin(p);d=Math.sin(d*p)/g,e=Math.sin(e*p)/g,this._x=this._x*d+n*e,this._y=this._y*d+s*e,this._z=this._z*d+r*e,this._w=this._w*d+o*e,this._onChangeCallback()}else this._x=this._x*d+n*e,this._y=this._y*d+s*e,this._z=this._z*d+r*e,this._w=this._w*d+o*e,this.normalize();return this}slerpQuaternions(t,e,n){return this.copy(t).slerp(e,n)}random(){let t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}}class i{static{this.prototype.isVector3=!0}constructor(t=0,e=0,n=0){this.x=t,this.y=e,this.z=n}set(t,e,n){if(n===void 0)n=this.z;return this.x=t,this.y=e,this.z=n,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw Error("THREE.Vector3: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw Error("THREE.Vector3: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(Oc.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(Oc.setFromAxisAngle(t,e))}applyMatrix3(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*n+r[6]*s,this.y=r[1]*e+r[4]*n+r[7]*s,this.z=r[2]*e+r[5]*n+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=t.elements,o=1/(r[3]*e+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*n+r[8]*s+r[12])*o,this.y=(r[1]*e+r[5]*n+r[9]*s+r[13])*o,this.z=(r[2]*e+r[6]*n+r[10]*s+r[14])*o,this}applyQuaternion(t){let e=this.x,n=this.y,s=this.z,{x:r,y:o,z:c,w:d}=t,p=2*(o*s-c*n),g=2*(c*e-r*s),x=2*(r*n-o*e);return this.x=e+d*p+o*x-c*g,this.y=n+d*g+c*p-r*x,this.z=s+d*x+r*g-o*p,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*n+r[8]*s,this.y=r[1]*e+r[5]*n+r[9]*s,this.z=r[2]*e+r[6]*n+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=Xe(this.x,t.x,e.x),this.y=Xe(this.y,t.y,e.y),this.z=Xe(this.z,t.z,e.z),this}clampScalar(t,e){return this.x=Xe(this.x,t,e),this.y=Xe(this.y,t,e),this.z=Xe(this.z,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Xe(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){let{x:n,y:s,z:r}=t,{x:o,y:c,z:d}=e;return this.x=s*d-r*c,this.y=r*o-n*d,this.z=n*c-s*o,this}projectOnVector(t){let e=t.lengthSq();if(e===0)return this.set(0,0,0);let n=t.dot(this)/e;return this.copy(t).multiplyScalar(n)}projectOnPlane(t){return Ja.copy(this).projectOnVector(t),this.sub(Ja)}reflect(t){return this.sub(Ja.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(Xe(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y,s=this.z-t.z;return e*e+n*n+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,n){let s=Math.sin(e)*t;return this.x=s*Math.sin(n),this.y=Math.cos(e)*t,this.z=s*Math.cos(n),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,n){return this.x=t*Math.sin(e),this.y=n,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){let e=this.setFromMatrixColumn(t,0).length(),n=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=n,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let t=Math.random()*Math.PI*2,e=Math.random()*2-1,n=Math.sqrt(1-e*e);return this.x=n*Math.cos(t),this.y=e,this.z=n*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}}var Ja=new i,Oc=new we;class F{static{this.prototype.isMatrix3=!0}constructor(t,e,n,s,r,o,c,d,p){if(this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0)this.set(t,e,n,s,r,o,c,d,p)}set(t,e,n,s,r,o,c,d,p){let g=this.elements;return g[0]=t,g[1]=s,g[2]=c,g[3]=e,g[4]=r,g[5]=d,g[6]=n,g[7]=o,g[8]=p,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],this}extractBasis(t,e,n){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(t){let e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,o=n[0],c=n[3],d=n[6],p=n[1],g=n[4],x=n[7],y=n[2],v=n[5],S=n[8],A=s[0],L=s[3],b=s[6],T=s[1],O=s[4],D=s[7],I=s[2],k=s[5],W=s[8];return r[0]=o*A+c*T+d*I,r[3]=o*L+c*O+d*k,r[6]=o*b+c*D+d*W,r[1]=p*A+g*T+x*I,r[4]=p*L+g*O+x*k,r[7]=p*b+g*D+x*W,r[2]=y*A+v*T+S*I,r[5]=y*L+v*O+S*k,r[8]=y*b+v*D+S*W,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],c=t[5],d=t[6],p=t[7],g=t[8];return e*o*g-e*c*p-n*r*g+n*c*d+s*r*p-s*o*d}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],c=t[5],d=t[6],p=t[7],g=t[8],x=g*o-c*p,y=c*d-g*r,v=p*r-o*d,S=e*x+n*y+s*v;if(S===0)return this.set(0,0,0,0,0,0,0,0,0);let A=1/S;return t[0]=x*A,t[1]=(s*p-g*n)*A,t[2]=(c*n-s*o)*A,t[3]=y*A,t[4]=(g*e-s*d)*A,t[5]=(s*r-c*e)*A,t[6]=v*A,t[7]=(n*d-p*e)*A,t[8]=(o*e-n*r)*A,this}transpose(){let t,e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){let e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,n,s,r,o,c){let d=Math.cos(r),p=Math.sin(r);return this.set(n*d,n*p,-n*(d*o+p*c)+o+t,-s*p,s*d,-s*(-p*o+d*c)+c+e,0,0,1),this}scale(t,e){return Ki("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply($a.makeScale(t,e)),this}rotate(t){return Ki("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply($a.makeRotation(-t)),this}translate(t,e){return Ki("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply($a.makeTranslation(t,e)),this}makeTranslation(t,e){if(t.isVector2)this.set(1,0,t.x,0,1,t.y,0,0,1);else this.set(1,0,t,0,1,e,0,0,1);return this}makeRotation(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,n,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<9;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<9;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t}clone(){return new this.constructor().fromArray(this.elements)}}var $a=new F,Bc=new F().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),zc=new F().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Yd(){let t={enabled:!0,workingColorSpace:"srgb-linear",spaces:{},convert:function(r,o,c){if(this.enabled===!1||o===c||!o||!c)return r;if(this.spaces[o].transfer==="srgb")r.r=yi(r.r),r.g=yi(r.g),r.b=yi(r.b);if(this.spaces[o].primaries!==this.spaces[c].primaries)r.applyMatrix3(this.spaces[o].toXYZ),r.applyMatrix3(this.spaces[c].fromXYZ);if(this.spaces[c].transfer==="srgb")r.r=As(r.r),r.g=As(r.g),r.b=As(r.b);return r},workingToColorSpace:function(r,o){return this.convert(r,this.workingColorSpace,o)},colorSpaceToWorking:function(r,o){return this.convert(r,o,this.workingColorSpace)},getPrimaries:function(r){return this.spaces[r].primaries},getTransfer:function(r){if(r==="")return"linear";return this.spaces[r].transfer},getToneMappingMode:function(r){return this.spaces[r].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(r,o=this.workingColorSpace){return r.fromArray(this.spaces[o].luminanceCoefficients)},define:function(r){Object.assign(this.spaces,r)},_getMatrix:function(r,o,c){return r.copy(this.spaces[c].fromXYZ).multiply(this.spaces[o].toXYZ)},_getDrawingBufferColorSpace:function(r){return this.spaces[r].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(r=this.workingColorSpace){return this.spaces[r].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],n=[.2126,.7152,.0722],s=[.3127,.329];return t.define({["srgb-linear"]:{primaries:e,whitePoint:s,transfer:"linear",toXYZ:Bc,fromXYZ:zc,luminanceCoefficients:n,workingColorSpaceConfig:{unpackColorSpace:"srgb"},outputColorSpaceConfig:{drawingBufferColorSpace:"srgb"}},["srgb"]:{primaries:e,whitePoint:s,transfer:"srgb",toXYZ:Bc,fromXYZ:zc,luminanceCoefficients:n,outputColorSpaceConfig:{drawingBufferColorSpace:"srgb"}}}),t}var ne=Yd();function yi(t){return t<.04045?t*.0773993808:Math.pow(t*.9478672986+.0521327014,2.4)}function As(t){return t<.0031308?t*12.92:1.055*Math.pow(t,.41666)-.055}var hs;class Pl{static getDataURL(t,e="image/png"){if(/^data:/i.test(t.src))return t.src;if(typeof HTMLCanvasElement>"u")return t.src;let n;if(t instanceof HTMLCanvasElement)n=t;else{if(hs===void 0)hs=ws("canvas");hs.width=t.width,hs.height=t.height;let s=hs.getContext("2d");if(t instanceof ImageData)s.putImageData(t,0,0);else s.drawImage(t,0,0,t.width,t.height);n=hs}return n.toDataURL(e)}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){let e=ws("canvas");e.width=t.width,e.height=t.height;let n=e.getContext("2d");n.drawImage(t,0,0,t.width,t.height);let s=n.getImageData(0,0,t.width,t.height),r=s.data;for(let o=0;o<r.length;o++)r[o]=yi(r[o]/255)*255;return n.putImageData(s,0,0),e}else if(t.data){let e=t.data.slice(0);for(let n=0;n<e.length;n++)if(e instanceof Uint8Array||e instanceof Uint8ClampedArray)e[n]=Math.floor(yi(e[n]/255)*255);else e[n]=yi(e[n]);return{data:e,width:t.width,height:t.height}}else return Ce("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}}var Zd=0;class nr{constructor(t=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Zd++}),this.uuid=ni(),this.data=t,this.dataReady=!0,this.version=0}getSize(t){let e=this.data;if(typeof HTMLVideoElement<"u"&&e instanceof HTMLVideoElement)t.set(e.videoWidth,e.videoHeight,0);else if(typeof VideoFrame<"u"&&e instanceof VideoFrame)t.set(e.displayWidth,e.displayHeight,0);else if(e!==null)t.set(e.width||0,e.height||0,e.depth||0);else t.set(0,0,0);return t}set needsUpdate(t){if(t===!0)this.version++}toJSON(t){let e=t===void 0||typeof t==="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];let n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let o=0,c=s.length;o<c;o++)if(s[o].isDataTexture)r.push(Ka(s[o].image));else r.push(Ka(s[o]))}else r=Ka(s);n.url=r}if(!e)t.images[this.uuid]=n;return n}}function Ka(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap)return Pl.getDataURL(t);else if(t.data)return{data:Array.from(t.data),width:t.width,height:t.height,type:t.data.constructor.name};else return Ce("Texture: Unable to serialize Texture."),{}}var Jd=0,Qa=new i;class Z extends hi{constructor(t=Z.DEFAULT_IMAGE,e=Z.DEFAULT_MAPPING,n=1001,s=1001,r=1006,o=1008,c=1023,d=1009,p=Z.DEFAULT_ANISOTROPY,g=""){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Jd++}),this.uuid=ni(),this.name="",this.source=new nr(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=o,this.anisotropy=p,this.format=c,this.internalFormat=null,this.type=d,this.offset=new a(0,0),this.repeat=new a(1,1),this.center=new a(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new F,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=g,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=t&&t.depth&&t.depth>1?!0:!1,this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Qa).x}get height(){return this.source.getSize(Qa).y}get depth(){return this.source.getSize(Qa).z}get image(){return this.source.data}set image(t){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.normalized=t.normalized,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.mipmapsAutoUpdate=t.mipmapsAutoUpdate,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.renderTarget=t.renderTarget,this.isRenderTargetTexture=t.isRenderTargetTexture,this.isPMREMTexture=t.isPMREMTexture,this.isArrayTexture=t.isArrayTexture,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}setValues(t){for(let e in t){let n=t[e];if(n===void 0){Ce(`Texture.setValues(): parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){Ce(`Texture.setValues(): property '${e}' does not exist.`);continue}if(s&&n&&(s.isVector2&&n.isVector2))s.copy(n);else if(s&&n&&(s.isVector3&&n.isVector3))s.copy(n);else if(s&&n&&(s.isMatrix3&&n.isMatrix3))s.copy(n);else this[e]=n}}toJSON(t){let e=t===void 0||typeof t==="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};if(Object.keys(this.userData).length>0)n.userData=this.userData;if(!e)t.textures[this.uuid]=n;return n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==300)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case 1e3:t.x=t.x-Math.floor(t.x);break;case 1001:t.x=t.x<0?0:1;break;case 1002:if(Math.abs(Math.floor(t.x)%2)===1)t.x=Math.ceil(t.x)-t.x;else t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case 1e3:t.y=t.y-Math.floor(t.y);break;case 1001:t.y=t.y<0?0:1;break;case 1002:if(Math.abs(Math.floor(t.y)%2)===1)t.y=Math.ceil(t.y)-t.y;else t.y=t.y-Math.floor(t.y);break}if(this.flipY)t.y=1-t.y;return t}set needsUpdate(t){if(t===!0)this.version++,this.source.needsUpdate=!0}set needsPMREMUpdate(t){if(t===!0)this.pmremVersion++}}Z.DEFAULT_IMAGE=null;Z.DEFAULT_MAPPING=300;Z.DEFAULT_ANISOTROPY=1;class B{static{this.prototype.isVector4=!0}constructor(t=0,e=0,n=0,s=1){this.x=t,this.y=e,this.z=n,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,n,s){return this.x=t,this.y=e,this.z=n,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw Error("THREE.Vector4: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw Error("THREE.Vector4: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=this.w,o=t.elements;return this.x=o[0]*e+o[4]*n+o[8]*s+o[12]*r,this.y=o[1]*e+o[5]*n+o[9]*s+o[13]*r,this.z=o[2]*e+o[6]*n+o[10]*s+o[14]*r,this.w=o[3]*e+o[7]*n+o[11]*s+o[15]*r,this}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this.w/=t.w,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){this.w=2*Math.acos(t.w);let e=Math.sqrt(1-t.w*t.w);if(e<1e-4)this.x=1,this.y=0,this.z=0;else this.x=t.x/e,this.y=t.y/e,this.z=t.z/e;return this}setAxisAngleFromRotationMatrix(t){let e,n,s,r,o=.01,c=.1,d=t.elements,p=d[0],g=d[4],x=d[8],y=d[1],v=d[5],S=d[9],A=d[2],L=d[6],b=d[10];if(Math.abs(g-y)<.01&&Math.abs(x-A)<.01&&Math.abs(S-L)<.01){if(Math.abs(g+y)<.1&&Math.abs(x+A)<.1&&Math.abs(S+L)<.1&&Math.abs(p+v+b-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;let O=(p+1)/2,D=(v+1)/2,I=(b+1)/2,k=(g+y)/4,W=(x+A)/4,E=(S+L)/4;if(O>D&&O>I)if(O<.01)n=0,s=.707106781,r=.707106781;else n=Math.sqrt(O),s=k/n,r=W/n;else if(D>I)if(D<.01)n=.707106781,s=0,r=.707106781;else s=Math.sqrt(D),n=k/s,r=E/s;else if(I<.01)n=.707106781,s=.707106781,r=0;else r=Math.sqrt(I),n=W/r,s=E/r;return this.set(n,s,r,e),this}let T=Math.sqrt((L-S)*(L-S)+(x-A)*(x-A)+(y-g)*(y-g));if(Math.abs(T)<.001)T=1;return this.x=(L-S)/T,this.y=(x-A)/T,this.z=(y-g)/T,this.w=Math.acos((p+v+b-1)/2),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=Xe(this.x,t.x,e.x),this.y=Xe(this.y,t.y,e.y),this.z=Xe(this.z,t.z,e.z),this.w=Xe(this.w,t.w,e.w),this}clampScalar(t,e){return this.x=Xe(this.x,t,e),this.y=Xe(this.y,t,e),this.z=Xe(this.z,t,e),this.w=Xe(this.w,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(Xe(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this.w=t.w+(e.w-t.w)*n,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}}class Ll extends hi{constructor(t=1,e=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:1006,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=n.depth,this.scissor=new B(0,0,t,e),this.scissorTest=!1,this.viewport=new B(0,0,t,e),this.textures=[];let s=n.count;for(let r=0;r<s;r++)this.textures[r]=new Z({width:t,height:e,depth:n.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(t={}){let e={minFilter:1006,generateMipmaps:!1,flipY:!1,internalFormat:null};if(t.mapping!==void 0)e.mapping=t.mapping;if(t.wrapS!==void 0)e.wrapS=t.wrapS;if(t.wrapT!==void 0)e.wrapT=t.wrapT;if(t.wrapR!==void 0)e.wrapR=t.wrapR;if(t.magFilter!==void 0)e.magFilter=t.magFilter;if(t.minFilter!==void 0)e.minFilter=t.minFilter;if(t.format!==void 0)e.format=t.format;if(t.type!==void 0)e.type=t.type;if(t.anisotropy!==void 0)e.anisotropy=t.anisotropy;if(t.colorSpace!==void 0)e.colorSpace=t.colorSpace;if(t.flipY!==void 0)e.flipY=t.flipY;if(t.generateMipmaps!==void 0)e.generateMipmaps=t.generateMipmaps;if(t.mipmapsAutoUpdate!==void 0)e.mipmapsAutoUpdate=t.mipmapsAutoUpdate;if(t.internalFormat!==void 0)e.internalFormat=t.internalFormat;for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(e)}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}set depthTexture(t){if(this._depthTexture!==null&&this._depthTexture.renderTarget===this)this._depthTexture.renderTarget=null;if(t!==null&&t.renderTarget===null)t.renderTarget=this;this._depthTexture=t}get depthTexture(){return this._depthTexture}setSize(t,e,n=1){if(this.width!==t||this.height!==e||this.depth!==n){this.width=t,this.height=e,this.depth=n;for(let s=0,r=this.textures.length;s<r;s++)if(this.textures[s].image.width=t,this.textures[s].image.height=e,this.textures[s].image.depth=n,this.textures[s].isData3DTexture!==!0)this.textures[s].isArrayTexture=this.textures[s].image.depth>1;this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let e=0,n=t.textures.length;e<n;e++){this.textures[e]=t.textures[e].clone(),this.textures[e].isRenderTargetTexture=!0,this.textures[e].renderTarget=this;let s=Object.assign({},t.textures[e].image);this.textures[e].source=new nr(s)}if(this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveColorBuffer=t.resolveColorBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,this.storeMultisampledColorBuffer=t.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=t.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=t.storeMultisampledStencilBuffer,t.depthTexture!==null)if(t.depthTexture.renderTarget===t){let e=t.depthTexture.clone();e.renderTarget=null,this.depthTexture=e}else this.depthTexture=t.depthTexture;else this.depthTexture=null;return this.samples=t.samples,this.multiview=t.multiview,this.useArrayDepthTexture=t.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}}class et extends Ll{constructor(t=1,e=1,n={}){super(t,e,n),this.isWebGLRenderTarget=!0}}class ii extends Z{constructor(t=null,e=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=1003,this.minFilter=1003,this.wrapR=1001,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}}class Nl extends Z{constructor(t=null,e=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=1003,this.minFilter=1003,this.wrapR=1001,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}}class u{static{this.prototype.isMatrix4=!0}constructor(t,e,n,s,r,o,c,d,p,g,x,y,v,S,A,L){if(this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0)this.set(t,e,n,s,r,o,c,d,p,g,x,y,v,S,A,L)}set(t,e,n,s,r,o,c,d,p,g,x,y,v,S,A,L){let b=this.elements;return b[0]=t,b[4]=e,b[8]=n,b[12]=s,b[1]=r,b[5]=o,b[9]=c,b[13]=d,b[2]=p,b[6]=g,b[10]=x,b[14]=y,b[3]=v,b[7]=S,b[11]=A,b[15]=L,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new u().fromArray(this.elements)}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],e[9]=n[9],e[10]=n[10],e[11]=n[11],e[12]=n[12],e[13]=n[13],e[14]=n[14],e[15]=n[15],this}copyPosition(t){let e=this.elements,n=t.elements;return e[12]=n[12],e[13]=n[13],e[14]=n[14],this}setFromMatrix3(t){let e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,n){if(this.determinantAffine()===0)return t.set(1,0,0),e.set(0,1,0),n.set(0,0,1),this;return t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this}makeBasis(t,e,n){return this.set(t.x,e.x,n.x,0,t.y,e.y,n.y,0,t.z,e.z,n.z,0,0,0,0,1),this}extractRotation(t){if(t.determinantAffine()===0)return this.identity();let e=this.elements,n=t.elements,s=1/us.setFromMatrixColumn(t,0).length(),r=1/us.setFromMatrixColumn(t,1).length(),o=1/us.setFromMatrixColumn(t,2).length();return e[0]=n[0]*s,e[1]=n[1]*s,e[2]=n[2]*s,e[3]=0,e[4]=n[4]*r,e[5]=n[5]*r,e[6]=n[6]*r,e[7]=0,e[8]=n[8]*o,e[9]=n[9]*o,e[10]=n[10]*o,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){let e=this.elements,{x:n,y:s,z:r}=t,o=Math.cos(n),c=Math.sin(n),d=Math.cos(s),p=Math.sin(s),g=Math.cos(r),x=Math.sin(r);if(t.order==="XYZ"){let y=o*g,v=o*x,S=c*g,A=c*x;e[0]=d*g,e[4]=-d*x,e[8]=p,e[1]=v+S*p,e[5]=y-A*p,e[9]=-c*d,e[2]=A-y*p,e[6]=S+v*p,e[10]=o*d}else if(t.order==="YXZ"){let y=d*g,v=d*x,S=p*g,A=p*x;e[0]=y+A*c,e[4]=S*c-v,e[8]=o*p,e[1]=o*x,e[5]=o*g,e[9]=-c,e[2]=v*c-S,e[6]=A+y*c,e[10]=o*d}else if(t.order==="ZXY"){let y=d*g,v=d*x,S=p*g,A=p*x;e[0]=y-A*c,e[4]=-o*x,e[8]=S+v*c,e[1]=v+S*c,e[5]=o*g,e[9]=A-y*c,e[2]=-o*p,e[6]=c,e[10]=o*d}else if(t.order==="ZYX"){let y=o*g,v=o*x,S=c*g,A=c*x;e[0]=d*g,e[4]=S*p-v,e[8]=y*p+A,e[1]=d*x,e[5]=A*p+y,e[9]=v*p-S,e[2]=-p,e[6]=c*d,e[10]=o*d}else if(t.order==="YZX"){let y=o*d,v=o*p,S=c*d,A=c*p;e[0]=d*g,e[4]=A-y*x,e[8]=S*x+v,e[1]=x,e[5]=o*g,e[9]=-c*g,e[2]=-p*g,e[6]=v*x+S,e[10]=y-A*x}else if(t.order==="XZY"){let y=o*d,v=o*p,S=c*d,A=c*p;e[0]=d*g,e[4]=-x,e[8]=p*g,e[1]=y*x+A,e[5]=o*g,e[9]=v*x-S,e[2]=S*x-v,e[6]=c*g,e[10]=A*x+y}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose($d,t,Kd)}lookAt(t,e,n){let s=this.elements;if(qn.subVectors(t,e),qn.lengthSq()===0)qn.z=1;if(qn.normalize(),bi.crossVectors(n,qn),bi.lengthSq()===0){if(Math.abs(n.z)===1)qn.x+=1e-4;else qn.z+=1e-4;qn.normalize(),bi.crossVectors(n,qn)}return bi.normalize(),Ar.crossVectors(qn,bi),s[0]=bi.x,s[4]=Ar.x,s[8]=qn.x,s[1]=bi.y,s[5]=Ar.y,s[9]=qn.y,s[2]=bi.z,s[6]=Ar.z,s[10]=qn.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,o=n[0],c=n[4],d=n[8],p=n[12],g=n[1],x=n[5],y=n[9],v=n[13],S=n[2],A=n[6],L=n[10],b=n[14],T=n[3],O=n[7],D=n[11],I=n[15],k=s[0],W=s[4],E=s[8],N=s[12],Y=s[1],at=s[5],Q=s[9],gt=s[13],Nt=s[2],q=s[6],Mt=s[10],Et=s[14],pt=s[3],kt=s[7],vt=s[11],It=s[15];return r[0]=o*k+c*Y+d*Nt+p*pt,r[4]=o*W+c*at+d*q+p*kt,r[8]=o*E+c*Q+d*Mt+p*vt,r[12]=o*N+c*gt+d*Et+p*It,r[1]=g*k+x*Y+y*Nt+v*pt,r[5]=g*W+x*at+y*q+v*kt,r[9]=g*E+x*Q+y*Mt+v*vt,r[13]=g*N+x*gt+y*Et+v*It,r[2]=S*k+A*Y+L*Nt+b*pt,r[6]=S*W+A*at+L*q+b*kt,r[10]=S*E+A*Q+L*Mt+b*vt,r[14]=S*N+A*gt+L*Et+b*It,r[3]=T*k+O*Y+D*Nt+I*pt,r[7]=T*W+O*at+D*q+I*kt,r[11]=T*E+O*Q+D*Mt+I*vt,r[15]=T*N+O*gt+D*Et+I*It,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[12],o=t[1],c=t[5],d=t[9],p=t[13],g=t[2],x=t[6],y=t[10],v=t[14],S=t[3],A=t[7],L=t[11],b=t[15],T=d*v-p*y,O=c*v-p*x,D=c*y-d*x,I=o*v-p*g,k=o*y-d*g,W=o*x-c*g;return e*(A*T-L*O+b*D)-n*(S*T-L*I+b*k)+s*(S*O-A*I+b*W)-r*(S*D-A*k+L*W)}determinantAffine(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[1],o=t[5],c=t[9],d=t[2],p=t[6],g=t[10];return e*(o*g-c*p)-n*(r*g-c*d)+s*(r*p-o*d)}transpose(){let t=this.elements,e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,n){let s=this.elements;if(t.isVector3)s[12]=t.x,s[13]=t.y,s[14]=t.z;else s[12]=t,s[13]=e,s[14]=n;return this}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],o=t[4],c=t[5],d=t[6],p=t[7],g=t[8],x=t[9],y=t[10],v=t[11],S=t[12],A=t[13],L=t[14],b=t[15],T=e*c-n*o,O=e*d-s*o,D=e*p-r*o,I=n*d-s*c,k=n*p-r*c,W=s*p-r*d,E=g*A-x*S,N=g*L-y*S,Y=g*b-v*S,at=x*L-y*A,Q=x*b-v*A,gt=y*b-v*L,Nt=T*gt-O*Q+D*at+I*Y-k*N+W*E;if(Nt===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let q=1/Nt;return t[0]=(c*gt-d*Q+p*at)*q,t[1]=(s*Q-n*gt-r*at)*q,t[2]=(A*W-L*k+b*I)*q,t[3]=(y*k-x*W-v*I)*q,t[4]=(d*Y-o*gt-p*N)*q,t[5]=(e*gt-s*Y+r*N)*q,t[6]=(L*D-S*W-b*O)*q,t[7]=(g*W-y*D+v*O)*q,t[8]=(o*Q-c*Y+p*E)*q,t[9]=(n*Y-e*Q-r*E)*q,t[10]=(S*k-A*D+b*T)*q,t[11]=(x*D-g*k-v*T)*q,t[12]=(c*N-o*at-d*E)*q,t[13]=(e*at-n*N+s*E)*q,t[14]=(A*O-S*I-L*T)*q,t[15]=(g*I-x*O+y*T)*q,this}scale(t){let e=this.elements,{x:n,y:s,z:r}=t;return e[0]*=n,e[4]*=s,e[8]*=r,e[1]*=n,e[5]*=s,e[9]*=r,e[2]*=n,e[6]*=s,e[10]*=r,e[3]*=n,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){let t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],n=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,n,s))}makeTranslation(t,e,n){if(t.isVector3)this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1);else this.set(1,0,0,t,0,1,0,e,0,0,1,n,0,0,0,1);return this}makeRotationX(t){let e=Math.cos(t),n=Math.sin(t);return this.set(1,0,0,0,0,e,-n,0,0,n,e,0,0,0,0,1),this}makeRotationY(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,0,n,0,0,1,0,0,-n,0,e,0,0,0,0,1),this}makeRotationZ(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,0,n,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){let n=Math.cos(e),s=Math.sin(e),r=1-n,{x:o,y:c,z:d}=t,p=r*o,g=r*c;return this.set(p*o+n,p*c-s*d,p*d+s*c,0,p*c+s*d,g*c+n,g*d-s*o,0,p*d-s*c,g*d+s*o,r*d*d+n,0,0,0,0,1),this}makeScale(t,e,n){return this.set(t,0,0,0,0,e,0,0,0,0,n,0,0,0,0,1),this}makeShear(t,e,n,s,r,o){return this.set(1,n,r,0,t,1,o,0,e,s,1,0,0,0,0,1),this}compose(t,e,n){let s=this.elements,{_x:r,_y:o,_z:c,_w:d}=e,p=r+r,g=o+o,x=c+c,y=r*p,v=r*g,S=r*x,A=o*g,L=o*x,b=c*x,T=d*p,O=d*g,D=d*x,{x:I,y:k,z:W}=n;return s[0]=(1-(A+b))*I,s[1]=(v+D)*I,s[2]=(S-O)*I,s[3]=0,s[4]=(v-D)*k,s[5]=(1-(y+b))*k,s[6]=(L+T)*k,s[7]=0,s[8]=(S+O)*W,s[9]=(L-T)*W,s[10]=(1-(y+A))*W,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,n){let s=this.elements;t.x=s[12],t.y=s[13],t.z=s[14];let r=this.determinantAffine();if(r===0)return n.set(1,1,1),e.identity(),this;let o=us.set(s[0],s[1],s[2]).length(),c=us.set(s[4],s[5],s[6]).length(),d=us.set(s[8],s[9],s[10]).length();if(r<0)o=-o;jn.copy(this);let p=1/o,g=1/c,x=1/d;return jn.elements[0]*=p,jn.elements[1]*=p,jn.elements[2]*=p,jn.elements[4]*=g,jn.elements[5]*=g,jn.elements[6]*=g,jn.elements[8]*=x,jn.elements[9]*=x,jn.elements[10]*=x,e.setFromRotationMatrix(jn),n.x=o,n.y=c,n.z=d,this}makePerspective(t,e,n,s,r,o,c=2e3,d=!1){let p=this.elements,g=2*r/(e-t),x=2*r/(n-s),y=(e+t)/(e-t),v=(n+s)/(n-s),S,A;if(d)S=r/(o-r),A=o*r/(o-r);else if(c===2e3)S=-(o+r)/(o-r),A=-2*o*r/(o-r);else if(c===2001)S=-o/(o-r),A=-o*r/(o-r);else throw Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+c);return p[0]=g,p[4]=0,p[8]=y,p[12]=0,p[1]=0,p[5]=x,p[9]=v,p[13]=0,p[2]=0,p[6]=0,p[10]=S,p[14]=A,p[3]=0,p[7]=0,p[11]=-1,p[15]=0,this}makeOrthographic(t,e,n,s,r,o,c=2e3,d=!1){let p=this.elements,g=2/(e-t),x=2/(n-s),y=-(e+t)/(e-t),v=-(n+s)/(n-s),S,A;if(d)S=1/(o-r),A=o/(o-r);else if(c===2e3)S=-2/(o-r),A=-(o+r)/(o-r);else if(c===2001)S=-1/(o-r),A=-r/(o-r);else throw Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+c);return p[0]=g,p[4]=0,p[8]=0,p[12]=y,p[1]=0,p[5]=x,p[9]=0,p[13]=v,p[2]=0,p[6]=0,p[10]=S,p[14]=A,p[3]=0,p[7]=0,p[11]=0,p[15]=1,this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<16;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<16;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t[e+9]=n[9],t[e+10]=n[10],t[e+11]=n[11],t[e+12]=n[12],t[e+13]=n[13],t[e+14]=n[14],t[e+15]=n[15],t}}var us=new i,jn=new u,$d=new i(0,0,0),Kd=new i(1,1,1),bi=new i,Ar=new i,qn=new i,Gc=new u,kc=new we;class Bt{constructor(t=0,e=0,n=0,s=Bt.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=n,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,n,s=this._order){return this._x=t,this._y=e,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,n=!0){let s=t.elements,r=s[0],o=s[4],c=s[8],d=s[1],p=s[5],g=s[9],x=s[2],y=s[6],v=s[10];switch(e){case"XYZ":if(this._y=Math.asin(Xe(c,-1,1)),Math.abs(c)<.9999999)this._x=Math.atan2(-g,v),this._z=Math.atan2(-o,r);else this._x=Math.atan2(y,p),this._z=0;break;case"YXZ":if(this._x=Math.asin(-Xe(g,-1,1)),Math.abs(g)<.9999999)this._y=Math.atan2(c,v),this._z=Math.atan2(d,p);else this._y=Math.atan2(-x,r),this._z=0;break;case"ZXY":if(this._x=Math.asin(Xe(y,-1,1)),Math.abs(y)<.9999999)this._y=Math.atan2(-x,v),this._z=Math.atan2(-o,p);else this._y=0,this._z=Math.atan2(d,r);break;case"ZYX":if(this._y=Math.asin(-Xe(x,-1,1)),Math.abs(x)<.9999999)this._x=Math.atan2(y,v),this._z=Math.atan2(d,r);else this._x=0,this._z=Math.atan2(-o,p);break;case"YZX":if(this._z=Math.asin(Xe(d,-1,1)),Math.abs(d)<.9999999)this._x=Math.atan2(-g,p),this._y=Math.atan2(-x,r);else this._x=0,this._y=Math.atan2(c,v);break;case"XZY":if(this._z=Math.asin(-Xe(o,-1,1)),Math.abs(o)<.9999999)this._x=Math.atan2(y,p),this._y=Math.atan2(c,r);else this._x=Math.atan2(-g,v),this._y=0;break;default:Ce("Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}if(this._order=e,n===!0)this._onChangeCallback();return this}setFromQuaternion(t,e,n){return Gc.makeRotationFromQuaternion(t),this.setFromRotationMatrix(Gc,e,n)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return kc.setFromEuler(this),this.setFromQuaternion(kc,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){if(this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0)this._order=t[3];return this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}}Bt.DEFAULT_ORDER="XYZ";class ir{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}}var Qd=0,Hc=new i,ds=new we,pi=new u,wr=new i,Us=new i,jd=new i,tf=new we,Wc=new i(1,0,0),Vc=new i(0,1,0),Xc=new i(0,0,1),qc={type:"added"},ef={type:"removed"},fs={type:"childadded",child:null},ja={type:"childremoved",child:null};class he extends hi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Qd++}),this.uuid=ni(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=he.DEFAULT_UP.clone();let t=new i,e=new Bt,n=new we,s=new i(1,1,1);function r(){n.setFromEuler(e,!1)}function o(){e.setFromQuaternion(n,void 0,!1)}e._onChange(r),n._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new u},normalMatrix:{value:new F}}),this.matrix=new u,this.matrixWorld=new u,this.matrixAutoUpdate=he.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=he.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new ir,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){if(this.matrixAutoUpdate)this.updateMatrix();if(this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null)this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return ds.setFromAxisAngle(t,e),this.quaternion.multiply(ds),this}rotateOnWorldAxis(t,e){return ds.setFromAxisAngle(t,e),this.quaternion.premultiply(ds),this}rotateX(t){return this.rotateOnAxis(Wc,t)}rotateY(t){return this.rotateOnAxis(Vc,t)}rotateZ(t){return this.rotateOnAxis(Xc,t)}translateOnAxis(t,e){return Hc.copy(t).applyQuaternion(this.quaternion),this.position.add(Hc.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(Wc,t)}translateY(t){return this.translateOnAxis(Vc,t)}translateZ(t){return this.translateOnAxis(Xc,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(pi.copy(this.matrixWorld).invert())}lookAt(t,e,n){if(t.isVector3)wr.copy(t);else wr.set(t,e,n);let s=this.parent;if(this.updateWorldMatrix(!0,!1),Us.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight)pi.lookAt(Us,wr,this.up);else pi.lookAt(wr,Us,this.up);if(this.quaternion.setFromRotationMatrix(pi),s)pi.extractRotation(s.matrixWorld),ds.setFromRotationMatrix(pi),this.quaternion.premultiply(ds.invert())}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}if(t===this)return Ve("Object3D.add: object can't be added as a child of itself.",t),this;if(t&&t.isObject3D)t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(qc),fs.child=t,this.dispatchEvent(fs),fs.child=null;else Ve("Object3D.add: object not an instance of THREE.Object3D.",t);return this}remove(t){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let e=this.children.indexOf(t);if(e!==-1)t.parent=null,this.children.splice(e,1),t.dispatchEvent(ef),ja.child=t,this.dispatchEvent(ja),ja.child=null;return this}removeFromParent(){let t=this.parent;if(t!==null)t.remove(this);return this}clear(){return this.remove(...this.children)}attach(t){if(this.updateWorldMatrix(!0,!1),pi.copy(this.matrixWorld).invert(),t.parent!==null)t.parent.updateWorldMatrix(!0,!1),pi.multiply(t.parent.matrixWorld);return t.applyMatrix4(pi),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(qc),fs.child=t,this.dispatchEvent(fs),fs.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let n=0,s=this.children.length;n<s;n++){let o=this.children[n].getObjectByProperty(t,e);if(o!==void 0)return o}return}getObjectsByProperty(t,e,n=[]){if(this[t]===e)n.push(this);let s=this.children;for(let r=0,o=s.length;r<o;r++)s[r].getObjectsByProperty(t,e,n);return n}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Us,t,jd),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(Us,tf,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);let e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(t){t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverseVisible(t)}traverseAncestors(t){let e=this.parent;if(e!==null)t(e),e.traverseAncestors(t)}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let t=this.pivot;if(t!==null){let{x:e,y:n,z:s}=t,r=this.matrix.elements;r[12]+=e-r[0]*e-r[4]*n-r[8]*s,r[13]+=n-r[1]*e-r[5]*n-r[9]*s,r[14]+=s-r[2]*e-r[6]*n-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){if(this.matrixAutoUpdate)this.updateMatrix();if(this.matrixWorldNeedsUpdate||t){if(this.matrixWorldAutoUpdate===!0)if(this.parent===null)this.matrixWorld.copy(this.matrix);else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);this.matrixWorldNeedsUpdate=!1,t=!0}let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].updateMatrixWorld(t)}updateWorldMatrix(t,e,n=!1){let s=this.parent;if(t===!0&&s!==null)s.updateWorldMatrix(!0,!1);if(this.matrixAutoUpdate)this.updateMatrix();if(this.matrixWorldNeedsUpdate||n){if(this.matrixWorldAutoUpdate===!0)if(this.parent===null)this.matrixWorld.copy(this.matrix);else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);this.matrixWorldNeedsUpdate=!1,n=!0}if(e===!0){let r=this.children;for(let o=0,c=r.length;o<c;o++)r[o].updateWorldMatrix(!1,!0,n)}}toJSON(t){let e=t===void 0||typeof t==="string",n={};if(e)t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"};let s={};if(s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0)s.userData=this.userData;if(s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null)s.pivot=this.pivot.toArray();if(this.morphTargetDictionary!==void 0)s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary);if(this.morphTargetInfluences!==void 0)s.morphTargetInfluences=this.morphTargetInfluences.slice();if(this.isInstancedMesh){if(s.type="InstancedMesh",s.count=this.count,s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null)s.instanceColor=this.instanceColor.toJSON()}if(this.isBatchedMesh){if(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map((c)=>({...c,boundingBox:c.boundingBox?c.boundingBox.toJSON():void 0,boundingSphere:c.boundingSphere?c.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map((c)=>({...c})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(t),s.indirectTexture=this._indirectTexture.toJSON(t),this._colorsTexture!==null)s.colorsTexture=this._colorsTexture.toJSON(t);if(this.boundingSphere!==null)s.boundingSphere=this.boundingSphere.toJSON();if(this.boundingBox!==null)s.boundingBox=this.boundingBox.toJSON()}function r(c,d){if(c[d.uuid]===void 0)c[d.uuid]=d.toJSON(t);return d.uuid}if(this.isScene){if(this.background){if(this.background.isColor)s.background=this.background.toJSON();else if(this.background.isTexture)s.background=this.background.toJSON(t).uuid}if(this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0)s.environment=this.environment.toJSON(t).uuid}else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);let c=this.geometry.parameters;if(c!==void 0&&c.shapes!==void 0){let d=c.shapes;if(Array.isArray(d))for(let p=0,g=d.length;p<g;p++){let x=d[p];r(t.shapes,x)}else r(t.shapes,d)}}if(this.isSkinnedMesh){if(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0)r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid}if(this.material!==void 0)if(Array.isArray(this.material)){let c=[];for(let d=0,p=this.material.length;d<p;d++)c.push(r(t.materials,this.material[d]));s.material=c}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let c=0;c<this.children.length;c++)s.children.push(this.children[c].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let c=0;c<this.animations.length;c++){let d=this.animations[c];s.animations.push(r(t.animations,d))}}if(e){let c=o(t.geometries),d=o(t.materials),p=o(t.textures),g=o(t.images),x=o(t.shapes),y=o(t.skeletons),v=o(t.animations),S=o(t.nodes);if(c.length>0)n.geometries=c;if(d.length>0)n.materials=d;if(p.length>0)n.textures=p;if(g.length>0)n.images=g;if(x.length>0)n.shapes=x;if(y.length>0)n.skeletons=y;if(v.length>0)n.animations=v;if(S.length>0)n.nodes=S}return n.object=s,n;function o(c){let d=[];for(let p in c){let g=c[p];delete g.metadata,d.push(g)}return d}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.pivot=t.pivot!==null?t.pivot.clone():null,this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.static=t.static,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let n=0;n<t.children.length;n++){let s=t.children[n];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}}he.DEFAULT_UP=new i(0,1,0);he.DEFAULT_MATRIX_AUTO_UPDATE=!0;he.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;class M extends he{constructor(){super(),this.isGroup=!0,this.type="Group"}}var nf={type:"move"};class gr{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){if(this._hand===null)this._hand=new M,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1};return this._hand}getTargetRaySpace(){if(this._targetRay===null)this._targetRay=new M,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new i,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new i;return this._targetRay}getGripSpace(){if(this._grip===null)this._grip=new M,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new i,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new i,this._grip.eventsEnabled=!1;return this._grip}dispatchEvent(t){if(this._targetRay!==null)this._targetRay.dispatchEvent(t);if(this._grip!==null)this._grip.dispatchEvent(t);if(this._hand!==null)this._hand.dispatchEvent(t);return this}connect(t){if(t&&t.hand){let e=this._hand;if(e)for(let n of t.hand.values())this._getHandJoint(e,n)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){if(this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null)this._targetRay.visible=!1;if(this._grip!==null)this._grip.visible=!1;if(this._hand!==null)this._hand.visible=!1;return this}update(t,e,n){let s=null,r=null,o=null,c=this._targetRay,d=this._grip,p=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(p&&t.hand){o=!0;for(let A of t.hand.values()){let L=e.getJointPose(A,n),b=this._getHandJoint(p,A);if(L!==null)b.matrix.fromArray(L.transform.matrix),b.matrix.decompose(b.position,b.quaternion,b.scale),b.matrixWorldNeedsUpdate=!0,b.jointRadius=L.radius;b.visible=L!==null}let g=p.joints["index-finger-tip"],x=p.joints["thumb-tip"],y=g.position.distanceTo(x.position),v=.02,S=.005;if(p.inputState.pinching&&y>v+S)p.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this});else if(!p.inputState.pinching&&y<=v-S)p.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this})}else if(d!==null&&t.gripSpace){if(r=e.getPose(t.gripSpace,n),r!==null){if(d.matrix.fromArray(r.transform.matrix),d.matrix.decompose(d.position,d.quaternion,d.scale),d.matrixWorldNeedsUpdate=!0,r.linearVelocity)d.hasLinearVelocity=!0,d.linearVelocity.copy(r.linearVelocity);else d.hasLinearVelocity=!1;if(r.angularVelocity)d.hasAngularVelocity=!0,d.angularVelocity.copy(r.angularVelocity);else d.hasAngularVelocity=!1;if(d.eventsEnabled)d.dispatchEvent({type:"gripUpdated",data:t,target:this})}}if(c!==null){if(s=e.getPose(t.targetRaySpace,n),s===null&&r!==null)s=r;if(s!==null){if(c.matrix.fromArray(s.transform.matrix),c.matrix.decompose(c.position,c.quaternion,c.scale),c.matrixWorldNeedsUpdate=!0,s.linearVelocity)c.hasLinearVelocity=!0,c.linearVelocity.copy(s.linearVelocity);else c.hasLinearVelocity=!1;if(s.angularVelocity)c.hasAngularVelocity=!0,c.angularVelocity.copy(s.angularVelocity);else c.hasAngularVelocity=!1;this.dispatchEvent(nf)}}}if(c!==null)c.visible=s!==null;if(d!==null)d.visible=r!==null;if(p!==null)p.visible=o!==null;return this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){let n=new M;n.matrixAutoUpdate=!1,n.visible=!1,t.joints[e.jointName]=n,t.add(n)}return t.joints[e.jointName]}}var Mu={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Ti={h:0,s:0,l:0},Rr={h:0,s:0,l:0};function to(t,e,n){if(n<0)n+=1;if(n>1)n-=1;if(n<.16666666666666666)return t+(e-t)*6*n;if(n<.5)return e;if(n<.6666666666666666)return t+(e-t)*6*(.6666666666666666-n);return t}class f{constructor(t,e,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,n)}set(t,e,n){if(e===void 0&&n===void 0){let s=t;if(s&&s.isColor)this.copy(s);else if(typeof s==="number")this.setHex(s);else if(typeof s==="string")this.setStyle(s)}else this.setRGB(t,e,n);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e="srgb"){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,ne.colorSpaceToWorking(this,e),this}setRGB(t,e,n,s=ne.workingColorSpace){return this.r=t,this.g=e,this.b=n,ne.colorSpaceToWorking(this,s),this}setHSL(t,e,n,s=ne.workingColorSpace){if(t=wl(t,1),e=Xe(e,0,1),n=Xe(n,0,1),e===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+e):n+e-n*e,o=2*n-r;this.r=to(o,r,t+.3333333333333333),this.g=to(o,r,t),this.b=to(o,r,t-.3333333333333333)}return ne.colorSpaceToWorking(this,s),this}setStyle(t,e="srgb"){function n(r){if(r===void 0)return;if(parseFloat(r)<1)Ce("Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r,o=s[1],c=s[2];switch(o){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(c))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(c))return n(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,e);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(c))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:Ce("Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){let r=s[1],o=r.length;if(o===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);else if(o===6)return this.setHex(parseInt(r,16),e);else Ce("Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e="srgb"){let n=Mu[t.toLowerCase()];if(n!==void 0)this.setHex(n,e);else Ce("Color: Unknown color "+t);return this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=yi(t.r),this.g=yi(t.g),this.b=yi(t.b),this}copyLinearToSRGB(t){return this.r=As(t.r),this.g=As(t.g),this.b=As(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t="srgb"){return ne.workingToColorSpace(Gn.copy(this),t),Math.round(Xe(Gn.r*255,0,255))*65536+Math.round(Xe(Gn.g*255,0,255))*256+Math.round(Xe(Gn.b*255,0,255))}getHexString(t="srgb"){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=ne.workingColorSpace){ne.workingToColorSpace(Gn.copy(this),e);let{r:n,g:s,b:r}=Gn,o=Math.max(n,s,r),c=Math.min(n,s,r),d,p,g=(c+o)/2;if(c===o)d=0,p=0;else{let x=o-c;switch(p=g<=.5?x/(o+c):x/(2-o-c),o){case n:d=(s-r)/x+(s<r?6:0);break;case s:d=(r-n)/x+2;break;case r:d=(n-s)/x+4;break}d/=6}return t.h=d,t.s=p,t.l=g,t}getRGB(t,e=ne.workingColorSpace){return ne.workingToColorSpace(Gn.copy(this),e),t.r=Gn.r,t.g=Gn.g,t.b=Gn.b,t}getStyle(t="srgb"){ne.workingToColorSpace(Gn.copy(this),t);let{r:e,g:n,b:s}=Gn;if(t!=="srgb")return`color(${t} ${e.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`;return`rgb(${Math.round(e*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(t,e,n){return this.getHSL(Ti),this.setHSL(Ti.h+t,Ti.s+e,Ti.l+n)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,n){return this.r=t.r+(e.r-t.r)*n,this.g=t.g+(e.g-t.g)*n,this.b=t.b+(e.b-t.b)*n,this}lerpHSL(t,e){this.getHSL(Ti),t.getHSL(Rr);let n=qs(Ti.h,Rr.h,e),s=qs(Ti.s,Rr.s,e),r=qs(Ti.l,Rr.l,e);return this.setHSL(n,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){let e=this.r,n=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*n+r[6]*s,this.g=r[1]*e+r[4]*n+r[7]*s,this.b=r[2]*e+r[5]*n+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}}var Gn=new f;f.NAMES=Mu;class ba{constructor(t,e=25e-5){this.isFogExp2=!0,this.name="",this.color=new f(t),this.density=e}clone(){return new ba(this.color,this.density)}toJSON(){return{type:"FogExp2",name:this.name,color:this.color.getHex(),density:this.density}}}class Ye extends he{constructor(){if(super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new Bt,this.environmentIntensity=1,this.environmentRotation=new Bt,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u")__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),this.background=t.background!==null?t.background.clone():null,this.environment=t.environment!==null?t.environment.clone():null,this.fog=t.fog!==null?t.fog.clone():null,this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),this.overrideMaterial=t.overrideMaterial!==null?t.overrideMaterial.clone():null,this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){let e=super.toJSON(t);if(this.fog!==null)e.object.fog=this.fog.toJSON();return e.object.backgroundBlurriness=this.backgroundBlurriness,e.object.backgroundIntensity=this.backgroundIntensity,e.object.backgroundRotation=this.backgroundRotation.toArray(),e.object.environmentIntensity=this.environmentIntensity,e.object.environmentRotation=this.environmentRotation.toArray(),e}}var ti=new i,mi=new i,no=new i,gi=new i,ps=new i,ms=new i,Yc=new i,io=new i,so=new i,ro=new i,ao=new B,oo=new B,lo=new B;class tt{constructor(t=new i,e=new i,n=new i){this.a=t,this.b=e,this.c=n}static getNormal(t,e,n,s){s.subVectors(n,e),ti.subVectors(t,e),s.cross(ti);let r=s.lengthSq();if(r>0)return s.multiplyScalar(1/Math.sqrt(r));return s.set(0,0,0)}static getBarycoord(t,e,n,s,r){ti.subVectors(s,e),mi.subVectors(n,e),no.subVectors(t,e);let o=ti.dot(ti),c=ti.dot(mi),d=ti.dot(no),p=mi.dot(mi),g=mi.dot(no),x=o*p-c*c;if(x===0)return r.set(0,0,0),null;let y=1/x,v=(p*d-c*g)*y,S=(o*g-c*d)*y;return r.set(1-v-S,S,v)}static containsPoint(t,e,n,s){if(this.getBarycoord(t,e,n,s,gi)===null)return!1;return gi.x>=0&&gi.y>=0&&gi.x+gi.y<=1}static getInterpolation(t,e,n,s,r,o,c,d){if(this.getBarycoord(t,e,n,s,gi)===null){if(d.x=0,d.y=0,"z"in d)d.z=0;if("w"in d)d.w=0;return null}return d.setScalar(0),d.addScaledVector(r,gi.x),d.addScaledVector(o,gi.y),d.addScaledVector(c,gi.z),d}static getInterpolatedAttribute(t,e,n,s,r,o){return ao.setScalar(0),oo.setScalar(0),lo.setScalar(0),ao.fromBufferAttribute(t,e),oo.fromBufferAttribute(t,n),lo.fromBufferAttribute(t,s),o.setScalar(0),o.addScaledVector(ao,r.x),o.addScaledVector(oo,r.y),o.addScaledVector(lo,r.z),o}static isFrontFacing(t,e,n,s){return ti.subVectors(n,e),mi.subVectors(t,e),ti.cross(mi).dot(s)<0}set(t,e,n){return this.a.copy(t),this.b.copy(e),this.c.copy(n),this}setFromPointsAndIndices(t,e,n,s){return this.a.copy(t[e]),this.b.copy(t[n]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,n,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,n),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return ti.subVectors(this.c,this.b),mi.subVectors(this.a,this.b),ti.cross(mi).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(.3333333333333333)}getNormal(t){return tt.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return tt.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,n,s,r){return tt.getInterpolation(t,this.a,this.b,this.c,e,n,s,r)}containsPoint(t){return tt.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return tt.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){let n=this.a,s=this.b,r=this.c,o,c;ps.subVectors(s,n),ms.subVectors(r,n),io.subVectors(t,n);let d=ps.dot(io),p=ms.dot(io);if(d<=0&&p<=0)return e.copy(n);so.subVectors(t,s);let g=ps.dot(so),x=ms.dot(so);if(g>=0&&x<=g)return e.copy(s);let y=d*x-g*p;if(y<=0&&d>=0&&g<=0&&d-g>0)return o=d/(d-g),e.copy(n).addScaledVector(ps,o);ro.subVectors(t,r);let v=ps.dot(ro),S=ms.dot(ro);if(S>=0&&v<=S)return e.copy(r);let A=v*p-d*S;if(A<=0&&p>=0&&S<=0)return c=p/(p-S),e.copy(n).addScaledVector(ms,c);let L=g*S-v*x;if(L<=0&&x-g>=0&&v-S>=0)return Yc.subVectors(r,s),c=(x-g)/(x-g+(v-S)),e.copy(s).addScaledVector(Yc,c);let b=1/(L+A+y);return o=A*b,c=y*b,e.copy(n).addScaledVector(ps,o).addScaledVector(ms,c)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}}class w{constructor(t=new i(1/0,1/0,1/0),e=new i(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e+=3)this.expandByPoint(ei.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,n=t.count;e<n;e++)this.expandByPoint(ei.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let n=ei.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(n),this.max.copy(t).add(n),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);let n=t.geometry;if(n!==void 0){let r=n.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0&&t.isBatchedMesh!==!0)for(let o=0,c=r.count;o<c;o++){if(t.isMesh===!0)t.getVertexPosition(o,ei);else ei.fromBufferAttribute(r,o);ei.applyMatrix4(t.matrixWorld),this.expandByPoint(ei)}else{if(t.boundingBox!==void 0){if(t.boundingBox===null)t.computeBoundingBox();Cr.copy(t.boundingBox)}else{if(n.boundingBox===null)n.computeBoundingBox();Cr.copy(n.boundingBox)}Cr.applyMatrix4(t.matrixWorld),this.union(Cr)}}let s=t.children;for(let r=0,o=s.length;r<o;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return t.x>=this.min.x&&t.x<=this.max.x&&t.y>=this.min.y&&t.y<=this.max.y&&t.z>=this.min.z&&t.z<=this.max.z}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return t.max.x>=this.min.x&&t.min.x<=this.max.x&&t.max.y>=this.min.y&&t.min.y<=this.max.y&&t.max.z>=this.min.z&&t.min.z<=this.max.z}intersectsSphere(t){return this.clampPoint(t.center,ei),ei.distanceToSquared(t.center)<=t.radius*t.radius}intersectsPlane(t){let e,n;if(t.normal.x>0)e=t.normal.x*this.min.x,n=t.normal.x*this.max.x;else e=t.normal.x*this.max.x,n=t.normal.x*this.min.x;if(t.normal.y>0)e+=t.normal.y*this.min.y,n+=t.normal.y*this.max.y;else e+=t.normal.y*this.max.y,n+=t.normal.y*this.min.y;if(t.normal.z>0)e+=t.normal.z*this.min.z,n+=t.normal.z*this.max.z;else e+=t.normal.z*this.max.z,n+=t.normal.z*this.min.z;return e<=-t.constant&&n>=-t.constant}intersectsTriangle(t){if(this.isEmpty())return!1;this.getCenter(Fs),Ir.subVectors(this.max,Fs),gs.subVectors(t.a,Fs),_s.subVectors(t.b,Fs),xs.subVectors(t.c,Fs),Ei.subVectors(_s,gs),wi.subVectors(xs,_s),Vi.subVectors(gs,xs);let e=[0,-Ei.z,Ei.y,0,-wi.z,wi.y,0,-Vi.z,Vi.y,Ei.z,0,-Ei.x,wi.z,0,-wi.x,Vi.z,0,-Vi.x,-Ei.y,Ei.x,0,-wi.y,wi.x,0,-Vi.y,Vi.x,0];if(!co(e,gs,_s,xs,Ir))return!1;if(e=[1,0,0,0,1,0,0,0,1],!co(e,gs,_s,xs,Ir))return!1;return Pr.crossVectors(Ei,wi),e=[Pr.x,Pr.y,Pr.z],co(e,gs,_s,xs,Ir)}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,ei).distanceTo(t)}getBoundingSphere(t){if(this.isEmpty())t.makeEmpty();else this.getCenter(t.center),t.radius=this.getSize(ei).length()*.5;return t}intersect(t){if(this.min.max(t.min),this.max.min(t.max),this.isEmpty())this.makeEmpty();return this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){if(this.isEmpty())return this;return _i[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),_i[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),_i[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),_i[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),_i[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),_i[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),_i[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),_i[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(_i),this}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(t){return this.min.fromArray(t.min),this.max.fromArray(t.max),this}}var _i=[new i,new i,new i,new i,new i,new i,new i,new i],ei=new i,Cr=new w,gs=new i,_s=new i,xs=new i,Ei=new i,wi=new i,Vi=new i,Fs=new i,Ir=new i,Pr=new i,Xi=new i;function co(t,e,n,s,r){for(let o=0,c=t.length-3;o<=c;o+=3){Xi.fromArray(t,o);let d=r.x*Math.abs(Xi.x)+r.y*Math.abs(Xi.y)+r.z*Math.abs(Xi.z),p=e.dot(Xi),g=n.dot(Xi),x=s.dot(Xi);if(Math.max(-Math.max(p,g,x),Math.min(p,g,x))>d)return!1}return!0}var Tn=new i,Lr=new a,sf=0;class m extends hi{constructor(t,e,n=!1){if(super(),Array.isArray(t))throw TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:sf++}),this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=n,this.usage=35044,this.updateRanges=[],this.gpuType=1015,this.version=0,this._normalizationScale=t!==void 0?Ia(t):void 0}onUploadCallback(){}set needsUpdate(t){if(t===!0)this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this._normalizationScale=t._normalizationScale,this}copyAt(t,e,n){t*=this.itemSize,n*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[n+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,n=this.count;e<n;e++)Lr.fromBufferAttribute(this,e),Lr.applyMatrix3(t),this.setXY(e,Lr.x,Lr.y);else if(this.itemSize===3)for(let e=0,n=this.count;e<n;e++)Tn.fromBufferAttribute(this,e),Tn.applyMatrix3(t),this.setXYZ(e,Tn.x,Tn.y,Tn.z);return this}applyMatrix4(t){for(let e=0,n=this.count;e<n;e++)Tn.fromBufferAttribute(this,e),Tn.applyMatrix4(t),this.setXYZ(e,Tn.x,Tn.y,Tn.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)Tn.fromBufferAttribute(this,e),Tn.applyNormalMatrix(t),this.setXYZ(e,Tn.x,Tn.y,Tn.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)Tn.fromBufferAttribute(this,e),Tn.transformDirection(t),this.setXYZ(e,Tn.x,Tn.y,Tn.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let n=this.array[t*this.itemSize+e];if(this.normalized)n=this._denormalize(n);return n}setComponent(t,e,n){if(this.normalized)n=this._normalize(n);return this.array[t*this.itemSize+e]=n,this}getX(t){let e=this.array[t*this.itemSize];if(this.normalized)e=this._denormalize(e);return e}setX(t,e){if(this.normalized)e=this._normalize(e);return this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];if(this.normalized)e=this._denormalize(e);return e}setY(t,e){if(this.normalized)e=this._normalize(e);return this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];if(this.normalized)e=this._denormalize(e);return e}setZ(t,e){if(this.normalized)e=this._normalize(e);return this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];if(this.normalized)e=this._denormalize(e);return e}setW(t,e){if(this.normalized)e=this._normalize(e);return this.array[t*this.itemSize+3]=e,this}setXY(t,e,n){if(t*=this.itemSize,this.normalized)e=this._normalize(e),n=this._normalize(n);return this.array[t+0]=e,this.array[t+1]=n,this}setXYZ(t,e,n,s){if(t*=this.itemSize,this.normalized)e=this._normalize(e),n=this._normalize(n),s=this._normalize(s);return this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this}setXYZW(t,e,n,s,r){if(t*=this.itemSize,this.normalized)e=this._normalize(e),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r);return this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return t.name=this.name,t.usage=this.usage,t.gpuType=this.gpuType,t}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(t){let e=this._normalizationScale;return e!==void 0?Math.max(t/e,-1):Cl(t,this.array)}_normalize(t){let e=this._normalizationScale;return e!==void 0?Math.round(t*e):Il(t,this.array)}}class Pa extends m{constructor(t,e,n){super(new Uint16Array(t),e,n)}}class La extends m{constructor(t,e,n){super(new Uint32Array(t),e,n)}}class U extends m{constructor(t,e,n){super(new Float32Array(t),e,n)}}var rf=new w,Os=new i,ho=new i;class K{constructor(t=new i,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){let n=this.center;if(e!==void 0)n.copy(e);else rf.setFromPoints(t).getCenter(n);let s=0;for(let r=0,o=t.length;r<o;r++)s=Math.max(s,n.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){let e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){let n=this.center.distanceToSquared(t);if(e.copy(t),n>this.radius*this.radius)e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center);return e}getBoundingBox(t){if(this.isEmpty())return t.makeEmpty(),t;return t.set(this.center,this.center),t.expandByScalar(this.radius),t}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;Os.subVectors(t,this.center);let e=Os.lengthSq();if(e>this.radius*this.radius){let n=Math.sqrt(e),s=(n-this.radius)*.5;this.center.addScaledVector(Os,s/n),this.radius+=s}return this}union(t){if(t.isEmpty())return this;if(this.isEmpty())return this.copy(t),this;if(this.center.equals(t.center)===!0)this.radius=Math.max(this.radius,t.radius);else ho.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(Os.copy(t.center).add(ho)),this.expandByPoint(Os.copy(t.center).sub(ho));return this}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(t){return this.radius=t.radius,this.center.fromArray(t.center),this}}var af=0,$n=new u,uo=new he,vs=new i,Zn=new w,Bs=new w,Un=new i;class h extends hi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:af++}),this.uuid=ni(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(t){if(Array.isArray(t))this.index=new(Id(t)?La:Pa)(t,1);else this.index=t;return this}setIndirect(t,e=0){return this.indirect=t,this.indirectOffset=e,this}getIndirect(){return this.indirect}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,n=0){this.groups.push({start:t,count:e,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){let e=this.attributes.position;if(e!==void 0)e.applyMatrix4(t),e.needsUpdate=!0;let n=this.attributes.normal;if(n!==void 0){let r=new F().getNormalMatrix(t);n.applyNormalMatrix(r),n.needsUpdate=!0}let s=this.attributes.tangent;if(s!==void 0)s.transformDirection(t),s.needsUpdate=!0;if(this.boundingBox!==null)this.computeBoundingBox();if(this.boundingSphere!==null)this.computeBoundingSphere();return this._transformed=!0,this}applyQuaternion(t){return $n.makeRotationFromQuaternion(t),this.applyMatrix4($n),this}rotateX(t){return $n.makeRotationX(t),this.applyMatrix4($n),this}rotateY(t){return $n.makeRotationY(t),this.applyMatrix4($n),this}rotateZ(t){return $n.makeRotationZ(t),this.applyMatrix4($n),this}translate(t,e,n){return $n.makeTranslation(t,e,n),this.applyMatrix4($n),this}scale(t,e,n){return $n.makeScale(t,e,n),this.applyMatrix4($n),this}lookAt(t){return uo.lookAt(t),uo.updateMatrix(),this.applyMatrix4(uo.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(vs).negate(),this.translate(vs.x,vs.y,vs.z),this}setFromPoints(t){let e=this.getAttribute("position");if(e===void 0){let n=[];for(let s=0,r=t.length;s<r;s++){let o=t[s];n.push(o.x,o.y,o.z||0)}this.setAttribute("position",new U(n,3))}else{let n=Math.min(t.length,e.count);for(let s=0;s<n;s++){let r=t[s];e.setXYZ(s,r.x,r.y,r.z||0)}if(t.length>e.count)Ce("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry.");e.needsUpdate=!0}return this}computeBoundingBox(){if(this.boundingBox===null)this.boundingBox=new w;let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){Ve("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new i(-1/0,-1/0,-1/0),new i(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let n=0,s=e.length;n<s;n++){let r=e[n];if(Zn.setFromBufferAttribute(r),this.morphTargetsRelative)Un.addVectors(this.boundingBox.min,Zn.min),this.boundingBox.expandByPoint(Un),Un.addVectors(this.boundingBox.max,Zn.max),this.boundingBox.expandByPoint(Un);else this.boundingBox.expandByPoint(Zn.min),this.boundingBox.expandByPoint(Zn.max)}}else this.boundingBox.makeEmpty();if(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))Ve('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){if(this.boundingSphere===null)this.boundingSphere=new K;let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){Ve("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new i,1/0);return}if(t){let n=this.boundingSphere.center;if(Zn.setFromBufferAttribute(t),e)for(let r=0,o=e.length;r<o;r++){let c=e[r];if(Bs.setFromBufferAttribute(c),this.morphTargetsRelative)Un.addVectors(Zn.min,Bs.min),Zn.expandByPoint(Un),Un.addVectors(Zn.max,Bs.max),Zn.expandByPoint(Un);else Zn.expandByPoint(Bs.min),Zn.expandByPoint(Bs.max)}Zn.getCenter(n);let s=0;for(let r=0,o=t.count;r<o;r++)Un.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Un));if(e)for(let r=0,o=e.length;r<o;r++){let c=e[r],d=this.morphTargetsRelative;for(let p=0,g=c.count;p<g;p++){if(Un.fromBufferAttribute(c,p),d)vs.fromBufferAttribute(t,p),Un.add(vs);s=Math.max(s,n.distanceToSquared(Un))}}if(this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius))Ve('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){Ve("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let{position:n,normal:s,uv:r}=e,o=this.getAttribute("tangent");if(o===void 0||o.count!==n.count)o=new m(new Float32Array(4*n.count),4),this.setAttribute("tangent",o);let c=[],d=[],p=new Uint8Array(n.count);for(let N=0;N<n.count;N++)c[N]=new i,d[N]=new i;let g=new i,x=new i,y=new i,v=new a,S=new a,A=new a,L=new i,b=new i;function T(N,Y,at){p[N]=p[Y]=p[at]=1,g.fromBufferAttribute(n,N),x.fromBufferAttribute(n,Y),y.fromBufferAttribute(n,at),v.fromBufferAttribute(r,N),S.fromBufferAttribute(r,Y),A.fromBufferAttribute(r,at),x.sub(g),y.sub(g),S.sub(v),A.sub(v);let Q=1/(S.x*A.y-A.x*S.y);if(!isFinite(Q))return;L.copy(x).multiplyScalar(A.y).addScaledVector(y,-S.y).multiplyScalar(Q),b.copy(y).multiplyScalar(S.x).addScaledVector(x,-A.x).multiplyScalar(Q),c[N].add(L),c[Y].add(L),c[at].add(L),d[N].add(b),d[Y].add(b),d[at].add(b)}let O=this.groups;if(O.length===0)O=[{start:0,count:t.count}];for(let N=0,Y=O.length;N<Y;++N){let at=O[N],{start:Q,count:gt}=at;for(let Nt=Q,q=Q+gt;Nt<q;Nt+=3)T(t.getX(Nt+0),t.getX(Nt+1),t.getX(Nt+2))}let D=new i,I=new i,k=new i,W=new i;function E(N){k.fromBufferAttribute(s,N),W.copy(k);let Y=c[N];D.copy(Y),D.sub(k.multiplyScalar(k.dot(Y))).normalize(),I.crossVectors(W,Y);let Q=I.dot(d[N])<0?-1:1;o.setXYZW(N,D.x,D.y,D.z,Q)}for(let N=0,Y=n.count;N<Y;++N)if(p[N])E(N);this._transformed=!0}computeVertexNormals(){let t=this.index,e=this.getAttribute("position");if(e!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==e.count)n=new m(new Float32Array(e.count*3),3),this.setAttribute("normal",n);else for(let y=0,v=n.count;y<v;y++)n.setXYZ(y,0,0,0);let s=new i,r=new i,o=new i,c=new i,d=new i,p=new i,g=new i,x=new i;if(t)for(let y=0,v=t.count;y<v;y+=3){let S=t.getX(y+0),A=t.getX(y+1),L=t.getX(y+2);s.fromBufferAttribute(e,S),r.fromBufferAttribute(e,A),o.fromBufferAttribute(e,L),g.subVectors(o,r),x.subVectors(s,r),g.cross(x),c.fromBufferAttribute(n,S),d.fromBufferAttribute(n,A),p.fromBufferAttribute(n,L),c.add(g),d.add(g),p.add(g),n.setXYZ(S,c.x,c.y,c.z),n.setXYZ(A,d.x,d.y,d.z),n.setXYZ(L,p.x,p.y,p.z)}else for(let y=0,v=e.count;y<v;y+=3)s.fromBufferAttribute(e,y+0),r.fromBufferAttribute(e,y+1),o.fromBufferAttribute(e,y+2),g.subVectors(o,r),x.subVectors(s,r),g.cross(x),n.setXYZ(y+0,g.x,g.y,g.z),n.setXYZ(y+1,g.x,g.y,g.z),n.setXYZ(y+2,g.x,g.y,g.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let t=this.attributes.normal;for(let e=0,n=t.count;e<n;e++)Un.fromBufferAttribute(t,e),Un.normalize(),t.setXYZ(e,Un.x,Un.y,Un.z)}toNonIndexed(){function t(c,d){let{array:p,itemSize:g,normalized:x}=c,y=new p.constructor(d.length*g),v=0,S=0;for(let A=0,L=d.length;A<L;A++){if(c.isInterleavedBufferAttribute)v=d[A]*c.data.stride+c.offset;else v=d[A]*g;for(let b=0;b<g;b++)y[S++]=p[v++]}return new m(y,g,x)}if(this.index===null)return Ce("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let e=new h,n=this.index.array,s=this.attributes;for(let c in s){let d=s[c],p=t(d,n);e.setAttribute(c,p)}let r=this.morphAttributes;for(let c in r){let d=[],p=r[c];for(let g=0,x=p.length;g<x;g++){let y=p[g],v=t(y,n);d.push(v)}e.morphAttributes[c]=d}e.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let c=0,d=o.length;c<d;c++){let p=o[c];e.addGroup(p.start,p.count,p.materialIndex)}return e}toJSON(){let t={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,t.name=this.name,Object.keys(this.userData).length>0)t.userData=this.userData;if(this.parameters!==void 0&&this._transformed!==!0){let d=this.parameters;for(let p in d)if(d[p]!==void 0)t[p]=d[p];return t}t.data={attributes:{}};let e=this.index;if(e!==null)t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)};let n=this.attributes;for(let d in n){let p=n[d];t.data.attributes[d]=p.toJSON(t.data)}let s={},r=!1;for(let d in this.morphAttributes){let p=this.morphAttributes[d],g=[];for(let x=0,y=p.length;x<y;x++){let v=p[x];g.push(v.toJSON(t.data))}if(g.length>0)s[d]=g,r=!0}if(r)t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;if(o.length>0)t.data.groups=JSON.parse(JSON.stringify(o));let c=this.boundingSphere;if(c!==null)t.data.boundingSphere=c.toJSON();return t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let e={};this.name=t.name;let n=t.index;if(n!==null)this.setIndex(n.clone());let s=t.attributes;for(let p in s){let g=s[p];this.setAttribute(p,g.clone(e))}let r=t.morphAttributes;for(let p in r){let g=[],x=r[p];for(let y=0,v=x.length;y<v;y++)g.push(x[y].clone(e));this.morphAttributes[p]=g}this.morphTargetsRelative=t.morphTargetsRelative;let o=t.groups;for(let p=0,g=o.length;p<g;p++){let x=o[p];this.addGroup(x.start,x.count,x.materialIndex)}let c=t.boundingBox;if(c!==null)this.boundingBox=c.clone();let d=t.boundingSphere;if(d!==null)this.boundingSphere=d.clone();return this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this._transformed=t._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}}class pn{constructor(t,e){this.isInterleavedBuffer=!0,this.array=t,this.stride=e,this.count=t!==void 0?t.length/e:0,this.usage=35044,this.updateRanges=[],this.version=0,this.uuid=ni()}onUploadCallback(){}set needsUpdate(t){if(t===!0)this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.array=new t.array.constructor(t.array),this.count=t.count,this.stride=t.stride,this.usage=t.usage,this}copyAt(t,e,n){t*=this.stride,n*=e.stride;for(let s=0,r=this.stride;s<r;s++)this.array[t+s]=e.array[n+s];return this}set(t,e=0){return this.array.set(t,e),this}clone(t){if(t.arrayBuffers===void 0)t.arrayBuffers={};let e=Zc(this.array);if(t.arrayBuffers[e]===void 0)t.arrayBuffers[e]=this.array.slice(0).buffer;let n=new this.array.constructor(t.arrayBuffers[e]),s=new this.constructor(n,this.stride);return s.setUsage(this.usage),s}onUpload(t){return this.onUploadCallback=t,this}toJSON(t){if(t.arrayBuffers===void 0)t.arrayBuffers={};let e=Zc(this.array);if(t.arrayBuffers[e]===void 0)t.arrayBuffers[e]=Array.from(new Uint32Array(this.array.slice(0).buffer));let n={uuid:this.uuid,buffer:e,type:this.array.constructor.name,stride:this.stride};return n.usage=this.usage,n}}function Zc(t){if(t.buffer._uuid===void 0)t.buffer._uuid=ni();if(t.byteOffset===0&&t.byteLength===t.buffer.byteLength)return t.buffer._uuid;return t.buffer._uuid+":"+t.byteOffset+":"+t.byteLength}var Vn=new i;class Me{constructor(t,e,n,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=t,this.itemSize=e,this.offset=n,this.normalized=s,this._normalizationScale=t!==void 0?Ia(t.array):void 0}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(t){this.data.needsUpdate=t}applyMatrix4(t){for(let e=0,n=this.data.count;e<n;e++)Vn.fromBufferAttribute(this,e),Vn.applyMatrix4(t),this.setXYZ(e,Vn.x,Vn.y,Vn.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)Vn.fromBufferAttribute(this,e),Vn.applyNormalMatrix(t),this.setXYZ(e,Vn.x,Vn.y,Vn.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)Vn.fromBufferAttribute(this,e),Vn.transformDirection(t),this.setXYZ(e,Vn.x,Vn.y,Vn.z);return this}getComponent(t,e){let n=this.array[t*this.data.stride+this.offset+e];if(this.normalized)n=this._denormalize(n);return n}setComponent(t,e,n){if(this.normalized)n=this._normalize(n);return this.data.array[t*this.data.stride+this.offset+e]=n,this}setX(t,e){if(this.normalized)e=this._normalize(e);return this.data.array[t*this.data.stride+this.offset]=e,this}setY(t,e){if(this.normalized)e=this._normalize(e);return this.data.array[t*this.data.stride+this.offset+1]=e,this}setZ(t,e){if(this.normalized)e=this._normalize(e);return this.data.array[t*this.data.stride+this.offset+2]=e,this}setW(t,e){if(this.normalized)e=this._normalize(e);return this.data.array[t*this.data.stride+this.offset+3]=e,this}getX(t){let e=this.data.array[t*this.data.stride+this.offset];if(this.normalized)e=this._denormalize(e);return e}getY(t){let e=this.data.array[t*this.data.stride+this.offset+1];if(this.normalized)e=this._denormalize(e);return e}getZ(t){let e=this.data.array[t*this.data.stride+this.offset+2];if(this.normalized)e=this._denormalize(e);return e}getW(t){let e=this.data.array[t*this.data.stride+this.offset+3];if(this.normalized)e=this._denormalize(e);return e}setXY(t,e,n){if(t=t*this.data.stride+this.offset,this.normalized)e=this._normalize(e),n=this._normalize(n);return this.data.array[t+0]=e,this.data.array[t+1]=n,this}setXYZ(t,e,n,s){if(t=t*this.data.stride+this.offset,this.normalized)e=this._normalize(e),n=this._normalize(n),s=this._normalize(s);return this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this}setXYZW(t,e,n,s,r){if(t=t*this.data.stride+this.offset,this.normalized)e=this._normalize(e),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r);return this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this.data.array[t+3]=r,this}clone(t){if(t===void 0){Js("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return new m(new this.array.constructor(e),this.itemSize,this.normalized)}else{if(t.interleavedBuffers===void 0)t.interleavedBuffers={};if(t.interleavedBuffers[this.data.uuid]===void 0)t.interleavedBuffers[this.data.uuid]=this.data.clone(t);return new Me(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}}toJSON(t){if(t===void 0){Js("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}else{if(t.interleavedBuffers===void 0)t.interleavedBuffers={};if(t.interleavedBuffers[this.data.uuid]===void 0)t.interleavedBuffers[this.data.uuid]=this.data.toJSON(t);return{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}}_denormalize(t){let e=this._normalizationScale;return e!==void 0?Math.max(t/e,-1):Cl(t,this.data.array)}_normalize(t){let e=this._normalizationScale;return e!==void 0?Math.round(t*e):Il(t,this.data.array)}}var fo=new i,of=new i,lf=new F;class Se{constructor(t=new i(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,n,s){return this.normal.set(t,e,n),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,n){let s=fo.subVectors(n,e).cross(of.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){let t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e,n=!0){let s=t.delta(fo),r=this.normal.dot(s);if(r===0){if(this.distanceToPoint(t.start)===0)return e.copy(t.start);return null}let o=-(t.start.dot(this.normal)+this.constant)/r;if(n===!0&&(o<0||o>1))return null;return e.copy(t.start).addScaledVector(s,o)}intersectsLine(t){let e=this.distanceToPoint(t.start),n=this.distanceToPoint(t.end);return e<0&&n>0||n<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){let n=e||lf.getNormalMatrix(t),s=this.coplanarPoint(fo).applyMatrix4(t),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(t){return this.normal.fromArray(t.normal),this.constant=t.constant,this}}var cf=0;class nt extends hi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:cf++}),this.uuid=ni(),this.name="",this.type="Material",this.blending=1,this.side=0,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=204,this.blendDst=205,this.blendEquation=100,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new f(0,0,0),this.blendAlpha=0,this.depthFunc=3,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=519,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=7680,this.stencilZFail=7680,this.stencilZPass=7680,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){if(this._alphaTest>0!==t>0)this.version++;this._alphaTest=t}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t===void 0)return;for(let e in t){let n=t[e];if(n===void 0){Ce(`Material: parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){Ce(`Material: '${e}' is not a property of THREE.${this.type}.`);continue}if(s&&s.isColor)s.set(n);else if(s&&s.isVector2&&(n&&n.isVector2)||s&&s.isEuler&&(n&&n.isEuler)||s&&s.isVector3&&(n&&n.isVector3))s.copy(n);else this[e]=n}}toJSON(t){let e=t===void 0||typeof t==="string";if(e)t={textures:{},images:{}};let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};if(n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor)n.color=this.color.getHex();if(this.roughness!==void 0)n.roughness=this.roughness;if(this.metalness!==void 0)n.metalness=this.metalness;if(this.sheen!==void 0)n.sheen=this.sheen;if(this.sheenColor&&this.sheenColor.isColor)n.sheenColor=this.sheenColor.getHex();if(this.sheenRoughness!==void 0)n.sheenRoughness=this.sheenRoughness;if(this.emissive&&this.emissive.isColor)n.emissive=this.emissive.getHex();if(this.emissiveIntensity!==void 0)n.emissiveIntensity=this.emissiveIntensity;if(this.specular&&this.specular.isColor)n.specular=this.specular.getHex();if(this.specularIntensity!==void 0)n.specularIntensity=this.specularIntensity;if(this.specularColor&&this.specularColor.isColor)n.specularColor=this.specularColor.getHex();if(this.shininess!==void 0)n.shininess=this.shininess;if(this.clearcoat!==void 0)n.clearcoat=this.clearcoat;if(this.clearcoatRoughness!==void 0)n.clearcoatRoughness=this.clearcoatRoughness;if(this.diffuseRoughness!==void 0)n.diffuseRoughness=this.diffuseRoughness;if(this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture)n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(t).uuid;if(this.clearcoatMap&&this.clearcoatMap.isTexture)n.clearcoatMap=this.clearcoatMap.toJSON(t).uuid;if(this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture)n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid;if(this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture)n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray();if(this.sheenColorMap&&this.sheenColorMap.isTexture)n.sheenColorMap=this.sheenColorMap.toJSON(t).uuid;if(this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture)n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(t).uuid;if(this.dispersion!==void 0)n.dispersion=this.dispersion;if(this.retroreflectivity!==void 0)n.retroreflectivity=this.retroreflectivity;if(this.iridescence!==void 0)n.iridescence=this.iridescence;if(this.iridescenceIOR!==void 0)n.iridescenceIOR=this.iridescenceIOR;if(this.iridescenceThicknessMinimum!==void 0)n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum;if(this.iridescenceThicknessMaximum!==void 0)n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum;if(this.iridescenceMap&&this.iridescenceMap.isTexture)n.iridescenceMap=this.iridescenceMap.toJSON(t).uuid;if(this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture)n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid;if(this.anisotropy!==void 0)n.anisotropy=this.anisotropy;if(this.anisotropyRotation!==void 0)n.anisotropyRotation=this.anisotropyRotation;if(this.anisotropyMap&&this.anisotropyMap.isTexture)n.anisotropyMap=this.anisotropyMap.toJSON(t).uuid;if(this.map&&this.map.isTexture)n.map=this.map.toJSON(t).uuid;if(this.matcap&&this.matcap.isTexture)n.matcap=this.matcap.toJSON(t).uuid;if(this.alphaMap&&this.alphaMap.isTexture)n.alphaMap=this.alphaMap.toJSON(t).uuid;if(this.lightMap&&this.lightMap.isTexture)n.lightMap=this.lightMap.toJSON(t).uuid,n.lightMapIntensity=this.lightMapIntensity;if(this.aoMap&&this.aoMap.isTexture)n.aoMap=this.aoMap.toJSON(t).uuid,n.aoMapIntensity=this.aoMapIntensity;if(this.bumpMap&&this.bumpMap.isTexture)n.bumpMap=this.bumpMap.toJSON(t).uuid,n.bumpScale=this.bumpScale;if(this.normalMap&&this.normalMap.isTexture)n.normalMap=this.normalMap.toJSON(t).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray();if(this.displacementMap&&this.displacementMap.isTexture)n.displacementMap=this.displacementMap.toJSON(t).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias;if(this.roughnessMap&&this.roughnessMap.isTexture)n.roughnessMap=this.roughnessMap.toJSON(t).uuid;if(this.metalnessMap&&this.metalnessMap.isTexture)n.metalnessMap=this.metalnessMap.toJSON(t).uuid;if(this.emissiveMap&&this.emissiveMap.isTexture)n.emissiveMap=this.emissiveMap.toJSON(t).uuid;if(this.specularMap&&this.specularMap.isTexture)n.specularMap=this.specularMap.toJSON(t).uuid;if(this.specularIntensityMap&&this.specularIntensityMap.isTexture)n.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid;if(this.specularColorMap&&this.specularColorMap.isTexture)n.specularColorMap=this.specularColorMap.toJSON(t).uuid;if(this.envMap&&this.envMap.isTexture){if(n.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0)n.combine=this.combine}if(this.envMapRotation!==void 0)n.envMapRotation=this.envMapRotation.toArray();if(this.envMapIntensity!==void 0)n.envMapIntensity=this.envMapIntensity;if(this.reflectivity!==void 0)n.reflectivity=this.reflectivity;if(this.refractionRatio!==void 0)n.refractionRatio=this.refractionRatio;if(this.gradientMap&&this.gradientMap.isTexture)n.gradientMap=this.gradientMap.toJSON(t).uuid;if(this.transmission!==void 0)n.transmission=this.transmission;if(this.transmissionMap&&this.transmissionMap.isTexture)n.transmissionMap=this.transmissionMap.toJSON(t).uuid;if(this.thickness!==void 0)n.thickness=this.thickness;if(this.thicknessMap&&this.thicknessMap.isTexture)n.thicknessMap=this.thicknessMap.toJSON(t).uuid;if(this.attenuationDistance!==void 0)n.attenuationDistance=this.attenuationDistance;if(this.attenuationColor!==void 0)n.attenuationColor=this.attenuationColor.getHex();if(this.size!==void 0)n.size=this.size;if(this.sizeAttenuation!==void 0)n.sizeAttenuation=this.sizeAttenuation;if(Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0)n.clippingPlanes=this.clippingPlanes.map((r)=>r.toJSON());if(this.rotation!==void 0)n.rotation=this.rotation;if(this.depthPacking!==void 0)n.depthPacking=this.depthPacking;if(this.linewidth!==void 0)n.linewidth=this.linewidth;if(this.linecap!==void 0)n.linecap=this.linecap;if(this.linejoin!==void 0)n.linejoin=this.linejoin;if(this.dashSize!==void 0)n.dashSize=this.dashSize;if(this.gapSize!==void 0)n.gapSize=this.gapSize;if(this.scale!==void 0)n.scale=this.scale;if(this.wireframe!==void 0)n.wireframe=this.wireframe;if(this.wireframeLinewidth!==void 0)n.wireframeLinewidth=this.wireframeLinewidth;if(this.wireframeLinecap!==void 0)n.wireframeLinecap=this.wireframeLinecap;if(this.wireframeLinejoin!==void 0)n.wireframeLinejoin=this.wireframeLinejoin;if(this.flatShading!==void 0)n.flatShading=this.flatShading;if(this.fog!==void 0)n.fog=this.fog;if(Object.keys(this.userData).length>0)n.userData=this.userData;function s(r){let o=[];for(let c in r){let d=r[c];delete d.metadata,o.push(d)}return o}if(e){let r=s(t.textures),o=s(t.images);if(r.length>0)n.textures=r;if(o.length>0)n.images=o}return n}fromJSON(t,e){if(t.uuid!==void 0)this.uuid=t.uuid;if(t.name!==void 0)this.name=t.name;if(t.color!==void 0&&this.color!==void 0)this.color.setHex(t.color);if(t.roughness!==void 0)this.roughness=t.roughness;if(t.metalness!==void 0)this.metalness=t.metalness;if(t.sheen!==void 0)this.sheen=t.sheen;if(t.sheenColor!==void 0)this.sheenColor=new f().setHex(t.sheenColor);if(t.sheenRoughness!==void 0)this.sheenRoughness=t.sheenRoughness;if(t.emissive!==void 0&&this.emissive!==void 0)this.emissive.setHex(t.emissive);if(t.specular!==void 0&&this.specular!==void 0)this.specular.setHex(t.specular);if(t.specularIntensity!==void 0)this.specularIntensity=t.specularIntensity;if(t.specularColor!==void 0&&this.specularColor!==void 0)this.specularColor.setHex(t.specularColor);if(t.shininess!==void 0)this.shininess=t.shininess;if(t.clearcoat!==void 0)this.clearcoat=t.clearcoat;if(t.clearcoatRoughness!==void 0)this.clearcoatRoughness=t.clearcoatRoughness;if(t.diffuseRoughness!==void 0)this.diffuseRoughness=t.diffuseRoughness;if(t.dispersion!==void 0)this.dispersion=t.dispersion;if(t.retroreflectivity!==void 0)this.retroreflectivity=t.retroreflectivity;if(t.iridescence!==void 0)this.iridescence=t.iridescence;if(t.iridescenceIOR!==void 0)this.iridescenceIOR=t.iridescenceIOR;if(t.iridescenceThicknessMinimum!==void 0)this.iridescenceThicknessMinimum=t.iridescenceThicknessMinimum;if(t.iridescenceThicknessMaximum!==void 0)this.iridescenceThicknessMaximum=t.iridescenceThicknessMaximum;if(t.iridescenceThicknessRange!==void 0)this.iridescenceThicknessMinimum=t.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=t.iridescenceThicknessRange[1];if(t.transmission!==void 0)this.transmission=t.transmission;if(t.thickness!==void 0)this.thickness=t.thickness;if(t.attenuationDistance!==void 0)this.attenuationDistance=t.attenuationDistance;if(t.attenuationColor!==void 0&&this.attenuationColor!==void 0)this.attenuationColor.setHex(t.attenuationColor);if(t.anisotropy!==void 0)this.anisotropy=t.anisotropy;if(t.anisotropyRotation!==void 0)this.anisotropyRotation=t.anisotropyRotation;if(t.fog!==void 0)this.fog=t.fog;if(t.flatShading!==void 0)this.flatShading=t.flatShading;if(t.blending!==void 0)this.blending=t.blending;if(t.combine!==void 0)this.combine=t.combine;if(t.side!==void 0)this.side=t.side;if(t.shadowSide!==void 0)this.shadowSide=t.shadowSide;if(t.opacity!==void 0)this.opacity=t.opacity;if(t.transparent!==void 0)this.transparent=t.transparent;if(t.alphaTest!==void 0)this.alphaTest=t.alphaTest;if(t.alphaHash!==void 0)this.alphaHash=t.alphaHash;if(t.depthFunc!==void 0)this.depthFunc=t.depthFunc;if(t.depthTest!==void 0)this.depthTest=t.depthTest;if(t.depthWrite!==void 0)this.depthWrite=t.depthWrite;if(t.colorWrite!==void 0)this.colorWrite=t.colorWrite;if(t.clippingPlanes!==void 0)this.clippingPlanes=t.clippingPlanes.map((n)=>new Se().fromJSON(n));if(t.clipIntersection!==void 0)this.clipIntersection=t.clipIntersection;if(t.clipShadows!==void 0)this.clipShadows=t.clipShadows;if(t.depthPacking!==void 0)this.depthPacking=t.depthPacking;if(t.blendSrc!==void 0)this.blendSrc=t.blendSrc;if(t.blendDst!==void 0)this.blendDst=t.blendDst;if(t.blendEquation!==void 0)this.blendEquation=t.blendEquation;if(t.blendSrcAlpha!==void 0)this.blendSrcAlpha=t.blendSrcAlpha;if(t.blendDstAlpha!==void 0)this.blendDstAlpha=t.blendDstAlpha;if(t.blendEquationAlpha!==void 0)this.blendEquationAlpha=t.blendEquationAlpha;if(t.blendColor!==void 0&&this.blendColor!==void 0)this.blendColor.setHex(t.blendColor);if(t.blendAlpha!==void 0)this.blendAlpha=t.blendAlpha;if(t.stencilWriteMask!==void 0)this.stencilWriteMask=t.stencilWriteMask;if(t.stencilFunc!==void 0)this.stencilFunc=t.stencilFunc;if(t.stencilRef!==void 0)this.stencilRef=t.stencilRef;if(t.stencilFuncMask!==void 0)this.stencilFuncMask=t.stencilFuncMask;if(t.stencilFail!==void 0)this.stencilFail=t.stencilFail;if(t.stencilZFail!==void 0)this.stencilZFail=t.stencilZFail;if(t.stencilZPass!==void 0)this.stencilZPass=t.stencilZPass;if(t.stencilWrite!==void 0)this.stencilWrite=t.stencilWrite;if(t.wireframe!==void 0)this.wireframe=t.wireframe;if(t.wireframeLinewidth!==void 0)this.wireframeLinewidth=t.wireframeLinewidth;if(t.wireframeLinecap!==void 0)this.wireframeLinecap=t.wireframeLinecap;if(t.wireframeLinejoin!==void 0)this.wireframeLinejoin=t.wireframeLinejoin;if(t.rotation!==void 0)this.rotation=t.rotation;if(t.linewidth!==void 0)this.linewidth=t.linewidth;if(t.linecap!==void 0)this.linecap=t.linecap;if(t.linejoin!==void 0)this.linejoin=t.linejoin;if(t.dashSize!==void 0)this.dashSize=t.dashSize;if(t.gapSize!==void 0)this.gapSize=t.gapSize;if(t.scale!==void 0)this.scale=t.scale;if(t.polygonOffset!==void 0)this.polygonOffset=t.polygonOffset;if(t.polygonOffsetFactor!==void 0)this.polygonOffsetFactor=t.polygonOffsetFactor;if(t.polygonOffsetUnits!==void 0)this.polygonOffsetUnits=t.polygonOffsetUnits;if(t.dithering!==void 0)this.dithering=t.dithering;if(t.alphaToCoverage!==void 0)this.alphaToCoverage=t.alphaToCoverage;if(t.premultipliedAlpha!==void 0)this.premultipliedAlpha=t.premultipliedAlpha;if(t.forceSinglePass!==void 0)this.forceSinglePass=t.forceSinglePass;if(t.allowOverride!==void 0)this.allowOverride=t.allowOverride;if(t.visible!==void 0)this.visible=t.visible;if(t.toneMapped!==void 0)this.toneMapped=t.toneMapped;if(t.userData!==void 0)this.userData=t.userData;if(t.vertexColors!==void 0)if(typeof t.vertexColors==="number")this.vertexColors=t.vertexColors>0;else this.vertexColors=t.vertexColors;if(t.size!==void 0)this.size=t.size;if(t.sizeAttenuation!==void 0)this.sizeAttenuation=t.sizeAttenuation;if(t.map!==void 0)this.map=e[t.map]||null;if(t.matcap!==void 0)this.matcap=e[t.matcap]||null;if(t.alphaMap!==void 0)this.alphaMap=e[t.alphaMap]||null;if(t.bumpMap!==void 0)this.bumpMap=e[t.bumpMap]||null;if(t.bumpScale!==void 0)this.bumpScale=t.bumpScale;if(t.normalMap!==void 0)this.normalMap=e[t.normalMap]||null;if(t.normalMapType!==void 0)this.normalMapType=t.normalMapType;if(t.normalScale!==void 0){let n=t.normalScale;if(Array.isArray(n)===!1)n=[n,n];this.normalScale=new a().fromArray(n)}if(t.displacementMap!==void 0)this.displacementMap=e[t.displacementMap]||null;if(t.displacementScale!==void 0)this.displacementScale=t.displacementScale;if(t.displacementBias!==void 0)this.displacementBias=t.displacementBias;if(t.roughnessMap!==void 0)this.roughnessMap=e[t.roughnessMap]||null;if(t.metalnessMap!==void 0)this.metalnessMap=e[t.metalnessMap]||null;if(t.emissiveMap!==void 0)this.emissiveMap=e[t.emissiveMap]||null;if(t.emissiveIntensity!==void 0)this.emissiveIntensity=t.emissiveIntensity;if(t.specularMap!==void 0)this.specularMap=e[t.specularMap]||null;if(t.specularIntensityMap!==void 0)this.specularIntensityMap=e[t.specularIntensityMap]||null;if(t.specularColorMap!==void 0)this.specularColorMap=e[t.specularColorMap]||null;if(t.envMap!==void 0)this.envMap=e[t.envMap]||null;if(t.envMapRotation!==void 0)this.envMapRotation.fromArray(t.envMapRotation);if(t.envMapIntensity!==void 0)this.envMapIntensity=t.envMapIntensity;if(t.reflectivity!==void 0)this.reflectivity=t.reflectivity;if(t.refractionRatio!==void 0)this.refractionRatio=t.refractionRatio;if(t.lightMap!==void 0)this.lightMap=e[t.lightMap]||null;if(t.lightMapIntensity!==void 0)this.lightMapIntensity=t.lightMapIntensity;if(t.aoMap!==void 0)this.aoMap=e[t.aoMap]||null;if(t.aoMapIntensity!==void 0)this.aoMapIntensity=t.aoMapIntensity;if(t.gradientMap!==void 0)this.gradientMap=e[t.gradientMap]||null;if(t.clearcoatMap!==void 0)this.clearcoatMap=e[t.clearcoatMap]||null;if(t.clearcoatRoughnessMap!==void 0)this.clearcoatRoughnessMap=e[t.clearcoatRoughnessMap]||null;if(t.clearcoatNormalMap!==void 0)this.clearcoatNormalMap=e[t.clearcoatNormalMap]||null;if(t.clearcoatNormalScale!==void 0)this.clearcoatNormalScale=new a().fromArray(t.clearcoatNormalScale);if(t.diffuseRoughnessMap!==void 0)this.diffuseRoughnessMap=e[t.diffuseRoughnessMap]||null;if(t.iridescenceMap!==void 0)this.iridescenceMap=e[t.iridescenceMap]||null;if(t.iridescenceThicknessMap!==void 0)this.iridescenceThicknessMap=e[t.iridescenceThicknessMap]||null;if(t.transmissionMap!==void 0)this.transmissionMap=e[t.transmissionMap]||null;if(t.thicknessMap!==void 0)this.thicknessMap=e[t.thicknessMap]||null;if(t.anisotropyMap!==void 0)this.anisotropyMap=e[t.anisotropyMap]||null;if(t.sheenColorMap!==void 0)this.sheenColorMap=e[t.sheenColorMap]||null;if(t.sheenRoughnessMap!==void 0)this.sheenRoughnessMap=e[t.sheenRoughnessMap]||null;return this}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;let e=t.clippingPlanes,n=null;if(e!==null){let s=e.length;n=Array(s);for(let r=0;r!==s;++r)n[r]=e[r].clone()}return this.clippingPlanes=n,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.allowOverride=t.allowOverride,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){if(t===!0)this.version++}}var xi=new i,po=new i,Nr=new i,Dr=new i;class it{constructor(t=new i,e=new i(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,xi)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);let n=e.dot(this.direction);if(n<0)return e.copy(this.origin);return e.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){let e=xi.subVectors(t,this.origin).dot(this.direction);if(e<0)return this.origin.distanceToSquared(t);return xi.copy(this.origin).addScaledVector(this.direction,e),xi.distanceToSquared(t)}distanceSqToSegment(t,e,n,s){po.copy(t).add(e).multiplyScalar(.5),Nr.copy(e).sub(t).normalize(),Dr.copy(this.origin).sub(po);let r=t.distanceTo(e)*.5,o=-this.direction.dot(Nr),c=Dr.dot(this.direction),d=-Dr.dot(Nr),p=Dr.lengthSq(),g=Math.abs(1-o*o),x,y,v,S;if(g>0)if(x=o*d-c,y=o*c-d,S=r*g,x>=0)if(y>=-S)if(y<=S){let A=1/g;x*=A,y*=A,v=x*(x+o*y+2*c)+y*(o*x+y+2*d)+p}else y=r,x=Math.max(0,-(o*y+c)),v=-x*x+y*(y+2*d)+p;else y=-r,x=Math.max(0,-(o*y+c)),v=-x*x+y*(y+2*d)+p;else if(y<=-S)x=Math.max(0,-(-o*r+c)),y=x>0?-r:Math.min(Math.max(-r,-d),r),v=-x*x+y*(y+2*d)+p;else if(y<=S)x=0,y=Math.min(Math.max(-r,-d),r),v=y*(y+2*d)+p;else x=Math.max(0,-(o*r+c)),y=x>0?r:Math.min(Math.max(-r,-d),r),v=-x*x+y*(y+2*d)+p;else y=o>0?-r:r,x=Math.max(0,-(o*y+c)),v=-x*x+y*(y+2*d)+p;if(n)n.copy(this.origin).addScaledVector(this.direction,x);if(s)s.copy(po).addScaledVector(Nr,y);return v}intersectSphere(t,e){if(t.radius<0)return null;xi.subVectors(t.center,this.origin);let n=xi.dot(this.direction),s=xi.dot(xi)-n*n,r=t.radius*t.radius;if(s>r)return null;let o=Math.sqrt(r-s),c=n-o,d=n+o;if(d<0)return null;if(c<0)return this.at(d,e);return this.at(c,e)}intersectsSphere(t){if(t.radius<0)return!1;return this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){let e=t.normal.dot(this.direction);if(e===0){if(t.distanceToPoint(this.origin)===0)return 0;return null}let n=-(this.origin.dot(t.normal)+t.constant)/e;return n>=0?n:null}intersectPlane(t,e){let n=this.distanceToPlane(t);if(n===null)return null;return this.at(n,e)}intersectsPlane(t){let e=t.distanceToPoint(this.origin);if(e===0)return!0;if(t.normal.dot(this.direction)*e<0)return!0;return!1}intersectBox(t,e){let n,s,r,o,c,d,p=1/this.direction.x,g=1/this.direction.y,x=1/this.direction.z,y=this.origin;if(p>=0)n=(t.min.x-y.x)*p,s=(t.max.x-y.x)*p;else n=(t.max.x-y.x)*p,s=(t.min.x-y.x)*p;if(g>=0)r=(t.min.y-y.y)*g,o=(t.max.y-y.y)*g;else r=(t.max.y-y.y)*g,o=(t.min.y-y.y)*g;if(n>o||r>s)return null;if(r>n||isNaN(n))n=r;if(o<s||isNaN(s))s=o;if(x>=0)c=(t.min.z-y.z)*x,d=(t.max.z-y.z)*x;else c=(t.max.z-y.z)*x,d=(t.min.z-y.z)*x;if(n>d||c>s)return null;if(c>n||n!==n)n=c;if(d<s||s!==s)s=d;if(s<0)return null;return this.at(n>=0?n:s,e)}intersectsBox(t){return this.intersectBox(t,xi)!==null}intersectTriangle(t,e,n,s,r){let o=this.origin,c=this.direction,{x:d,y:p,z:g}=c,x=t.x-o.x,y=t.y-o.y,v=t.z-o.z,S=e.x-o.x,A=e.y-o.y,L=e.z-o.z,b=n.x-o.x,T=n.y-o.y,O=n.z-o.z,D=Math.abs(d),I=Math.abs(p),k=Math.abs(g),W,E,N,Y,at,Q,gt,Nt,q,Mt,Et,pt;if(D>=I&&D>=k)if(N=d,Q=x,q=S,pt=b,d>=0)W=p,E=g,Y=y,at=v,gt=A,Nt=L,Mt=T,Et=O;else W=g,E=p,Y=v,at=y,gt=L,Nt=A,Mt=O,Et=T;else if(I>=k)if(N=p,Q=y,q=A,pt=T,p>=0)W=g,E=d,Y=v,at=x,gt=L,Nt=S,Mt=O,Et=b;else W=d,E=g,Y=x,at=v,gt=S,Nt=L,Mt=b,Et=O;else if(N=g,Q=v,q=L,pt=O,g>=0)W=d,E=p,Y=x,at=y,gt=S,Nt=A,Mt=b,Et=T;else W=p,E=d,Y=y,at=x,gt=A,Nt=S,Mt=T,Et=b;if(N===0)return null;let kt=W/N,vt=E/N,It=1/N,Ot=Y-kt*Q,de=at-vt*Q,wt=gt-kt*q,zt=Nt-vt*q,ge=Mt-kt*pt,De=Et-vt*pt,Ue=ge*zt-De*wt,le=Ot*De-de*ge,an=wt*de-zt*Ot;if(s){if(Ue<0||le<0||an<0)return null}else if((Ue<0||le<0||an<0)&&(Ue>0||le>0||an>0))return null;let Qe=Ue+le+an;if(Qe===0)return null;let We=It*(Ue*Q+le*q+an*pt);if(Qe>0?We<0:We>0)return null;return this.at(We/Qe,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}}class V extends nt{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new f(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Bt,this.combine=0,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}}var Jc=new u,qi=new it,Ur=new K,$c=new i,Fr=new i,Or=new i,Br=new i,mo=new i,zr=new i,Kc=new i,kr=new i;class l extends he{constructor(t=new h,e=new V){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(t,e){if(super.copy(t,e),t.morphTargetInfluences!==void 0)this.morphTargetInfluences=t.morphTargetInfluences.slice();else this.morphTargetInfluences=void 0;if(t.morphTargetDictionary!==void 0)this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary);else this.morphTargetDictionary=void 0;return this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let c=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[c]=r}}}}getVertexPosition(t,e){let n=this.geometry,s=n.attributes.position,r=n.morphAttributes.position,o=n.morphTargetsRelative;e.fromBufferAttribute(s,t);let c=this.morphTargetInfluences;if(r&&c){zr.set(0,0,0);for(let d=0,p=r.length;d<p;d++){let g=c[d],x=r[d];if(g===0)continue;if(mo.fromBufferAttribute(x,t),o)zr.addScaledVector(mo,g);else zr.addScaledVector(mo.sub(e),g)}e.add(zr)}return e}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.material,r=this.matrixWorld;if(s===void 0)return;if(n.boundingSphere===null)n.computeBoundingSphere();if(Ur.copy(n.boundingSphere),Ur.applyMatrix4(r),qi.copy(t.ray).recast(t.near),Ur.containsPoint(qi.origin)===!1){if(qi.intersectSphere(Ur,$c)===null)return;if(qi.origin.distanceToSquared($c)>(t.far-t.near)**2)return}if(Jc.copy(r).invert(),qi.copy(t.ray).applyMatrix4(Jc),n.boundingBox!==null){if(qi.intersectsBox(n.boundingBox)===!1)return}this._computeIntersections(t,e,qi)}_computeIntersections(t,e,n){let s,r=this.geometry,o=this.material,c=r.index,d=r.attributes.position,p=r.attributes.uv,g=r.attributes.uv1,x=r.attributes.normal,{groups:y,drawRange:v}=r;if(c!==null)if(Array.isArray(o))for(let S=0,A=y.length;S<A;S++){let L=y[S],b=o[L.materialIndex],T=Math.max(L.start,v.start),O=Math.min(c.count,Math.min(L.start+L.count,v.start+v.count));for(let D=T,I=O;D<I;D+=3){let k=c.getX(D),W=c.getX(D+1),E=c.getX(D+2);if(s=Hr(this,b,t,n,p,g,x,k,W,E),s)s.faceIndex=Math.floor(D/3),s.face.materialIndex=L.materialIndex,e.push(s)}}else{let S=Math.max(0,v.start),A=Math.min(c.count,v.start+v.count);for(let L=S,b=A;L<b;L+=3){let T=c.getX(L),O=c.getX(L+1),D=c.getX(L+2);if(s=Hr(this,o,t,n,p,g,x,T,O,D),s)s.faceIndex=Math.floor(L/3),e.push(s)}}else if(d!==void 0)if(Array.isArray(o))for(let S=0,A=y.length;S<A;S++){let L=y[S],b=o[L.materialIndex],T=Math.max(L.start,v.start),O=Math.min(d.count,Math.min(L.start+L.count,v.start+v.count));for(let D=T,I=O;D<I;D+=3){let k=D,W=D+1,E=D+2;if(s=Hr(this,b,t,n,p,g,x,k,W,E),s)s.faceIndex=Math.floor(D/3),s.face.materialIndex=L.materialIndex,e.push(s)}}else{let S=Math.max(0,v.start),A=Math.min(d.count,v.start+v.count);for(let L=S,b=A;L<b;L+=3){let T=L,O=L+1,D=L+2;if(s=Hr(this,o,t,n,p,g,x,T,O,D),s)s.faceIndex=Math.floor(L/3),e.push(s)}}}}function hf(t,e,n,s,r,o,c,d){let p;if(e.side===1)p=s.intersectTriangle(c,o,r,!0,d);else p=s.intersectTriangle(r,o,c,e.side===0,d);if(p===null)return null;kr.copy(d),kr.applyMatrix4(t.matrixWorld);let g=n.ray.origin.distanceTo(kr);if(g<n.near||g>n.far)return null;return{distance:g,point:kr.clone(),object:t}}function Hr(t,e,n,s,r,o,c,d,p,g){t.getVertexPosition(d,Fr),t.getVertexPosition(p,Or),t.getVertexPosition(g,Br);let x=hf(t,e,n,s,Fr,Or,Br,Kc);if(x){let y=new i;if(tt.getBarycoord(Kc,Fr,Or,Br,y),r)x.uv=tt.getInterpolatedAttribute(r,d,p,g,y,new a);if(o)x.uv1=tt.getInterpolatedAttribute(o,d,p,g,y,new a);if(c){if(x.normal=tt.getInterpolatedAttribute(c,d,p,g,y,new i),x.normal.dot(s.direction)>0)x.normal.multiplyScalar(-1)}let v={a:d,b:p,c:g,normal:new i,materialIndex:0};tt.getNormal(Fr,Or,Br,v.normal),x.face=v,x.barycoord=y}return x}var zs=new B,Qc=new B,jc=new B,uf=new B,th=new u,Wr=new i,go=new K,eh=new u,_o=new it;class tc extends l{constructor(t,e){super(t,e),this.isSkinnedMesh=!0,this.type="SkinnedMesh",this.bindMode="attached",this.bindMatrix=new u,this.bindMatrixInverse=new u,this.boundingBox=null,this.boundingSphere=null}computeBoundingBox(){let t=this.geometry;if(this.boundingBox===null)this.boundingBox=new w;this.boundingBox.makeEmpty();let e=t.getAttribute("position");for(let n=0;n<e.count;n++)this.getVertexPosition(n,Wr),this.boundingBox.expandByPoint(Wr)}computeBoundingSphere(){let t=this.geometry;if(this.boundingSphere===null)this.boundingSphere=new K;this.boundingSphere.makeEmpty();let e=t.getAttribute("position");for(let n=0;n<e.count;n++)this.getVertexPosition(n,Wr),this.boundingSphere.expandByPoint(Wr)}copy(t,e){return super.copy(t,e),this.bindMode=t.bindMode,this.bindMatrix.copy(t.bindMatrix),this.bindMatrixInverse.copy(t.bindMatrixInverse),this.skeleton=t.skeleton,this.boundingBox=t.boundingBox!==null?t.boundingBox.clone():null,this.boundingSphere=t.boundingSphere!==null?t.boundingSphere.clone():null,this}raycast(t,e){let n=this.material,s=this.matrixWorld;if(n===void 0)return;if(this.boundingSphere===null)this.computeBoundingSphere();if(go.copy(this.boundingSphere),go.applyMatrix4(s),t.ray.intersectsSphere(go)===!1)return;if(eh.copy(s).invert(),_o.copy(t.ray).applyMatrix4(eh),this.boundingBox!==null){if(_o.intersectsBox(this.boundingBox)===!1)return}this._computeIntersections(t,e,_o)}getVertexPosition(t,e){return super.getVertexPosition(t,e),this.applyBoneTransform(t,e),e}bind(t,e){if(this.skeleton=t,e===void 0)this.updateMatrixWorld(!0),this.skeleton.calculateInverses(),e=this.matrixWorld;this.bindMatrix.copy(e),this.bindMatrixInverse.copy(e).invert()}pose(){this.skeleton.pose()}normalizeSkinWeights(){let t=new B,e=this.geometry.attributes.skinWeight;for(let n=0,s=e.count;n<s;n++){t.fromBufferAttribute(e,n);let r=1/t.manhattanLength();if(r!==1/0)t.multiplyScalar(r);else t.set(1,0,0,0);e.setXYZW(n,t.x,t.y,t.z,t.w)}}updateMatrixWorld(t){if(super.updateMatrixWorld(t),this.bindMode==="attached")this.bindMatrixInverse.copy(this.matrixWorld).invert();else if(this.bindMode==="detached")this.bindMatrixInverse.copy(this.bindMatrix).invert();else Ce("SkinnedMesh: Unrecognized bindMode: "+this.bindMode)}applyBoneTransform(t,e){let n=this.skeleton,s=this.geometry;if(Qc.fromBufferAttribute(s.attributes.skinIndex,t),jc.fromBufferAttribute(s.attributes.skinWeight,t),e.isVector4)zs.copy(e),e.set(0,0,0,0);else zs.set(e.x,e.y,e.z,1),e.set(0,0,0);zs.applyMatrix4(this.bindMatrix);for(let r=0;r<4;r++){let o=jc.getComponent(r);if(o!==0){let c=Qc.getComponent(r);th.multiplyMatrices(n.bones[c].matrixWorld,n.boneInverses[c]),e.addScaledVector(uf.copy(zs).applyMatrix4(th),o)}}if(e.isVector4)e.w=zs.w;return e.applyMatrix4(this.bindMatrixInverse)}}class ya extends he{constructor(){super(),this.isBone=!0,this.type="Bone"}}class ve extends Z{constructor(t=null,e=1,n=1,s,r,o,c,d,p=1003,g=1003,x,y){super(null,o,c,d,p,g,s,r,x,y),this.isDataTexture=!0,this.image={data:t,width:e,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}}var nh=new u,df=new u;class va{constructor(t=[],e=[]){this.uuid=ni(),this.bones=t.slice(0),this.boneInverses=e,this.boneMatrices=null,this.previousBoneMatrices=null,this.boneTexture=null,this.previousBoneTexture=null,this.init()}init(){let t=this.bones,e=this.boneInverses;if(this.boneMatrices=new Float32Array(t.length*16),e.length===0)this.calculateInverses();else if(t.length!==e.length){Ce("Skeleton: Number of inverse bone matrices does not match amount of bones."),this.boneInverses=[];for(let n=0,s=this.bones.length;n<s;n++)this.boneInverses.push(new u)}}calculateInverses(){this.boneInverses.length=0;for(let t=0,e=this.bones.length;t<e;t++){let n=new u;if(this.bones[t])n.copy(this.bones[t].matrixWorld).invert();this.boneInverses.push(n)}}pose(){for(let t=0,e=this.bones.length;t<e;t++){let n=this.bones[t];if(n)n.matrixWorld.copy(this.boneInverses[t]).invert()}for(let t=0,e=this.bones.length;t<e;t++){let n=this.bones[t];if(n){if(n.parent&&n.parent.isBone)n.matrix.copy(n.parent.matrixWorld).invert(),n.matrix.multiply(n.matrixWorld);else n.matrix.copy(n.matrixWorld);n.matrix.decompose(n.position,n.quaternion,n.scale)}}}update(){let t=this.bones,e=this.boneInverses,n=this.boneMatrices,s=this.boneTexture;for(let r=0,o=t.length;r<o;r++){let c=t[r]?t[r].matrixWorld:df;nh.multiplyMatrices(c,e[r]),nh.toArray(n,r*16)}if(s!==null)s.needsUpdate=!0}clone(){return new va(this.bones,this.boneInverses)}computeBoneTexture(){let t=Math.sqrt(this.bones.length*4);t=Math.ceil(t/4)*4,t=Math.max(t,4);let e=new Float32Array(t*t*4);e.set(this.boneMatrices);let n=new ve(e,t,t,1023,1015);return n.needsUpdate=!0,this.boneMatrices=e,this.boneTexture=n,this}getBoneByName(t){for(let e=0,n=this.bones.length;e<n;e++){let s=this.bones[e];if(s.name===t)return s}return}dispose(){if(this.boneTexture!==null)this.boneTexture.dispose(),this.boneTexture=null;if(this.previousBoneTexture!==null)this.previousBoneTexture.dispose(),this.previousBoneTexture=null}fromJSON(t,e){this.uuid=t.uuid;for(let n=0,s=t.bones.length;n<s;n++){let r=t.bones[n],o=e[r];if(o===void 0)Ce("Skeleton: No bone found with UUID:",r),o=new ya;this.bones.push(o),this.boneInverses.push(new u().fromArray(t.boneInverses[n]))}return this.init(),this}toJSON(){let t={metadata:{version:4.7,type:"Skeleton",generator:"Skeleton.toJSON"},bones:[],boneInverses:[]};t.uuid=this.uuid;let e=this.bones,n=this.boneInverses;for(let s=0,r=e.length;s<r;s++){let o=e[s];t.bones.push(o.uuid);let c=n[s];t.boneInverses.push(c.toArray())}return t}}class Yn extends m{constructor(t,e,n,s=1){super(t,e,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}toJSON(){let t=super.toJSON();return t.meshPerAttribute=this.meshPerAttribute,t.isInstancedBufferAttribute=!0,t}}var ys=new u,ih=new u,Vr=[],sh=new w,ff=new u,Gs=new l,ks=new K;class ke extends l{constructor(t,e,n){super(t,e),this.isInstancedMesh=!0,this.instanceMatrix=new Yn(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,ff)}computeBoundingBox(){let t=this.geometry,e=this.count;if(this.boundingBox===null)this.boundingBox=new w;if(t.boundingBox===null)t.computeBoundingBox();this.boundingBox.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,ys),sh.copy(t.boundingBox).applyMatrix4(ys),this.boundingBox.union(sh)}computeBoundingSphere(){let t=this.geometry,e=this.count;if(this.boundingSphere===null)this.boundingSphere=new K;if(t.boundingSphere===null)t.computeBoundingSphere();this.boundingSphere.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,ys),ks.copy(t.boundingSphere).applyMatrix4(ys),this.boundingSphere.union(ks)}copy(t,e){return super.copy(t,e),this.instanceMatrix.copy(t.instanceMatrix),this.morphTexture=t.morphTexture!==null?t.morphTexture.clone():null,this.instanceColor=t.instanceColor!==null?t.instanceColor.clone():null,this.count=t.count,this.boundingBox=t.boundingBox!==null?t.boundingBox.clone():null,this.boundingSphere=t.boundingSphere!==null?t.boundingSphere.clone():null,this}getColorAt(t,e){if(this.instanceColor===null)return e.setRGB(1,1,1);else return e.fromArray(this.instanceColor.array,t*3)}getMatrixAt(t,e){return e.fromArray(this.instanceMatrix.array,t*16)}getMorphAt(t,e){let n=e.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,o=t*r+1;for(let c=0;c<n.length;c++)n[c]=s[o+c]}raycast(t,e){let n=this.matrixWorld,s=this.count;if(Gs.geometry=this.geometry,Gs.material=this.material,Gs.material===void 0)return;if(this.boundingSphere===null)this.computeBoundingSphere();if(ks.copy(this.boundingSphere),ks.applyMatrix4(n),t.ray.intersectsSphere(ks)===!1)return;for(let r=0;r<s;r++){this.getMatrixAt(r,ys),ih.multiplyMatrices(n,ys),Gs.matrixWorld=ih,Gs.raycast(t,Vr);for(let o=0,c=Vr.length;o<c;o++){let d=Vr[o];d.instanceId=r,d.object=this,e.push(d)}Vr.length=0}}setColorAt(t,e){if(this.instanceColor===null)this.instanceColor=new Yn(new Float32Array(this.instanceMatrix.count*3).fill(1),3);return e.toArray(this.instanceColor.array,t*3),this}setMatrixAt(t,e){return e.toArray(this.instanceMatrix.array,t*16),this}setMorphAt(t,e){let n=e.morphTargetInfluences,s=n.length+1;if(this.morphTexture===null)this.morphTexture=new ve(new Float32Array(s*this.count),s,this.count,1028,1015);let r=this.morphTexture.source.data.data,o=0;for(let p=0;p<n.length;p++)o+=n[p];let c=this.geometry.morphTargetsRelative?1:1-o,d=s*t;return r[d]=c,r.set(n,d+1),this}updateMorphTargets(){}dispose(){if(super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null)this.instanceColor.dispose();if(this.morphTexture!==null)this.morphTexture.dispose(),this.morphTexture=null}}var Zi=new K,pf=new a(.5,.5),Xr=new i;class dt{constructor(t=new Se,e=new Se,n=new Se,s=new Se,r=new Se,o=new Se){this.planes=[t,e,n,s,r,o]}set(t,e,n,s,r,o){let c=this.planes;return c[0].copy(t),c[1].copy(e),c[2].copy(n),c[3].copy(s),c[4].copy(r),c[5].copy(o),this}copy(t){let e=this.planes;for(let n=0;n<6;n++)e[n].copy(t.planes[n]);return this}setFromProjectionMatrix(t,e=2e3,n=!1){let s=this.planes,r=t.elements,o=r[0],c=r[1],d=r[2],p=r[3],g=r[4],x=r[5],y=r[6],v=r[7],S=r[8],A=r[9],L=r[10],b=r[11],T=r[12],O=r[13],D=r[14],I=r[15];if(s[0].setComponents(p-o,v-g,b-S,I-T).normalize(),s[1].setComponents(p+o,v+g,b+S,I+T).normalize(),s[2].setComponents(p+c,v+x,b+A,I+O).normalize(),s[3].setComponents(p-c,v-x,b-A,I-O).normalize(),n)s[4].setComponents(d,y,L,D).normalize(),s[5].setComponents(p-d,v-y,b-L,I-D).normalize();else if(s[4].setComponents(p-d,v-y,b-L,I-D).normalize(),e===2e3)s[5].setComponents(p+d,v+y,b+L,I+D).normalize();else if(e===2001)s[5].setComponents(d,y,L,D).normalize();else throw Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0){if(t.boundingSphere===null)t.computeBoundingSphere();Zi.copy(t.boundingSphere).applyMatrix4(t.matrixWorld)}else{let e=t.geometry;if(e.boundingSphere===null)e.computeBoundingSphere();Zi.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(Zi)}intersectsSprite(t){Zi.center.set(0,0,0);let e=pf.distanceTo(t.center);return Zi.radius=.7071067811865476+e,Zi.applyMatrix4(t.matrixWorld),this.intersectsSphere(Zi)}intersectsSphere(t){let e=this.planes,n=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(t){let e=this.planes;for(let n=0;n<6;n++){let s=e[n];if(Xr.x=s.normal.x>0?t.max.x:t.min.x,Xr.y=s.normal.y>0?t.max.y:t.min.y,Xr.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(Xr)<0)return!1}return!0}containsPoint(t){let e=this.planes;for(let n=0;n<6;n++)if(e[n].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}}var rh=new u;class _r{constructor(){this.coordinateSystem=2e3,this._frustums=[],this._count=0}setFromArrayCamera(t){let e=t.cameras,n=this._frustums;for(let s=0;s<e.length;s++){let r=e[s];if(rh.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[s]===void 0)n[s]=new dt;n[s].setFromProjectionMatrix(rh,r.coordinateSystem,r.reversedDepth)}return this._count=e.length,this}getFrustum(t){return this._frustums[t]}intersectsObject(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsObject(t))return!0;return!1}intersectsSprite(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSprite(t))return!0;return!1}intersectsSphere(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSphere(t))return!0;return!1}intersectsBox(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsBox(t))return!0;return!1}containsPoint(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].containsPoint(t))return!0;return!1}copy(t){this.coordinateSystem=t.coordinateSystem;let e=this._frustums,n=t._frustums;for(let s=0;s<t._count;s++){if(e[s]===void 0)e[s]=new dt;e[s].copy(n[s])}return this._count=t._count,this}clone(){return new _r().copy(this)}}function xo(t,e){return t-e}function mf(t,e){return t.z-e.z}function gf(t,e){return e.z-t.z}class bu{constructor(){this.index=0,this.pool=[],this.list=[]}push(t,e,n,s){let r=this.pool,o=this.list;if(this.index>=r.length)r.push({start:-1,count:-1,z:-1,index:-1});let c=r[this.index];o.push(c),this.index++,c.start=t,c.count=e,c.z=n,c.index=s}reset(){this.list.length=0,this.index=0}}var Xn=new u,_f=new f(1,1,1),xf=new dt,vf=new _r,Yr=new w,Ji=new K,vo=new i,ah=new i,oh=new i,yf=new i,yo=new bu,kn=new l,ta=[];function Sf(t,e,n=0){let s=e.itemSize;if(t.isInterleavedBufferAttribute||t.array.constructor!==e.array.constructor){let r=t.count;for(let o=0;o<r;o++)for(let c=0;c<s;c++)e.setComponent(o+n,c,t.getComponent(o,c))}else e.array.set(t.array,n*s);e.needsUpdate=!0}function si(t,e){if(t.constructor!==e.constructor){let n=Math.min(t.length,e.length);for(let s=0;s<n;s++)e[s]=t[s]}else{let n=Math.min(t.length,e.length);e.set(new t.constructor(t.buffer,0,n))}}class Kr extends l{constructor(t,e,n=e*2,s){super(new h,s),this.isBatchedMesh=!0,this.perObjectFrustumCulled=!0,this.sortObjects=!0,this.boundingBox=null,this.boundingSphere=null,this.customSort=null,this._instanceInfo=[],this._geometryInfo=[],this._availableInstanceIds=[],this._availableGeometryIds=[],this._nextIndexStart=0,this._nextVertexStart=0,this._geometryCount=0,this._visibilityChanged=!0,this._geometryInitialized=!1,this._maxInstanceCount=t,this._maxVertexCount=e,this._maxIndexCount=n,this._multiDrawCounts=new Int32Array(t),this._multiDrawStarts=new Int32Array(t),this._multiDrawCount=0,this._multiDrawBytesPerElement=1,this._mergedDrawCounts=new Int32Array(t),this._mergedDrawStarts=new Int32Array(t),this._mergedDrawInstanceCounts=new Int32Array(t),this._mergedDrawCount=0,this._matricesTexture=null,this._indirectTexture=null,this._colorsTexture=null,this._previousMatricesTexture=null,this._initMatricesTexture(),this._initIndirectTexture()}get maxInstanceCount(){return this._maxInstanceCount}get instanceCount(){return this._instanceInfo.length-this._availableInstanceIds.length}get unusedVertexCount(){return this._maxVertexCount-this._nextVertexStart}get unusedIndexCount(){return this._maxIndexCount-this._nextIndexStart}_initMatricesTexture(){let t=Math.sqrt(this._maxInstanceCount*4);t=Math.ceil(t/4)*4,t=Math.max(t,4);let e=new Float32Array(t*t*4),n=new ve(e,t,t,1023,1015);this._matricesTexture=n}_initIndirectTexture(){let t=Math.sqrt(this._maxInstanceCount);t=Math.ceil(t);let e=new Uint32Array(t*t),n=new ve(e,t,t,1029,1014);this._indirectTexture=n}_initColorsTexture(){let t=Math.sqrt(this._maxInstanceCount);t=Math.ceil(t);let e=new Float32Array(t*t*4).fill(1),n=new ve(e,t,t,1023,1015);n.colorSpace=ne.workingColorSpace,this._colorsTexture=n}_initializeGeometry(t){let e=this.geometry,n=this._maxVertexCount,s=this._maxIndexCount;if(this._geometryInitialized===!1){for(let r in t.attributes){let o=t.getAttribute(r),{array:c,itemSize:d,normalized:p}=o,g=new c.constructor(n*d),x=new m(g,d,p);e.setAttribute(r,x)}if(t.getIndex()!==null){let r=n>65535?new Uint32Array(s):new Uint16Array(s);e.setIndex(new m(r,1))}this._geometryInitialized=!0}}_validateGeometry(t){let e=this.geometry;if(Boolean(t.getIndex())!==Boolean(e.getIndex()))throw Error('THREE.BatchedMesh: All geometries must consistently have "index".');for(let n in e.attributes){if(!t.hasAttribute(n))throw Error(`THREE.BatchedMesh: Added geometry missing "${n}". All geometries must have consistent attributes.`);let s=t.getAttribute(n),r=e.getAttribute(n);if(s.itemSize!==r.itemSize||s.normalized!==r.normalized)throw Error(`THREE.BatchedMesh: Added geometry attribute "${n}" has an inconsistent itemSize or normalized value.`)}}validateInstanceId(t){let e=this._instanceInfo;if(t<0||t>=e.length||e[t].active===!1)throw Error(`THREE.BatchedMesh: Invalid instanceId ${t}. Instance is either out of range or has been deleted.`)}validateGeometryId(t){let e=this._geometryInfo;if(t<0||t>=e.length||e[t].active===!1)throw Error(`THREE.BatchedMesh: Invalid geometryId ${t}. Geometry is either out of range or has been deleted.`)}setCustomSort(t){return this.customSort=t,this}computeBoundingBox(){if(this.boundingBox===null)this.boundingBox=new w;let t=this.boundingBox,e=this._instanceInfo;t.makeEmpty();for(let n=0,s=e.length;n<s;n++){if(e[n].active===!1)continue;let r=e[n].geometryIndex;this.getMatrixAt(n,Xn),this.getBoundingBoxAt(r,Yr).applyMatrix4(Xn),t.union(Yr)}}computeBoundingSphere(){if(this.boundingSphere===null)this.boundingSphere=new K;let t=this.boundingSphere,e=this._instanceInfo;t.makeEmpty();for(let n=0,s=e.length;n<s;n++){if(e[n].active===!1)continue;let r=e[n].geometryIndex;this.getMatrixAt(n,Xn),this.getBoundingSphereAt(r,Ji).applyMatrix4(Xn),t.union(Ji)}}addInstance(t){if(this._instanceInfo.length>=this.maxInstanceCount&&this._availableInstanceIds.length===0)throw Error("THREE.BatchedMesh: Maximum item count reached.");let n={visible:!0,active:!0,geometryIndex:t},s=null;if(this._availableInstanceIds.length>0)this._availableInstanceIds.sort(xo),s=this._availableInstanceIds.shift(),this._instanceInfo[s]=n;else s=this._instanceInfo.length,this._instanceInfo.push(n);let r=this._matricesTexture;Xn.identity().toArray(r.image.data,s*16),r.needsUpdate=!0;let o=this._colorsTexture;if(o)_f.toArray(o.image.data,s*4),o.needsUpdate=!0;return this._visibilityChanged=!0,s}addGeometry(t,e=-1,n=-1){this._initializeGeometry(t),this._validateGeometry(t);let s={vertexStart:-1,vertexCount:-1,reservedVertexCount:-1,indexStart:-1,indexCount:-1,reservedIndexCount:-1,start:-1,count:-1,boundingBox:null,boundingSphere:null,active:!0},r=this._geometryInfo;s.vertexStart=this._nextVertexStart,s.reservedVertexCount=e===-1?t.getAttribute("position").count:e;let o=t.getIndex();if(o!==null)s.indexStart=this._nextIndexStart,s.reservedIndexCount=n===-1?o.count:n;if(s.indexStart!==-1&&s.indexStart+s.reservedIndexCount>this._maxIndexCount||s.vertexStart+s.reservedVertexCount>this._maxVertexCount)throw Error("THREE.BatchedMesh: Reserved space request exceeds the maximum buffer size.");let d;if(this._availableGeometryIds.length>0)this._availableGeometryIds.sort(xo),d=this._availableGeometryIds.shift(),r[d]=s;else d=this._geometryCount,this._geometryCount++,r.push(s);return this.setGeometryAt(d,t),this._nextIndexStart=s.indexStart+s.reservedIndexCount,this._nextVertexStart=s.vertexStart+s.reservedVertexCount,d}setGeometryAt(t,e){if(t>=this._geometryCount)throw Error("THREE.BatchedMesh: Maximum geometry count reached.");this._validateGeometry(e);let n=this.geometry,s=n.getIndex()!==null,r=n.getIndex(),o=e.getIndex(),c=this._geometryInfo[t];if(s&&o.count>c.reservedIndexCount||e.attributes.position.count>c.reservedVertexCount)throw Error("THREE.BatchedMesh: Reserved space not large enough for provided geometry.");let{vertexStart:d,reservedVertexCount:p}=c;c.vertexCount=e.getAttribute("position").count;for(let g in n.attributes){let x=e.getAttribute(g),y=n.getAttribute(g);Sf(x,y,d);let v=x.itemSize;for(let S=x.count,A=p;S<A;S++){let L=d+S;for(let b=0;b<v;b++)y.setComponent(L,b,0)}y.needsUpdate=!0,y.addUpdateRange(d*v,p*v)}if(s){let{indexStart:g,reservedIndexCount:x}=c;c.indexCount=e.getIndex().count;for(let y=0;y<o.count;y++)r.setX(g+y,d+o.getX(y));for(let y=o.count,v=x;y<v;y++)r.setX(g+y,d);r.needsUpdate=!0,r.addUpdateRange(g,c.reservedIndexCount)}if(c.start=s?c.indexStart:c.vertexStart,c.count=s?c.indexCount:c.vertexCount,c.boundingBox=null,e.boundingBox!==null)c.boundingBox=e.boundingBox.clone();if(c.boundingSphere=null,e.boundingSphere!==null)c.boundingSphere=e.boundingSphere.clone();return this._visibilityChanged=!0,t}deleteGeometry(t){let e=this._geometryInfo;if(t>=e.length||e[t].active===!1)return this;let n=this._instanceInfo;for(let s=0,r=n.length;s<r;s++)if(n[s].active&&n[s].geometryIndex===t)this.deleteInstance(s);return e[t].active=!1,this._availableGeometryIds.push(t),this._visibilityChanged=!0,this}deleteInstance(t){return this.validateInstanceId(t),this._instanceInfo[t].active=!1,this._availableInstanceIds.push(t),this._visibilityChanged=!0,this}optimize(){let t=0,e=0,n=this._geometryInfo,s=n.map((o,c)=>c).sort((o,c)=>n[o].vertexStart-n[c].vertexStart),r=this.geometry;for(let o=0,c=n.length;o<c;o++){let d=s[o],p=n[d];if(p.active===!1)continue;if(r.index!==null){if(p.indexStart!==e){let{indexStart:g,vertexStart:x,reservedIndexCount:y}=p,v=r.index,S=v.array,A=t-x;for(let L=g;L<g+y;L++)S[L]=S[L]+A;v.array.copyWithin(e,g,g+y),v.addUpdateRange(e,y),v.needsUpdate=!0,p.indexStart=e}e+=p.reservedIndexCount}if(p.vertexStart!==t){let{vertexStart:g,reservedVertexCount:x}=p,y=r.attributes;for(let v in y){let S=y[v],{array:A,itemSize:L}=S;A.copyWithin(t*L,g*L,(g+x)*L),S.addUpdateRange(t*L,x*L),S.needsUpdate=!0}p.vertexStart=t}t+=p.reservedVertexCount,p.start=r.index?p.indexStart:p.vertexStart}return this._nextIndexStart=e,this._nextVertexStart=t,this._visibilityChanged=!0,this}getBoundingBoxAt(t,e){if(t>=this._geometryCount)return null;let n=this.geometry,s=this._geometryInfo[t];if(s.boundingBox===null){let r=new w,o=n.index,c=n.attributes.position;for(let d=s.start,p=s.start+s.count;d<p;d++){let g=d;if(o)g=o.getX(g);r.expandByPoint(vo.fromBufferAttribute(c,g))}s.boundingBox=r}return e.copy(s.boundingBox),e}getBoundingSphereAt(t,e){if(t>=this._geometryCount)return null;let n=this.geometry,s=this._geometryInfo[t];if(s.boundingSphere===null){let r=new K;this.getBoundingBoxAt(t,Yr),Yr.getCenter(r.center);let o=n.index,c=n.attributes.position,d=0;for(let p=s.start,g=s.start+s.count;p<g;p++){let x=p;if(o)x=o.getX(x);vo.fromBufferAttribute(c,x),d=Math.max(d,r.center.distanceToSquared(vo))}r.radius=Math.sqrt(d),s.boundingSphere=r}return e.copy(s.boundingSphere),e}setMatrixAt(t,e){this.validateInstanceId(t);let n=this._matricesTexture,s=this._matricesTexture.image.data;return e.toArray(s,t*16),n.needsUpdate=!0,this}getMatrixAt(t,e){return this.validateInstanceId(t),e.fromArray(this._matricesTexture.image.data,t*16)}setColorAt(t,e){if(this.validateInstanceId(t),this._colorsTexture===null)this._initColorsTexture();return e.toArray(this._colorsTexture.image.data,t*4),this._colorsTexture.needsUpdate=!0,this}getColorAt(t,e){if(this.validateInstanceId(t),this._colorsTexture===null)if(e.isVector4)return e.set(1,1,1,1);else return e.setRGB(1,1,1);else return e.fromArray(this._colorsTexture.image.data,t*4)}setVisibleAt(t,e){if(this.validateInstanceId(t),this._instanceInfo[t].visible===e)return this;return this._instanceInfo[t].visible=e,this._visibilityChanged=!0,this}getVisibleAt(t){return this.validateInstanceId(t),this._instanceInfo[t].visible}setGeometryIdAt(t,e){return this.validateInstanceId(t),this.validateGeometryId(e),this._instanceInfo[t].geometryIndex=e,this._visibilityChanged=!0,this}getGeometryIdAt(t){return this.validateInstanceId(t),this._instanceInfo[t].geometryIndex}getGeometryRangeAt(t,e={}){this.validateGeometryId(t);let n=this._geometryInfo[t];return e.vertexStart=n.vertexStart,e.vertexCount=n.vertexCount,e.reservedVertexCount=n.reservedVertexCount,e.indexStart=n.indexStart,e.indexCount=n.indexCount,e.reservedIndexCount=n.reservedIndexCount,e.start=n.start,e.count=n.count,e}setInstanceCount(t){let e=this._availableInstanceIds,n=this._instanceInfo;e.sort(xo);while(e[e.length-1]===n.length-1)n.pop(),e.pop();if(t<n.length)throw Error(`THREE.BatchedMesh: Instance ids outside the range ${t} are being used. Cannot shrink instance count.`);let s=new Int32Array(t),r=new Int32Array(t);si(this._multiDrawCounts,s),si(this._multiDrawStarts,r),this._multiDrawCounts=s,this._multiDrawStarts=r;let o=new Int32Array(t),c=new Int32Array(t),d=new Int32Array(t);si(this._mergedDrawCounts,o),si(this._mergedDrawStarts,c),si(this._mergedDrawInstanceCounts,d),this._mergedDrawCounts=o,this._mergedDrawStarts=c,this._mergedDrawInstanceCounts=d,this._maxInstanceCount=t;let p=this._indirectTexture,g=this._matricesTexture,x=this._colorsTexture;if(p.dispose(),this._initIndirectTexture(),si(p.image.data,this._indirectTexture.image.data),g.dispose(),this._initMatricesTexture(),si(g.image.data,this._matricesTexture.image.data),x)x.dispose(),this._initColorsTexture(),si(x.image.data,this._colorsTexture.image.data);if(this._previousMatricesTexture!==null)this._previousMatricesTexture.dispose(),this._previousMatricesTexture=null}setGeometrySize(t,e){let n=[...this._geometryInfo].filter((c)=>c.active);if(Math.max(...n.map((c)=>c.vertexStart+c.reservedVertexCount))>t)throw Error(`THREE.BatchedMesh: Geometry vertex values are being used outside the range ${t}. Cannot shrink further.`);if(this.geometry.index){if(Math.max(...n.map((d)=>d.indexStart+d.reservedIndexCount))>e)throw Error(`THREE.BatchedMesh: Geometry index values are being used outside the range ${e}. Cannot shrink further.`)}let r=this.geometry;if(r.dispose(),this._maxVertexCount=t,this._maxIndexCount=e,this._geometryInitialized)this._geometryInitialized=!1,this.geometry=new h,this._initializeGeometry(r);let o=this.geometry;if(r.index)si(r.index.array,o.index.array);for(let c in r.attributes)si(r.attributes[c].array,o.attributes[c].array);this._visibilityChanged=!0}raycast(t,e){let n=this._instanceInfo,s=this._geometryInfo,r=this.matrixWorld,o=this.geometry;if(kn.material=this.material,kn.geometry.index=o.index,kn.geometry.attributes=o.attributes,kn.geometry.boundingBox===null)kn.geometry.boundingBox=new w;if(kn.geometry.boundingSphere===null)kn.geometry.boundingSphere=new K;for(let c=0,d=n.length;c<d;c++){if(!n[c].visible||!n[c].active)continue;let p=n[c].geometryIndex,g=s[p];kn.geometry.setDrawRange(g.start,g.count),this.getMatrixAt(c,kn.matrixWorld).premultiply(r),this.getBoundingBoxAt(p,kn.geometry.boundingBox),this.getBoundingSphereAt(p,kn.geometry.boundingSphere),kn.raycast(t,ta);for(let x=0,y=ta.length;x<y;x++){let v=ta[x];v.object=this,v.batchId=c,e.push(v)}ta.length=0}kn.material=null,kn.geometry.index=null,kn.geometry.attributes={},kn.geometry.setDrawRange(0,1/0)}copy(t){if(super.copy(t),this.geometry=t.geometry.clone(),this.perObjectFrustumCulled=t.perObjectFrustumCulled,this.sortObjects=t.sortObjects,this.boundingBox=t.boundingBox!==null?t.boundingBox.clone():null,this.boundingSphere=t.boundingSphere!==null?t.boundingSphere.clone():null,this._geometryInfo=t._geometryInfo.map((e)=>({...e,boundingBox:e.boundingBox!==null?e.boundingBox.clone():null,boundingSphere:e.boundingSphere!==null?e.boundingSphere.clone():null})),this._instanceInfo=t._instanceInfo.map((e)=>({...e})),this._availableInstanceIds=t._availableInstanceIds.slice(),this._availableGeometryIds=t._availableGeometryIds.slice(),this._nextIndexStart=t._nextIndexStart,this._nextVertexStart=t._nextVertexStart,this._geometryCount=t._geometryCount,this._maxInstanceCount=t._maxInstanceCount,this._maxVertexCount=t._maxVertexCount,this._maxIndexCount=t._maxIndexCount,this._geometryInitialized=t._geometryInitialized,this._multiDrawCounts=t._multiDrawCounts.slice(),this._multiDrawStarts=t._multiDrawStarts.slice(),this._multiDrawBytesPerElement=t._multiDrawBytesPerElement,this._mergedDrawCounts=t._mergedDrawCounts.slice(),this._mergedDrawStarts=t._mergedDrawStarts.slice(),this._mergedDrawInstanceCounts=t._mergedDrawInstanceCounts.slice(),this._indirectTexture=t._indirectTexture.clone(),this._indirectTexture.image.data=this._indirectTexture.image.data.slice(),this._matricesTexture=t._matricesTexture.clone(),this._matricesTexture.image.data=this._matricesTexture.image.data.slice(),t._colorsTexture!==null)this._colorsTexture=t._colorsTexture.clone(),this._colorsTexture.image.data=this._colorsTexture.image.data.slice();else this._colorsTexture=null;return this}dispose(){if(super.dispose(),this.geometry.dispose(),this._matricesTexture.dispose(),this._matricesTexture=null,this._indirectTexture.dispose(),this._indirectTexture=null,this._colorsTexture!==null)this._colorsTexture.dispose(),this._colorsTexture=null;if(this._previousMatricesTexture!==null)this._previousMatricesTexture.dispose(),this._previousMatricesTexture=null}_updateDrawParameters(t,e,n,s="multiDraw"){if(!this._visibilityChanged&&!this.perObjectFrustumCulled&&!this.sortObjects)return;let r=e.getIndex(),o=r===null?1:r.array.BYTES_PER_ELEMENT,c=1;if(n.wireframe)c=2,o=e.attributes.position.count>65535?4:2;let d=this._instanceInfo,p=this._multiDrawStarts,g=this._multiDrawCounts,x=this._mergedDrawStarts,y=this._mergedDrawCounts,v=this._mergedDrawInstanceCounts,S=this._geometryInfo,A=this.perObjectFrustumCulled,L=this._indirectTexture,b=L.image.data,T=t.isArrayCamera?vf:xf;if(A)if(t.isArrayCamera)T.setFromArrayCamera(t);else Xn.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse).multiply(this.matrixWorld),T.setFromProjectionMatrix(Xn,t.coordinateSystem,t.reversedDepth);let O=0,D=0;if(this.sortObjects){Xn.copy(this.matrixWorld).invert(),ah.setFromMatrixPosition(t.matrixWorld).applyMatrix4(Xn),oh.set(0,0,-1).transformDirection(t.matrixWorld).transformDirection(Xn);for(let W=0,E=d.length;W<E;W++)if(d[W].visible&&d[W].active){let N=d[W].geometryIndex;this.getMatrixAt(W,Xn),this.getBoundingSphereAt(N,Ji).applyMatrix4(Xn);let Y=!1;if(A)Y=!T.intersectsSphere(Ji);if(!Y){let at=S[N],Q=yf.subVectors(Ji.center,ah).dot(oh);yo.push(at.start,at.count,Q,W)}}let I=yo.list,k=this.customSort;if(k===null)I.sort(n.transparent?gf:mf);else k.call(this,I,t);for(let W=0,E=I.length;W<E;W++){let N=I[W],Y=N.start*o*c,at=N.count*c;if(s==="merged")if(D>0&&x[D-1]===Y&&y[D-1]===at)v[D-1]++;else x[D]=Y,y[D]=at,v[D]=1,D++;else p[O]=Y,g[O]=at;b[O]=N.index,O++}yo.reset()}else for(let I=0,k=d.length;I<k;I++)if(d[I].visible&&d[I].active){let W=d[I].geometryIndex,E=!1;if(A)this.getMatrixAt(I,Xn),this.getBoundingSphereAt(W,Ji).applyMatrix4(Xn),E=!T.intersectsSphere(Ji);if(!E){let N=S[W],Y=N.start*o*c,at=N.count*c;if(s==="merged")if(D>0&&x[D-1]===Y&&y[D-1]===at)v[D-1]++;else x[D]=Y,y[D]=at,v[D]=1,D++;else p[O]=Y,g[O]=at;b[O]=I,O++}}L.needsUpdate=!0,this._multiDrawCount=O,this._mergedDrawCount=D,this._multiDrawBytesPerElement=o,this._visibilityChanged=!1}onBeforeRender(t,e,n,s,r){if(t.isWebGPURenderer===!0){if(this._visibilityChanged||this.perObjectFrustumCulled||this.sortObjects)this._indirectTexture.needsUpdate=!0}else this._updateDrawParameters(n,s,r)}onBeforeShadow(t,e,n,s,r,o){if(t.isWebGPURenderer!==!0)this._updateDrawParameters(s,r,o)}}class Ae extends nt{constructor(t){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new f(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.linewidth=t.linewidth,this.linecap=t.linecap,this.linejoin=t.linejoin,this.fog=t.fog,this}}var ua=new i,_a=new i,lh=new u,Hs=new it,ea=new K,So=new i,ch=new i;class bt extends he{constructor(t=new h,e=new Ae){super(),this.isLine=!0,this.type="Line",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){if(super.copy(t,e),t.morphTargetInfluences!==void 0)this.morphTargetInfluences=t.morphTargetInfluences.slice();else this.morphTargetInfluences=void 0;if(t.morphTargetDictionary!==void 0)this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary);else this.morphTargetDictionary=void 0;return this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,n=[0];for(let s=1,r=e.count;s<r;s++)ua.fromBufferAttribute(e,s-1),_a.fromBufferAttribute(e,s),n[s]=n[s-1],n[s]+=ua.distanceTo(_a);t.setAttribute("lineDistance",new U(n,1))}else Ce("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.matrixWorld,r=t.params.Line.threshold,o=n.drawRange;if(n.boundingSphere===null)n.computeBoundingSphere();if(ea.copy(n.boundingSphere),ea.applyMatrix4(s),ea.radius+=r,t.ray.intersectsSphere(ea)===!1)return;lh.copy(s).invert(),Hs.copy(t.ray).applyMatrix4(lh);let c=r/((this.scale.x+this.scale.y+this.scale.z)/3),d=c*c,p=this.isLineSegments?2:1,g=n.index,y=n.attributes.position;if(g!==null){let v=Math.max(0,o.start),S=Math.min(g.count,o.start+o.count);for(let A=v,L=S-1;A<L;A+=p){let b=g.getX(A),T=g.getX(A+1),O=na(this,t,Hs,d,b,T,A);if(O)e.push(O)}if(this.isLineLoop){let A=g.getX(S-1),L=g.getX(v),b=na(this,t,Hs,d,A,L,S-1);if(b)e.push(b)}}else{let v=Math.max(0,o.start),S=Math.min(y.count,o.start+o.count);for(let A=v,L=S-1;A<L;A+=p){let b=na(this,t,Hs,d,A,A+1,A);if(b)e.push(b)}if(this.isLineLoop){let A=na(this,t,Hs,d,S-1,v,S-1);if(A)e.push(A)}}}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let c=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[c]=r}}}}}function na(t,e,n,s,r,o,c){let d=t.geometry.attributes.position;if(ua.fromBufferAttribute(d,r),_a.fromBufferAttribute(d,o),n.distanceSqToSegment(ua,_a,So,ch)>s)return;So.applyMatrix4(t.matrixWorld);let g=e.ray.origin.distanceTo(So);if(g<e.near||g>e.far)return;return{distance:g,point:ch.clone().applyMatrix4(t.matrixWorld),index:c,face:null,faceIndex:null,barycoord:null,object:t}}var hh=new i,uh=new i;class Ne extends bt{constructor(t,e){super(t,e),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let t=this.geometry;if(t.index===null){let e=t.attributes.position,n=[];for(let s=0,r=e.count;s<r;s+=2)hh.fromBufferAttribute(e,s),uh.fromBufferAttribute(e,s+1),n[s]=s===0?0:n[s-1],n[s+1]=n[s]+hh.distanceTo(uh);t.setAttribute("lineDistance",new U(n,1))}else Ce("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}}class Nn extends bt{constructor(t,e){super(t,e),this.isLineLoop=!0,this.type="LineLoop"}}class gn extends nt{constructor(t){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new f(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.size=t.size,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}}var dh=new u,Ro=new it,ia=new K,sa=new i;class He extends he{constructor(t=new h,e=new gn){super(),this.isPoints=!0,this.type="Points",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(t,e){if(super.copy(t,e),t.morphTargetInfluences!==void 0)this.morphTargetInfluences=t.morphTargetInfluences.slice();else this.morphTargetInfluences=void 0;if(t.morphTargetDictionary!==void 0)this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary);else this.morphTargetDictionary=void 0;return this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.matrixWorld,r=t.params.Points.threshold,o=n.drawRange;if(n.boundingSphere===null)n.computeBoundingSphere();if(ia.copy(n.boundingSphere),ia.applyMatrix4(s),ia.radius+=r,t.ray.intersectsSphere(ia)===!1)return;dh.copy(s).invert(),Ro.copy(t.ray).applyMatrix4(dh);let c=r/((this.scale.x+this.scale.y+this.scale.z)/3),d=c*c,p=n.index,x=n.attributes.position;if(p!==null){let y=Math.max(0,o.start),v=Math.min(p.count,o.start+o.count);for(let S=y,A=v;S<A;S++){let L=p.getX(S);sa.fromBufferAttribute(x,L),fh(sa,L,d,s,t,e,this)}}else{let y=Math.max(0,o.start),v=Math.min(x.count,o.start+o.count);for(let S=y,A=v;S<A;S++)sa.fromBufferAttribute(x,S),fh(sa,S,d,s,t,e,this)}}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,o=s.length;r<o;r++){let c=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[c]=r}}}}}function fh(t,e,n,s,r,o,c){let d=Ro.distanceSqToPoint(t);if(d<n){let p=new i;Ro.closestPointToPoint(t,p),p.applyMatrix4(s);let g=r.ray.origin.distanceTo(p);if(g<r.near||g>r.far)return;o.push({distance:g,distanceToRay:Math.sqrt(d),point:p,index:e,face:null,faceIndex:null,barycoord:null,object:c})}}class bn extends Z{constructor(t=[],e,n,s,r,o,c,d,p,g,x,y){super(null,o,c,d,p,g,s,r,x,y),this.isCompressedTexture=!0,this.image={width:e,height:n},this.mipmaps=t,this.flipY=!1,this.generateMipmaps=!1}}class Na extends Z{constructor(t=[],e=301,n,s,r,o,c,d,p,g){super(t,e,n,s,r,o,c,d,p,g),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}}class en extends Z{constructor(t,e,n,s,r,o,c,d,p){super(t,e,n,s,r,o,c,d,p),this.isCanvasTexture=!0,this.needsUpdate=!0}}class Oi extends Z{constructor(t,e,n=1014,s,r,o,c=1003,d=1003,p,g=1026,x=1){if(g!==1026&&g!==1027)throw Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let y={width:t,height:e,depth:x};super(y,s,r,o,c,d,g,n,p),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.source=new nr(Object.assign({},t.image)),this.compareFunction=t.compareFunction,this}toJSON(t){let e=super.toJSON(t);return e.compareFunction=this.compareFunction,e}}class Da extends Oi{constructor(t,e=1014,n=301,s,r,o=1003,c=1003,d,p=1026){let g={width:t,height:t,depth:1},x=[g,g,g,g,g,g];super(t,t,e,n,s,r,o,c,d,p),this.image=x,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(t){this.image=t}}class Ua extends Z{constructor(t=null){super(),this.sourceTexture=t,this.isExternalTexture=!0}copy(t){return super.copy(t),this.sourceTexture=t.sourceTexture,this}}class Lt extends h{constructor(t=1,e=1,n=1,s=1,r=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:n,widthSegments:s,heightSegments:r,depthSegments:o};let c=this;s=Math.floor(s),r=Math.floor(r),o=Math.floor(o);let d=[],p=[],g=[],x=[],y=0,v=0;S("z","y","x",-1,-1,n,e,t,o,r,0),S("z","y","x",1,-1,n,e,-t,o,r,1),S("x","z","y",1,1,t,n,e,s,o,2),S("x","z","y",1,-1,t,n,-e,s,o,3),S("x","y","z",1,-1,t,e,n,s,r,4),S("x","y","z",-1,-1,t,e,-n,s,r,5),this.setIndex(d),this.setAttribute("position",new U(p,3)),this.setAttribute("normal",new U(g,3)),this.setAttribute("uv",new U(x,2));function S(A,L,b,T,O,D,I,k,W,E,N){let Y=D/W,at=I/E,Q=D/2,gt=I/2,Nt=k/2,q=W+1,Mt=E+1,Et=0,pt=0,kt=new i;for(let vt=0;vt<Mt;vt++){let It=vt*at-gt;for(let Ot=0;Ot<q;Ot++){let de=Ot*Y-Q;kt[A]=de*T,kt[L]=It*O,kt[b]=Nt,p.push(kt.x,kt.y,kt.z),kt[A]=0,kt[L]=0,kt[b]=k>0?1:-1,g.push(kt.x,kt.y,kt.z),x.push(Ot/W),x.push(1-vt/E),Et+=1}}for(let vt=0;vt<E;vt++)for(let It=0;It<W;It++){let Ot=y+It+q*vt,de=y+It+q*(vt+1),wt=y+(It+1)+q*(vt+1),zt=y+(It+1)+q*vt;d.push(Ot,de,zt),d.push(de,wt,zt),pt+=6}c.addGroup(v,pt,N),v+=pt,y+=Et}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Lt(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}}class ur extends h{constructor(t=1,e=32,n=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:t,segments:e,thetaStart:n,thetaLength:s},e=Math.max(3,e);let r=[],o=[],c=[],d=[],p=new i,g=new a;o.push(0,0,0),c.push(0,0,1),d.push(.5,.5);for(let x=0,y=3;x<=e;x++,y+=3){let v=n+x/e*s;p.x=t*Math.cos(v),p.y=t*Math.sin(v),o.push(p.x,p.y,p.z),c.push(0,0,1),g.x=(o[y]/t+1)/2,g.y=(o[y+1]/t+1)/2,d.push(g.x,g.y)}for(let x=1;x<=e;x++)r.push(x,x+1,0);this.setIndex(r),this.setAttribute("position",new U(o,3)),this.setAttribute("normal",new U(c,3)),this.setAttribute("uv",new U(d,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new ur(t.radius,t.segments,t.thetaStart,t.thetaLength)}}class Pi extends h{constructor(t=1,e=1,n=1,s=32,r=1,o=!1,c=0,d=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:n,radialSegments:s,heightSegments:r,openEnded:o,thetaStart:c,thetaLength:d};let p=this;s=Math.floor(s),r=Math.floor(r);let g=[],x=[],y=[],v=[],S=0,A=[],L=n/2,b=0;if(T(),o===!1){if(t>0)O(!0);if(e>0)O(!1)}this.setIndex(g),this.setAttribute("position",new U(x,3)),this.setAttribute("normal",new U(y,3)),this.setAttribute("uv",new U(v,2));function T(){let D=new i,I=new i,k=0,W=(e-t)/n;for(let E=0;E<=r;E++){let N=[],Y=E/r,at=Y*(e-t)+t;for(let Q=0;Q<=s;Q++){let gt=Q/s,Nt=gt*d+c,q=Math.sin(Nt),Mt=Math.cos(Nt);I.x=at*q,I.y=-Y*n+L,I.z=at*Mt,x.push(I.x,I.y,I.z),D.set(q,W,Mt).normalize(),y.push(D.x,D.y,D.z),v.push(gt,1-Y),N.push(S++)}A.push(N)}for(let E=0;E<s;E++)for(let N=0;N<r;N++){let Y=A[N][E],at=A[N+1][E],Q=A[N+1][E+1],gt=A[N][E+1];if(t>0||N!==0)g.push(Y,at,gt),k+=3;if(e>0||N!==r-1)g.push(at,Q,gt),k+=3}p.addGroup(b,k,0),b+=k}function O(D){let I=S,k=new a,W=new i,E=0,N=D===!0?t:e,Y=D===!0?1:-1;for(let Q=1;Q<=s;Q++)x.push(0,L*Y,0),y.push(0,Y,0),v.push(.5,.5),S++;let at=S;for(let Q=0;Q<=s;Q++){let Nt=Q/s*d+c,q=Math.cos(Nt),Mt=Math.sin(Nt);W.x=N*Mt,W.y=L*Y,W.z=N*q,x.push(W.x,W.y,W.z),y.push(0,Y,0),k.x=q*.5+.5,k.y=Mt*.5*Y+.5,v.push(k.x,k.y),S++}for(let Q=0;Q<s;Q++){let gt=I+Q,Nt=at+Q;if(D===!0)g.push(Nt,Nt+1,gt);else g.push(Nt+1,Nt,gt);E+=3}p.addGroup(b,E,D===!0?1:2),b+=E}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Pi(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}}class xa extends Pi{constructor(t=1,e=1,n=32,s=1,r=!1,o=0,c=Math.PI*2){super(0,t,e,n,s,r,o,c),this.type="ConeGeometry",this.parameters={radius:t,height:e,radialSegments:n,heightSegments:s,openEnded:r,thetaStart:o,thetaLength:c}}static fromJSON(t){return new xa(t.radius,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}}class Kn{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){Ce("Curve: .getPoint() not implemented.")}getPointAt(t,e){let n=this.getUtoTmapping(t);return this.getPoint(n,e)}getPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPoint(n/t));return e}getSpacedPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPointAt(n/t));return e}getLength(){let t=this.getLengths();return t[t.length-1]}getLengths(t=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===t+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let e=[],n,s=this.getPoint(0),r=0;e.push(0);for(let o=1;o<=t;o++)n=this.getPoint(o/t),r+=n.distanceTo(s),e.push(r),s=n;return this.cacheArcLengths=e,e}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(t,e=null){let n=this.getLengths(),s=0,r=n.length,o;if(e)o=e;else o=t*n[r-1];let c=0,d=r-1,p;while(c<=d)if(s=Math.floor(c+(d-c)/2),p=n[s]-o,p<0)c=s+1;else if(p>0)d=s-1;else{d=s;break}if(s=d,n[s]===o)return s/(r-1);let g=n[s],y=n[s+1]-g,v=(o-g)/y;return(s+v)/(r-1)}getTangent(t,e){let s=t-1e-4,r=t+1e-4;if(s<0)s=0;if(r>1)r=1;let o=this.getPoint(s),c=this.getPoint(r),d=e||(o.isVector2?new a:new i);return d.copy(c).sub(o).normalize(),d}getTangentAt(t,e){let n=this.getUtoTmapping(t);return this.getTangent(n,e)}computeFrenetFrames(t,e=!1){let n=new i,s=[],r=[],o=[],c=new i,d=new u;for(let v=0;v<=t;v++){let S=v/t;s[v]=this.getTangentAt(S,new i)}r[0]=new i,o[0]=new i;let p=Number.MAX_VALUE,g=Math.abs(s[0].x),x=Math.abs(s[0].y),y=Math.abs(s[0].z);if(g<=p)p=g,n.set(1,0,0);if(x<=p)p=x,n.set(0,1,0);if(y<=p)n.set(0,0,1);c.crossVectors(s[0],n).normalize(),r[0].crossVectors(s[0],c),o[0].crossVectors(s[0],r[0]);for(let v=1;v<=t;v++){if(r[v]=r[v-1].clone(),o[v]=o[v-1].clone(),c.crossVectors(s[v-1],s[v]),c.length()>Number.EPSILON){c.normalize();let S=Math.acos(Xe(s[v-1].dot(s[v]),-1,1));r[v].applyMatrix4(d.makeRotationAxis(c,S))}o[v].crossVectors(s[v],r[v])}if(e===!0){let v=Math.acos(Xe(r[0].dot(r[t]),-1,1));if(v/=t,s[0].dot(c.crossVectors(r[0],r[t]))>0)v=-v;for(let S=1;S<=t;S++)r[S].applyMatrix4(d.makeRotationAxis(s[S],v*S)),o[S].crossVectors(s[S],r[S])}return{tangents:s,normals:r,binormals:o}}clone(){return new this.constructor().copy(this)}copy(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let t={metadata:{version:4.7,type:"Curve",generator:"Curve.toJSON"}};return t.arcLengthDivisions=this.arcLengthDivisions,t.type=this.type,t}fromJSON(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}}class xr extends Kn{constructor(t=0,e=0,n=1,s=1,r=0,o=Math.PI*2,c=!1,d=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=t,this.aY=e,this.xRadius=n,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=o,this.aClockwise=c,this.aRotation=d}getPoint(t,e=new a){let n=e,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,o=Math.abs(r)<Number.EPSILON;while(r<0)r+=s;while(r>s)r-=s;if(r<Number.EPSILON)if(o)r=0;else r=s;if(this.aClockwise===!0&&!o)if(r===s)r=-s;else r=r-s;let c=this.aStartAngle+t*r,d=this.aX+this.xRadius*Math.cos(c),p=this.aY+this.yRadius*Math.sin(c);if(this.aRotation!==0){let g=Math.cos(this.aRotation),x=Math.sin(this.aRotation),y=d-this.aX,v=p-this.aY;d=y*g-v*x+this.aX,p=y*x+v*g+this.aY}return n.set(d,p)}copy(t){return super.copy(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}toJSON(){let t=super.toJSON();return t.aX=this.aX,t.aY=this.aY,t.xRadius=this.xRadius,t.yRadius=this.yRadius,t.aStartAngle=this.aStartAngle,t.aEndAngle=this.aEndAngle,t.aClockwise=this.aClockwise,t.aRotation=this.aRotation,t}fromJSON(t){return super.fromJSON(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}}class Dl extends xr{constructor(t,e,n,s,r,o){super(t,e,n,n,s,r,o),this.isArcCurve=!0,this.type="ArcCurve"}}function Ul(){let t=0,e=0,n=0,s=0;function r(o,c,d,p){t=o,e=d,n=-3*o+3*c-2*d-p,s=2*o-2*c+d+p}return{initCatmullRom:function(o,c,d,p,g){r(c,d,g*(d-o),g*(p-c))},initNonuniformCatmullRom:function(o,c,d,p,g,x,y){let v=(c-o)/g-(d-o)/(g+x)+(d-c)/x,S=(d-c)/x-(p-c)/(x+y)+(p-d)/y;v*=x,S*=x,r(c,d,v,S)},calc:function(o){let c=o*o,d=c*o;return t+e*o+n*c+s*d}}}var ph=new i,mh=new i,Mo=new Ul,bo=new Ul,To=new Ul;class Fl extends Kn{constructor(t=[],e=!1,n="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=t,this.closed=e,this.curveType=n,this.tension=s}getPoint(t,e=new i){let n=e,s=this.points,r=s.length,o=(r-(this.closed?0:1))*t,c=Math.floor(o),d=o-c;if(this.closed)c+=c>0?0:(Math.floor(Math.abs(c)/r)+1)*r;else if(d===0&&c===r-1)c=r-2,d=1;let p,g;if(this.closed||c>0)p=s[(c-1)%r];else mh.subVectors(s[0],s[1]).add(s[0]),p=mh;let x=s[c%r],y=s[(c+1)%r];if(this.closed||c+2<r)g=s[(c+2)%r];else ph.subVectors(s[r-1],s[r-2]).add(s[r-1]),g=ph;if(this.curveType==="centripetal"||this.curveType==="chordal"){let v=this.curveType==="chordal"?.5:.25,S=Math.pow(p.distanceToSquared(x),v),A=Math.pow(x.distanceToSquared(y),v),L=Math.pow(y.distanceToSquared(g),v);if(A<1e-4)A=1;if(S<1e-4)S=A;if(L<1e-4)L=A;Mo.initNonuniformCatmullRom(p.x,x.x,y.x,g.x,S,A,L),bo.initNonuniformCatmullRom(p.y,x.y,y.y,g.y,S,A,L),To.initNonuniformCatmullRom(p.z,x.z,y.z,g.z,S,A,L)}else if(this.curveType==="catmullrom")Mo.initCatmullRom(p.x,x.x,y.x,g.x,this.tension),bo.initCatmullRom(p.y,x.y,y.y,g.y,this.tension),To.initCatmullRom(p.z,x.z,y.z,g.z,this.tension);return n.set(Mo.calc(d),bo.calc(d),To.calc(d)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t.closed=this.closed,t.curveType=this.curveType,t.tension=this.tension,t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new i().fromArray(s))}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}}function gh(t,e,n,s,r){let o=(s-e)*.5,c=(r-n)*.5,d=t*t,p=t*d;return(2*n-2*s+o+c)*p+(-3*n+3*s-2*o-c)*d+o*t+n}function Mf(t,e){let n=1-t;return n*n*e}function bf(t,e){return 2*(1-t)*t*e}function Tf(t,e){return t*t*e}function Ys(t,e,n,s){return Mf(t,e)+bf(t,n)+Tf(t,s)}function Ef(t,e){let n=1-t;return n*n*n*e}function Af(t,e){let n=1-t;return 3*n*n*t*e}function wf(t,e){return 3*(1-t)*t*t*e}function Rf(t,e){return t*t*t*e}function Zs(t,e,n,s,r){return Ef(t,e)+Af(t,n)+wf(t,s)+Rf(t,r)}class Fa extends Kn{constructor(t=new a,e=new a,n=new a,s=new a){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new a){let n=e,s=this.v0,r=this.v1,o=this.v2,c=this.v3;return n.set(Zs(t,s.x,r.x,o.x,c.x),Zs(t,s.y,r.y,o.y,c.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}}class Ol extends Kn{constructor(t=new i,e=new i,n=new i,s=new i){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new i){let n=e,s=this.v0,r=this.v1,o=this.v2,c=this.v3;return n.set(Zs(t,s.x,r.x,o.x,c.x),Zs(t,s.y,r.y,o.y,c.y),Zs(t,s.z,r.z,o.z,c.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}}class Oa extends Kn{constructor(t=new a,e=new a){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=t,this.v2=e}getPoint(t,e=new a){let n=e;if(t===1)n.copy(this.v2);else n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1);return n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new a){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}}class Bl extends Kn{constructor(t=new i,e=new i){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=t,this.v2=e}getPoint(t,e=new i){let n=e;if(t===1)n.copy(this.v2);else n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1);return n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new i){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}}class Ba extends Kn{constructor(t=new a,e=new a,n=new a){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new a){let n=e,s=this.v0,r=this.v1,o=this.v2;return n.set(Ys(t,s.x,r.x,o.x),Ys(t,s.y,r.y,o.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}}class zl extends Kn{constructor(t=new i,e=new i,n=new i){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new i){let n=e,s=this.v0,r=this.v1,o=this.v2;return n.set(Ys(t,s.x,r.x,o.x),Ys(t,s.y,r.y,o.y),Ys(t,s.z,r.z,o.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}}class za extends Kn{constructor(t=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=t}getPoint(t,e=new a){let n=e,s=this.points,r=(s.length-1)*t,o=Math.floor(r),c=r-o,d=s[o===0?o:o-1],p=s[o],g=s[o>s.length-2?s.length-1:o+1],x=s[o>s.length-3?s.length-1:o+2];return n.set(gh(c,d.x,p.x,g.x,x.x),gh(c,d.y,p.y,g.y,x.y)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new a().fromArray(s))}return this}}var Co=Object.freeze({__proto__:null,ArcCurve:Dl,CatmullRomCurve3:Fl,CubicBezierCurve:Fa,CubicBezierCurve3:Ol,EllipseCurve:xr,LineCurve:Oa,LineCurve3:Bl,QuadraticBezierCurve:Ba,QuadraticBezierCurve3:zl,SplineCurve:za});class Gl extends Kn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1,this.cacheLengths=null}add(t){this.curves.push(t)}closePath(){let t=this.curves[0].getPoint(0),e=this.curves[this.curves.length-1].getPoint(1);if(!t.equals(e)){let n=t.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new Co[n](e,t))}return this}getPoint(t,e){let n=t*this.getLength(),s=this.getCurveLengths(),r=0;while(r<s.length){if(s[r]>=n){let o=s[r]-n,c=this.curves[r],d=c.getLength(),p=d===0?0:1-o/d;return c.getPointAt(p,e)}r++}return null}getLength(){let t=this.getCurveLengths();return t[t.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let t=[],e=0;for(let n=0,s=this.curves.length;n<s;n++)e+=this.curves[n].getLength(),t.push(e);return this.cacheLengths=t,t}getSpacedPoints(t=40){let e=[];for(let n=0;n<=t;n++)e.push(this.getPoint(n/t));if(this.autoClose)e.push(e[0]);return e}getPoints(t=12){let e=[],n;for(let s=0,r=this.curves;s<r.length;s++){let o=r[s],c=o.isEllipseCurve?t*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?t*o.points.length:t,d=o.getPoints(c);for(let p=0;p<d.length;p++){let g=d[p];if(n&&n.equals(g))continue;e.push(g),n=g}}if(this.autoClose&&e.length>1&&!e[e.length-1].equals(e[0]))e.push(e[0]);return e}copy(t){super.copy(t),this.curves=[];for(let e=0,n=t.curves.length;e<n;e++){let s=t.curves[e];this.curves.push(s.clone())}return this.autoClose=t.autoClose,this.cacheLengths=null,this}toJSON(){let t=super.toJSON();t.autoClose=this.autoClose,t.curves=[];for(let e=0,n=this.curves.length;e<n;e++){let s=this.curves[e];t.curves.push(s.toJSON())}return t}fromJSON(t){super.fromJSON(t),this.autoClose=t.autoClose,this.curves=[];for(let e=0,n=t.curves.length;e<n;e++){let s=t.curves[e];this.curves.push(new Co[s.type]().fromJSON(s))}return this.cacheLengths=null,this}}class Ma extends Gl{constructor(t){if(super(),this.type="Path",this.currentPoint=new a,t)this.setFromPoints(t)}setFromPoints(t){this.moveTo(t[0].x,t[0].y);for(let e=1,n=t.length;e<n;e++)this.lineTo(t[e].x,t[e].y);return this}moveTo(t,e){return this.currentPoint.set(t,e),this}lineTo(t,e){let n=new Oa(this.currentPoint.clone(),new a(t,e));return this.curves.push(n),this.currentPoint.set(t,e),this}quadraticCurveTo(t,e,n,s){let r=new Ba(this.currentPoint.clone(),new a(t,e),new a(n,s));return this.curves.push(r),this.currentPoint.set(n,s),this}bezierCurveTo(t,e,n,s,r,o){let c=new Fa(this.currentPoint.clone(),new a(t,e),new a(n,s),new a(r,o));return this.curves.push(c),this.currentPoint.set(r,o),this}splineThru(t){let e=[this.currentPoint.clone()].concat(t),n=new za(e);return this.curves.push(n),this.currentPoint.copy(t[t.length-1]),this}arc(t,e,n,s,r,o){let c=this.currentPoint.x,d=this.currentPoint.y;return this.absarc(t+c,e+d,n,s,r,o),this}absarc(t,e,n,s,r,o){return this.absellipse(t,e,n,n,s,r,o),this}ellipse(t,e,n,s,r,o,c,d){let p=this.currentPoint.x,g=this.currentPoint.y;return this.absellipse(t+p,e+g,n,s,r,o,c,d),this}absellipse(t,e,n,s,r,o,c,d){let p=new xr(t,e,n,s,r,o,c,d);if(this.curves.length>0){let x=p.getPoint(0);if(!x.equals(this.currentPoint))this.lineTo(x.x,x.y)}this.curves.push(p);let g=p.getPoint(1);return this.currentPoint.copy(g),this}copy(t){return super.copy(t),this.currentPoint.copy(t.currentPoint),this}toJSON(){let t=super.toJSON();return t.currentPoint=this.currentPoint.toArray(),t}fromJSON(t){return super.fromJSON(t),this.currentPoint.fromArray(t.currentPoint),this}}class wa extends Ma{constructor(t){super(t),this.uuid=ni(),this.type="Shape",this.holes=[]}getPointsHoles(t){let e=[];for(let n=0,s=this.holes.length;n<s;n++)e[n]=this.holes[n].getPoints(t);return e}extractPoints(t){return{shape:this.getPoints(t),holes:this.getPointsHoles(t)}}copy(t){super.copy(t),this.holes=[];for(let e=0,n=t.holes.length;e<n;e++){let s=t.holes[e];this.holes.push(s.clone())}return this}toJSON(){let t=super.toJSON();t.uuid=this.uuid,t.holes=[];for(let e=0,n=this.holes.length;e<n;e++){let s=this.holes[e];t.holes.push(s.toJSON())}return t}fromJSON(t){super.fromJSON(t),this.uuid=t.uuid,this.holes=[];for(let e=0,n=t.holes.length;e<n;e++){let s=t.holes[e];this.holes.push(new Ma().fromJSON(s))}return this}}function Cf(t,e,n=2){let s=e&&e.length,r=s?e[0]*n:t.length,o=Tu(t,0,r,n,!0),c=[];if(!o||o.next===o.prev)return c;let d,p,g;if(s)o=Df(t,e,o,n);if(t.length>80*n){d=t[0],p=t[1];let x=d,y=p;for(let v=n;v<r;v+=n){let S=t[v],A=t[v+1];if(S<d)d=S;if(A<p)p=A;if(S>x)x=S;if(A>y)y=A}g=Math.max(x-d,y-p),g=g!==0?32767/g:0}return $s(o,c,n,d,p,g,0),c}function Tu(t,e,n,s,r){let o;if(r===Xf(t,e,n,s)>0)for(let c=e;c<n;c+=s)o=_h(c/s|0,t[c],t[c+1],o);else for(let c=n-s;c>=e;c-=s)o=_h(c/s|0,t[c],t[c+1],o);if(o&&Cs(o,o.next))Qs(o),o=o.next;return o}function ji(t,e){if(!t)return t;if(!e)e=t;let n=t,s;do if(s=!1,!n.steiner&&(Cs(n,n.next)||yn(n.prev,n,n.next)===0)){if(Qs(n),n=e=n.prev,n===n.next)break;s=!0}else n=n.next;while(s||n!==e);return e}function $s(t,e,n,s,r,o,c){if(!t)return;if(!c&&o)zf(t,s,r,o);let d=t;while(t.prev!==t.next){let p=t.prev,g=t.next;if(o?Pf(t,s,r,o):If(t)){e.push(p.i,t.i,g.i),Qs(t),t=g.next,d=g.next;continue}if(t=g,t===d){if(!c)$s(ji(t),e,n,s,r,o,1);else if(c===1)t=Lf(ji(t),e),$s(t,e,n,s,r,o,2);else if(c===2)Nf(t,e,n,s,r,o);break}}}function If(t){let e=t.prev,n=t,s=t.next;if(yn(e,n,s)>=0)return!1;let r=e.x,o=n.x,c=s.x,d=e.y,p=n.y,g=s.y,x=Math.min(r,o,c),y=Math.min(d,p,g),v=Math.max(r,o,c),S=Math.max(d,p,g),A=s.next;while(A!==e){if(A.x>=x&&A.x<=v&&A.y>=y&&A.y<=S&&Ws(r,d,o,p,c,g,A.x,A.y)&&yn(A.prev,A,A.next)>=0)return!1;A=A.next}return!0}function Pf(t,e,n,s){let r=t.prev,o=t,c=t.next;if(yn(r,o,c)>=0)return!1;let d=r.x,p=o.x,g=c.x,x=r.y,y=o.y,v=c.y,S=Math.min(d,p,g),A=Math.min(x,y,v),L=Math.max(d,p,g),b=Math.max(x,y,v),T=Io(S,A,e,n,s),O=Io(L,b,e,n,s),{prevZ:D,nextZ:I}=t;while(D&&D.z>=T&&I&&I.z<=O){if(D.x>=S&&D.x<=L&&D.y>=A&&D.y<=b&&D!==r&&D!==c&&Ws(d,x,p,y,g,v,D.x,D.y)&&yn(D.prev,D,D.next)>=0)return!1;if(D=D.prevZ,I.x>=S&&I.x<=L&&I.y>=A&&I.y<=b&&I!==r&&I!==c&&Ws(d,x,p,y,g,v,I.x,I.y)&&yn(I.prev,I,I.next)>=0)return!1;I=I.nextZ}while(D&&D.z>=T){if(D.x>=S&&D.x<=L&&D.y>=A&&D.y<=b&&D!==r&&D!==c&&Ws(d,x,p,y,g,v,D.x,D.y)&&yn(D.prev,D,D.next)>=0)return!1;D=D.prevZ}while(I&&I.z<=O){if(I.x>=S&&I.x<=L&&I.y>=A&&I.y<=b&&I!==r&&I!==c&&Ws(d,x,p,y,g,v,I.x,I.y)&&yn(I.prev,I,I.next)>=0)return!1;I=I.nextZ}return!0}function Lf(t,e){let n=t;do{let s=n.prev,r=n.next.next;if(!Cs(s,r)&&Au(s,n,n.next,r)&&Ks(s,r)&&Ks(r,s))e.push(s.i,n.i,r.i),Qs(n),Qs(n.next),n=t=r;n=n.next}while(n!==t);return ji(n)}function Nf(t,e,n,s,r,o){let c=t;do{let d=c.next.next;while(d!==c.prev){if(c.i!==d.i&&Hf(c,d)){let p=wu(c,d);c=ji(c,c.next),p=ji(p,p.next),$s(c,e,n,s,r,o,0),$s(p,e,n,s,r,o,0);return}d=d.next}c=c.next}while(c!==t)}function Df(t,e,n,s){let r=[];for(let o=0,c=e.length;o<c;o++){let d=e[o]*s,p=o<c-1?e[o+1]*s:t.length,g=Tu(t,d,p,s,!1);if(g===g.next)g.steiner=!0;r.push(kf(g))}r.sort(Uf);for(let o=0;o<r.length;o++)n=Ff(r[o],n);return n}function Uf(t,e){let n=t.x-e.x;if(n===0){if(n=t.y-e.y,n===0){let s=(t.next.y-t.y)/(t.next.x-t.x),r=(e.next.y-e.y)/(e.next.x-e.x);n=s-r}}return n}function Ff(t,e){let n=Of(t,e);if(!n)return e;let s=wu(n,t);return ji(s,s.next),ji(n,n.next)}function Of(t,e){let n=e,{x:s,y:r}=t,o=-1/0,c;if(Cs(t,n))return n;do{if(Cs(t,n.next))return n.next;else if(r<=n.y&&r>=n.next.y&&n.next.y!==n.y){let y=n.x+(r-n.y)*(n.next.x-n.x)/(n.next.y-n.y);if(y<=s&&y>o){if(o=y,c=n.x<n.next.x?n:n.next,y===s)return c}}n=n.next}while(n!==e);if(!c)return null;let d=c,p=c.x,g=c.y,x=1/0;n=c;do{if(s>=n.x&&n.x>=p&&s!==n.x&&Eu(r<g?s:o,r,p,g,r<g?o:s,r,n.x,n.y)){let y=Math.abs(r-n.y)/(s-n.x);if(Ks(n,t)&&(y<x||y===x&&(n.x>c.x||n.x===c.x&&Bf(c,n))))c=n,x=y}n=n.next}while(n!==d);return c}function Bf(t,e){return yn(t.prev,t,e.prev)<0&&yn(e.next,t,t.next)<0}function zf(t,e,n,s){let r=t;do{if(r.z===0)r.z=Io(r.x,r.y,e,n,s);r.prevZ=r.prev,r.nextZ=r.next,r=r.next}while(r!==t);r.prevZ.nextZ=null,r.prevZ=null,Gf(r)}function Gf(t){let e,n=1;do{let s=t,r;t=null;let o=null;e=0;while(s){e++;let c=s,d=0;for(let g=0;g<n;g++)if(d++,c=c.nextZ,!c)break;let p=n;while(d>0||p>0&&c){if(d!==0&&(p===0||!c||s.z<=c.z))r=s,s=s.nextZ,d--;else r=c,c=c.nextZ,p--;if(o)o.nextZ=r;else t=r;r.prevZ=o,o=r}s=c}o.nextZ=null,n*=2}while(e>1);return t}function Io(t,e,n,s,r){return t=(t-n)*r|0,e=(e-s)*r|0,t=(t|t<<8)&16711935,t=(t|t<<4)&252645135,t=(t|t<<2)&858993459,t=(t|t<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,t|e<<1}function kf(t){let e=t,n=t;do{if(e.x<n.x||e.x===n.x&&e.y<n.y)n=e;e=e.next}while(e!==t);return n}function Eu(t,e,n,s,r,o,c,d){return(r-c)*(e-d)>=(t-c)*(o-d)&&(t-c)*(s-d)>=(n-c)*(e-d)&&(n-c)*(o-d)>=(r-c)*(s-d)}function Ws(t,e,n,s,r,o,c,d){return!(t===c&&e===d)&&Eu(t,e,n,s,r,o,c,d)}function Hf(t,e){return t.next.i!==e.i&&t.prev.i!==e.i&&!Wf(t,e)&&(Ks(t,e)&&Ks(e,t)&&Vf(t,e)&&(yn(t.prev,t,e.prev)||yn(t,e.prev,e))||Cs(t,e)&&yn(t.prev,t,t.next)>0&&yn(e.prev,e,e.next)>0)}function yn(t,e,n){return(e.y-t.y)*(n.x-e.x)-(e.x-t.x)*(n.y-e.y)}function Cs(t,e){return t.x===e.x&&t.y===e.y}function Au(t,e,n,s){let r=aa(yn(t,e,n)),o=aa(yn(t,e,s)),c=aa(yn(n,s,t)),d=aa(yn(n,s,e));if(r!==o&&c!==d)return!0;if(r===0&&ra(t,n,e))return!0;if(o===0&&ra(t,s,e))return!0;if(c===0&&ra(n,t,s))return!0;if(d===0&&ra(n,e,s))return!0;return!1}function ra(t,e,n){return e.x<=Math.max(t.x,n.x)&&e.x>=Math.min(t.x,n.x)&&e.y<=Math.max(t.y,n.y)&&e.y>=Math.min(t.y,n.y)}function aa(t){return t>0?1:t<0?-1:0}function Wf(t,e){let n=t;do{if(n.i!==t.i&&n.next.i!==t.i&&n.i!==e.i&&n.next.i!==e.i&&Au(n,n.next,t,e))return!0;n=n.next}while(n!==t);return!1}function Ks(t,e){return yn(t.prev,t,t.next)<0?yn(t,e,t.next)>=0&&yn(t,t.prev,e)>=0:yn(t,e,t.prev)<0||yn(t,t.next,e)<0}function Vf(t,e){let n=t,s=!1,r=(t.x+e.x)/2,o=(t.y+e.y)/2;do{if(n.y>o!==n.next.y>o&&n.next.y!==n.y&&r<(n.next.x-n.x)*(o-n.y)/(n.next.y-n.y)+n.x)s=!s;n=n.next}while(n!==t);return s}function wu(t,e){let n=Po(t.i,t.x,t.y),s=Po(e.i,e.x,e.y),r=t.next,o=e.prev;return t.next=e,e.prev=t,n.next=r,r.prev=n,s.next=n,n.prev=s,o.next=s,s.prev=o,s}function _h(t,e,n,s){let r=Po(t,e,n);if(!s)r.prev=r,r.next=r;else r.next=s.next,r.prev=s,s.next.prev=r,s.next=r;return r}function Qs(t){if(t.next.prev=t.prev,t.prev.next=t.next,t.prevZ)t.prevZ.nextZ=t.nextZ;if(t.nextZ)t.nextZ.prevZ=t.prevZ}function Po(t,e,n){return{i:t,x:e,y:n,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function Xf(t,e,n,s){let r=0;for(let o=e,c=n-s;o<n;o+=s)r+=(t[c]-t[o])*(t[o+1]+t[c+1]),c=o;return r}class Ru{static triangulate(t,e,n=2){return Cf(t,e,n)}}class $i{static area(t){let e=t.length,n=0;for(let s=e-1,r=0;r<e;s=r++)n+=t[s].x*t[r].y-t[r].x*t[s].y;return n*.5}static isClockWise(t){return $i.area(t)<0}static triangulateShape(t,e){let n=[],s=[],r=[];xh(t),vh(n,t);let o=t.length;e.forEach(xh);for(let d=0;d<e.length;d++)s.push(o),o+=e[d].length,vh(n,e[d]);let c=Ru.triangulate(n,s);for(let d=0;d<c.length;d+=3)r.push(c.slice(d,d+3));return r}}function xh(t){let e=t.length;if(e>2&&t[e-1].equals(t[0]))t.pop()}function vh(t,e){for(let n=0;n<e.length;n++)t.push(e[n].x),t.push(e[n].y)}class Sa extends h{constructor(t=new wa([new a(.5,.5),new a(-.5,.5),new a(-.5,-.5),new a(.5,-.5)]),e={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:t,options:e},t=Array.isArray(t)?t:[t];let n=this,s=[],r=[];for(let c=0,d=t.length;c<d;c++){let p=t[c];o(p)}this.setAttribute("position",new U(s,3)),this.setAttribute("uv",new U(r,2)),this.computeVertexNormals();function o(c){let d=[],p=e.curveSegments!==void 0?e.curveSegments:12,g=e.steps!==void 0?e.steps:1,x=e.depth!==void 0?e.depth:1,y=e.bevelEnabled!==void 0?e.bevelEnabled:!0,v=e.bevelThickness!==void 0?e.bevelThickness:.2,S=e.bevelSize!==void 0?e.bevelSize:v-.1,A=e.bevelOffset!==void 0?e.bevelOffset:0,L=e.bevelSegments!==void 0?e.bevelSegments:3,b=e.extrudePath,T=e.UVGenerator!==void 0?e.UVGenerator:qf,O,D=!1,I,k,W,E;if(b){O=b.getSpacedPoints(g),D=!0,y=!1;let Dt=b.isCatmullRomCurve3?b.closed:!1;I=b.computeFrenetFrames(g,Dt),k=new i,W=new i,E=new i}if(!y)L=0,v=0,S=0,A=0;let N=c.extractPoints(p),{shape:Y,holes:at}=N;if(!$i.isClockWise(Y)){Y=Y.reverse();for(let Dt=0,Wt=at.length;Dt<Wt;Dt++){let Yt=at[Dt];if($i.isClockWise(Yt))at[Dt]=Yt.reverse()}}function gt(Dt){let fe=Dt[0];for(let ue=1;ue<=Dt.length;ue++){let ze=ue%Dt.length,Pe=Dt[ze],je=Pe.x-fe.x,tn=Pe.y-fe.y,ln=je*je+tn*tn,st=Math.max(Math.abs(Pe.x),Math.abs(Pe.y),Math.abs(fe.x),Math.abs(fe.y)),En=10000000000000001e-36*st*st;if(ln<=En){Dt.splice(ze,1),ue--;continue}fe=Pe}}gt(Y),at.forEach(gt);let Nt=at.length,q=Y;for(let Dt=0;Dt<Nt;Dt++){let Wt=at[Dt];Y=Y.concat(Wt)}function Mt(Dt,Wt,Yt){if(!Wt)Ve("ExtrudeGeometry: vec does not exist");return Dt.clone().addScaledVector(Wt,Yt)}let Et=Y.length;function pt(Dt,Wt,Yt){let fe,ue,ze,Pe=Dt.x-Wt.x,je=Dt.y-Wt.y,tn=Yt.x-Dt.x,ln=Yt.y-Dt.y,st=Pe*Pe+je*je,En=Pe*ln-je*tn;if(Math.abs(En)>Number.EPSILON){let $e=Math.sqrt(st),Sn=Math.sqrt(tn*tn+ln*ln),ee=Wt.x-je/$e,un=Wt.y+Pe/$e,Ge=Yt.x-ln/Sn,qe=Yt.y+tn/Sn,An=((Ge-ee)*ln-(qe-un)*tn)/(Pe*ln-je*tn);fe=ee+Pe*An-Dt.x,ue=un+je*An-Dt.y;let G=fe*fe+ue*ue;if(G<=2)return new a(fe,ue);else ze=Math.sqrt(G/2)}else{let $e=!1;if(Pe>Number.EPSILON){if(tn>Number.EPSILON)$e=!0}else if(Pe<-Number.EPSILON){if(tn<-Number.EPSILON)$e=!0}else if(Math.sign(je)===Math.sign(ln))$e=!0;if($e)fe=-je,ue=Pe,ze=Math.sqrt(st);else fe=Pe,ue=je,ze=Math.sqrt(st/2)}return new a(fe/ze,ue/ze)}let kt=[];for(let Dt=0,Wt=q.length,Yt=Wt-1,fe=Dt+1;Dt<Wt;Dt++,Yt++,fe++){if(Yt===Wt)Yt=0;if(fe===Wt)fe=0;kt[Dt]=pt(q[Dt],q[Yt],q[fe])}let vt=[],It,Ot=kt.concat();for(let Dt=0,Wt=Nt;Dt<Wt;Dt++){let Yt=at[Dt];It=[];for(let fe=0,ue=Yt.length,ze=ue-1,Pe=fe+1;fe<ue;fe++,ze++,Pe++){if(ze===ue)ze=0;if(Pe===ue)Pe=0;It[fe]=pt(Yt[fe],Yt[ze],Yt[Pe])}vt.push(It),Ot=Ot.concat(It)}let de;if(L===0)de=$i.triangulateShape(q,at);else{let Dt=[],Wt=[];for(let Yt=0;Yt<L;Yt++){let fe=Yt/L,ue=v*Math.cos(fe*Math.PI/2),ze=S*Math.sin(fe*Math.PI/2)+A;for(let Pe=0,je=q.length;Pe<je;Pe++){let tn=Mt(q[Pe],kt[Pe],ze);if(le(tn.x,tn.y,-ue),fe===0)Dt.push(tn)}for(let Pe=0,je=Nt;Pe<je;Pe++){let tn=at[Pe];It=vt[Pe];let ln=[];for(let st=0,En=tn.length;st<En;st++){let $e=Mt(tn[st],It[st],ze);if(le($e.x,$e.y,-ue),fe===0)ln.push($e)}if(fe===0)Wt.push(ln)}}de=$i.triangulateShape(Dt,Wt)}let wt=de.length,zt=S+A;for(let Dt=0;Dt<Et;Dt++){let Wt=y?Mt(Y[Dt],Ot[Dt],zt):Y[Dt];if(!D)le(Wt.x,Wt.y,0);else W.copy(I.normals[0]).multiplyScalar(Wt.x),k.copy(I.binormals[0]).multiplyScalar(Wt.y),E.copy(O[0]).add(W).add(k),le(E.x,E.y,E.z)}for(let Dt=1;Dt<=g;Dt++)for(let Wt=0;Wt<Et;Wt++){let Yt=y?Mt(Y[Wt],Ot[Wt],zt):Y[Wt];if(!D)le(Yt.x,Yt.y,x/g*Dt);else W.copy(I.normals[Dt]).multiplyScalar(Yt.x),k.copy(I.binormals[Dt]).multiplyScalar(Yt.y),E.copy(O[Dt]).add(W).add(k),le(E.x,E.y,E.z)}for(let Dt=L-1;Dt>=0;Dt--){let Wt=Dt/L,Yt=v*Math.cos(Wt*Math.PI/2),fe=S*Math.sin(Wt*Math.PI/2)+A;for(let ue=0,ze=q.length;ue<ze;ue++){let Pe=Mt(q[ue],kt[ue],fe);le(Pe.x,Pe.y,x+Yt)}for(let ue=0,ze=at.length;ue<ze;ue++){let Pe=at[ue];It=vt[ue];for(let je=0,tn=Pe.length;je<tn;je++){let ln=Mt(Pe[je],It[je],fe);if(!D)le(ln.x,ln.y,x+Yt);else le(ln.x,ln.y+O[g-1].y,O[g-1].x+Yt)}}}ge(),De();function ge(){let Dt=s.length/3;if(y){let Wt=0,Yt=Et*Wt;for(let fe=0;fe<wt;fe++){let ue=de[fe];an(ue[2]+Yt,ue[1]+Yt,ue[0]+Yt)}Wt=g+L*2,Yt=Et*Wt;for(let fe=0;fe<wt;fe++){let ue=de[fe];an(ue[0]+Yt,ue[1]+Yt,ue[2]+Yt)}}else{for(let Wt=0;Wt<wt;Wt++){let Yt=de[Wt];an(Yt[2],Yt[1],Yt[0])}for(let Wt=0;Wt<wt;Wt++){let Yt=de[Wt];an(Yt[0]+Et*g,Yt[1]+Et*g,Yt[2]+Et*g)}}n.addGroup(Dt,s.length/3-Dt,0)}function De(){let Dt=s.length/3,Wt=0;Ue(q,Wt),Wt+=q.length;for(let Yt=0,fe=at.length;Yt<fe;Yt++){let ue=at[Yt];Ue(ue,Wt),Wt+=ue.length}n.addGroup(Dt,s.length/3-Dt,1)}function Ue(Dt,Wt){let Yt=Dt.length;while(--Yt>=0){let fe=Yt,ue=Yt-1;if(ue<0)ue=Dt.length-1;for(let ze=0,Pe=g+L*2;ze<Pe;ze++){let je=Et*ze,tn=Et*(ze+1),ln=Wt+fe+je,st=Wt+ue+je,En=Wt+ue+tn,$e=Wt+fe+tn;Qe(ln,st,En,$e)}}}function le(Dt,Wt,Yt){d.push(Dt),d.push(Wt),d.push(Yt)}function an(Dt,Wt,Yt){We(Dt),We(Wt),We(Yt);let fe=s.length/3,ue=T.generateTopUV(n,s,fe-3,fe-2,fe-1);rn(ue[0]),rn(ue[1]),rn(ue[2])}function Qe(Dt,Wt,Yt,fe){We(Dt),We(Wt),We(fe),We(Wt),We(Yt),We(fe);let ue=s.length/3,ze=T.generateSideWallUV(n,s,ue-6,ue-3,ue-2,ue-1);rn(ze[0]),rn(ze[1]),rn(ze[3]),rn(ze[1]),rn(ze[2]),rn(ze[3])}function We(Dt){s.push(d[Dt*3+0]),s.push(d[Dt*3+1]),s.push(d[Dt*3+2])}function rn(Dt){r.push(Dt.x),r.push(Dt.y)}}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}toJSON(){let t=super.toJSON(),e=this.parameters.shapes,n=this.parameters.options;return Yf(e,n,t)}static fromJSON(t,e){let n=[];for(let r=0,o=t.shapes.length;r<o;r++){let c=e[t.shapes[r]];n.push(c)}let s=t.options.extrudePath;if(s!==void 0)t.options.extrudePath=new Co[s.type]().fromJSON(s);return new Sa(n,t.options)}}var qf={generateTopUV:function(t,e,n,s,r){let o=e[n*3],c=e[n*3+1],d=e[s*3],p=e[s*3+1],g=e[r*3],x=e[r*3+1];return[new a(o,c),new a(d,p),new a(g,x)]},generateSideWallUV:function(t,e,n,s,r,o){let c=e[n*3],d=e[n*3+1],p=e[n*3+2],g=e[s*3],x=e[s*3+1],y=e[s*3+2],v=e[r*3],S=e[r*3+1],A=e[r*3+2],L=e[o*3],b=e[o*3+1],T=e[o*3+2];if(Math.abs(d-x)<Math.abs(c-g))return[new a(c,1-p),new a(g,1-y),new a(v,1-A),new a(L,1-T)];else return[new a(d,1-p),new a(x,1-y),new a(S,1-A),new a(b,1-T)]}};function Yf(t,e,n){if(n.shapes=[],Array.isArray(t))for(let s=0,r=t.length;s<r;s++){let o=t[s];n.shapes.push(o.uuid)}else n.shapes.push(t.uuid);if(n.options=Object.assign({},e),e.extrudePath!==void 0)n.options.extrudePath=e.extrudePath.toJSON();return n}class Vt extends h{constructor(t=1,e=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:n,heightSegments:s};let r=t/2,o=e/2,c=Math.floor(n),d=Math.floor(s),p=c+1,g=d+1,x=t/c,y=e/d,v=[],S=[],A=[],L=[];for(let b=0;b<g;b++){let T=b*y-o;for(let O=0;O<p;O++){let D=O*x-r;S.push(D,-T,0),A.push(0,0,1),L.push(O/c),L.push(1-b/d)}}for(let b=0;b<d;b++)for(let T=0;T<c;T++){let O=T+p*b,D=T+p*(b+1),I=T+1+p*(b+1),k=T+1+p*b;v.push(O,D,k),v.push(D,I,k)}this.setIndex(v),this.setAttribute("position",new U(S,3)),this.setAttribute("normal",new U(A,3)),this.setAttribute("uv",new U(L,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Vt(t.width,t.height,t.widthSegments,t.heightSegments)}}class dr extends h{constructor(t=.5,e=1,n=32,s=1,r=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:t,outerRadius:e,thetaSegments:n,phiSegments:s,thetaStart:r,thetaLength:o},n=Math.max(3,n),s=Math.max(1,s);let c=[],d=[],p=[],g=[],x=t,y=(e-t)/s,v=new i,S=new a;for(let A=0;A<=s;A++){for(let L=0;L<=n;L++){let b=r+L/n*o;v.x=x*Math.cos(b),v.y=x*Math.sin(b),d.push(v.x,v.y,v.z),p.push(0,0,1),S.x=(v.x/e+1)/2,S.y=(v.y/e+1)/2,g.push(S.x,S.y)}x+=y}for(let A=0;A<s;A++){let L=A*(n+1);for(let b=0;b<n;b++){let T=b+L,O=T,D=T+n+1,I=T+n+2,k=T+1;c.push(O,D,k),c.push(D,I,k)}}this.setIndex(c),this.setAttribute("position",new U(d,3)),this.setAttribute("normal",new U(p,3)),this.setAttribute("uv",new U(g,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new dr(t.innerRadius,t.outerRadius,t.thetaSegments,t.phiSegments,t.thetaStart,t.thetaLength)}}class Li extends h{constructor(t=1,e=32,n=16,s=0,r=Math.PI*2,o=0,c=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:n,phiStart:s,phiLength:r,thetaStart:o,thetaLength:c},e=Math.max(3,Math.floor(e)),n=Math.max(2,Math.floor(n));let d=Math.min(o+c,Math.PI),p=0,g=[],x=new i,y=new i,v=[],S=[],A=[],L=[];for(let b=0;b<=n;b++){let T=[],O=b/n,D=o+O*c,I=t*Math.cos(D),k=Math.sqrt(t*t-I*I),W=0;if(b===0&&o===0)W=.5/e;else if(b===n&&d===Math.PI)W=-.5/e;for(let E=0;E<=e;E++){let N=E/e,Y=s+N*r;x.x=-k*Math.cos(Y),x.y=I,x.z=k*Math.sin(Y),S.push(x.x,x.y,x.z),y.copy(x).normalize(),A.push(y.x,y.y,y.z),L.push(N+W,1-O),T.push(p++)}g.push(T)}for(let b=0;b<n;b++)for(let T=0;T<e;T++){let O=g[b][T+1],D=g[b][T],I=g[b+1][T],k=g[b+1][T+1];if(b!==0||o>0)v.push(O,D,k);if(b!==n-1||d<Math.PI)v.push(D,I,k)}this.setIndex(v),this.setAttribute("position",new U(S,3)),this.setAttribute("normal",new U(A,3)),this.setAttribute("uv",new U(L,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new Li(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}}class nc extends h{constructor(t=null){if(super(),this.type="WireframeGeometry",this.parameters={geometry:t},t!==null){let e=[],n=new Set,s=new i,r=new i;if(t.index!==null){let o=t.attributes.position,{index:c,groups:d}=t;if(d.length===0)d=[{start:0,count:c.count,materialIndex:0}];for(let p=0,g=d.length;p<g;++p){let x=d[p],{start:y,count:v}=x;for(let S=y,A=y+v;S<A;S+=3)for(let L=0;L<3;L++){let b=c.getX(S+L),T=c.getX(S+(L+1)%3);if(s.fromBufferAttribute(o,b),r.fromBufferAttribute(o,T),yh(s,r,n)===!0)e.push(s.x,s.y,s.z),e.push(r.x,r.y,r.z)}}}else{let o=t.attributes.position;for(let c=0,d=o.count/3;c<d;c++)for(let p=0;p<3;p++){let g=3*c+p,x=3*c+(p+1)%3;if(s.fromBufferAttribute(o,g),r.fromBufferAttribute(o,x),yh(s,r,n)===!0)e.push(s.x,s.y,s.z),e.push(r.x,r.y,r.z)}}this.setAttribute("position",new U(e,3))}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}}function yh(t,e,n){let s=`${t.x},${t.y},${t.z}-${e.x},${e.y},${e.z}`,r=`${e.x},${e.y},${e.z}-${t.x},${t.y},${t.z}`;if(n.has(s)===!0||n.has(r)===!0)return!1;else return n.add(s),n.add(r),!0}class ic extends nt{constructor(t){super(),this.isShadowMaterial=!0,this.type="ShadowMaterial",this.color=new f(0),this.transparent=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.fog=t.fog,this}}function cs(t){let e={};for(let n in t){e[n]={};for(let s in t[n]){let r=t[n][s];if(Sh(r))if(r.isRenderTargetTexture)Ce("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[n][s]=null;else e[n][s]=r.clone();else if(Array.isArray(r))if(Sh(r[0])){let o=[];for(let c=0,d=r.length;c<d;c++)o[c]=r[c].clone();e[n][s]=o}else e[n][s]=r.slice();else e[n][s]=r}}return e}function Hn(t){let e={};for(let n=0;n<t.length;n++){let s=cs(t[n]);for(let r in s)e[r]=s[r]}return e}function Sh(t){return t&&(t.isColor||t.isMatrix3||t.isMatrix4||t.isVector2||t.isVector3||t.isVector4||t.isTexture||t.isQuaternion)}function Zf(t){let e=[];for(let n=0;n<t.length;n++)e.push(t[n].clone());return e}function kl(t){let e=t.getRenderTarget();if(e===null)return t.outputColorSpace;if(e.isXRRenderTarget===!0)return e.texture.colorSpace;return ne.workingColorSpace}var Ea={clone:cs,merge:Hn},Jf=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,$f=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;class me extends nt{constructor(t){if(super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Jf,this.fragmentShader=$f,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0)this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=cs(t.uniforms),this.uniformsGroups=Zf(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this.defaultAttributeValues=Object.assign({},t.defaultAttributeValues),this.index0AttributeName=t.index0AttributeName,this.uniformsNeedUpdate=t.uniformsNeedUpdate,this}toJSON(t){let e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(let s in this.uniforms){let o=this.uniforms[s].value;if(o&&o.isTexture)e.uniforms[s]={type:"t",value:o.toJSON(t).uuid};else if(o&&o.isColor)e.uniforms[s]={type:"c",value:o.getHex()};else if(o&&o.isVector2)e.uniforms[s]={type:"v2",value:o.toArray()};else if(o&&o.isVector3)e.uniforms[s]={type:"v3",value:o.toArray()};else if(o&&o.isVector4)e.uniforms[s]={type:"v4",value:o.toArray()};else if(o&&o.isMatrix3)e.uniforms[s]={type:"m3",value:o.toArray()};else if(o&&o.isMatrix4)e.uniforms[s]={type:"m4",value:o.toArray()};else e.uniforms[s]={value:o}}if(Object.keys(this.defines).length>0)e.defines=this.defines;e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;let n={};for(let s in this.extensions)if(this.extensions[s]===!0)n[s]=!0;if(Object.keys(n).length>0)e.extensions=n;return e}fromJSON(t,e){if(super.fromJSON(t,e),t.uniforms!==void 0)for(let n in t.uniforms){let s=t.uniforms[n];switch(this.uniforms[n]={},s.type){case"t":this.uniforms[n].value=e[s.value]||null;break;case"c":this.uniforms[n].value=new f().setHex(s.value);break;case"v2":this.uniforms[n].value=new a().fromArray(s.value);break;case"v3":this.uniforms[n].value=new i().fromArray(s.value);break;case"v4":this.uniforms[n].value=new B().fromArray(s.value);break;case"m3":this.uniforms[n].value=new F().fromArray(s.value);break;case"m4":this.uniforms[n].value=new u().fromArray(s.value);break;default:this.uniforms[n].value=s.value}}if(t.defines!==void 0)this.defines=t.defines;if(t.vertexShader!==void 0)this.vertexShader=t.vertexShader;if(t.fragmentShader!==void 0)this.fragmentShader=t.fragmentShader;if(t.glslVersion!==void 0)this.glslVersion=t.glslVersion;if(t.extensions!==void 0)for(let n in t.extensions)this.extensions[n]=t.extensions[n];if(t.lights!==void 0)this.lights=t.lights;if(t.clipping!==void 0)this.clipping=t.clipping;return this}}class Hl extends me{constructor(t){super(t),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}}class z extends nt{constructor(t){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new f(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new f(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new a(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Bt,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}}class Be extends z{constructor(t){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new a(1,1),this.clearcoatNormalMap=null,this.diffuseRoughnessMap=null,this.ior=1.5,Object.defineProperty(this,"reflectivity",{get:function(){return Xe(2.5*(this.ior-1)/(this.ior+1),0,1)},set:function(e){this.ior=(1+.4*e)/(1-.4*e)}}),this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessMinimum=100,this.iridescenceThicknessMaximum=400,this.iridescenceThicknessMap=null,this.sheenColor=new f(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new f(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new f(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._diffuseRoughness=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(t)}get anisotropy(){return this._anisotropy}set anisotropy(t){if(this._anisotropy>0!==t>0)this.version++;this._anisotropy=t}get clearcoat(){return this._clearcoat}set clearcoat(t){if(this._clearcoat>0!==t>0)this.version++;this._clearcoat=t}get diffuseRoughness(){return this._diffuseRoughness}set diffuseRoughness(t){if(this._diffuseRoughness>0!==t>0)this.version++;this._diffuseRoughness=t}get iridescence(){return this._iridescence}set iridescence(t){if(this._iridescence>0!==t>0)this.version++;this._iridescence=t}get dispersion(){return this._dispersion}set dispersion(t){if(this._dispersion>0!==t>0)this.version++;this._dispersion=t}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(t){if(this._retroreflectivity>0!==t>0)this.version++;this._retroreflectivity=t}get sheen(){return this._sheen}set sheen(t){if(this._sheen>0!==t>0)this.version++;this._sheen=t}get transmission(){return this._transmission}set transmission(t){if(this._transmission>0!==t>0)this.version++;this._transmission=t}get iridescenceThicknessRange(){return Ki('MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".'),[this.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum]}set iridescenceThicknessRange(t){Ki('MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".'),this.iridescenceThicknessMinimum=t[0],this.iridescenceThicknessMaximum=t[1]}copy(t){return super.copy(t),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=t.anisotropy,this.anisotropyRotation=t.anisotropyRotation,this.anisotropyMap=t.anisotropyMap,this.clearcoat=t.clearcoat,this.clearcoatMap=t.clearcoatMap,this.clearcoatRoughness=t.clearcoatRoughness,this.clearcoatRoughnessMap=t.clearcoatRoughnessMap,this.clearcoatNormalMap=t.clearcoatNormalMap,this.clearcoatNormalScale.copy(t.clearcoatNormalScale),this.diffuseRoughness=t.diffuseRoughness,this.diffuseRoughnessMap=t.diffuseRoughnessMap,this.dispersion=t.dispersion,this.ior=t.ior,this.iridescence=t.iridescence,this.iridescenceMap=t.iridescenceMap,this.iridescenceIOR=t.iridescenceIOR,this.iridescenceThicknessMinimum=t.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum=t.iridescenceThicknessMaximum,this.iridescenceThicknessMap=t.iridescenceThicknessMap,this.retroreflectivity=t.retroreflectivity,this.sheen=t.sheen,this.sheenColor.copy(t.sheenColor),this.sheenColorMap=t.sheenColorMap,this.sheenRoughness=t.sheenRoughness,this.sheenRoughnessMap=t.sheenRoughnessMap,this.transmission=t.transmission,this.transmissionMap=t.transmissionMap,this.thickness=t.thickness,this.thicknessMap=t.thicknessMap,this.attenuationDistance=t.attenuationDistance,this.attenuationColor.copy(t.attenuationColor),this.specularIntensity=t.specularIntensity,this.specularIntensityMap=t.specularIntensityMap,this.specularColor.copy(t.specularColor),this.specularColorMap=t.specularColorMap,this}}class Tt extends nt{constructor(t){super(),this.isMeshPhongMaterial=!0,this.type="MeshPhongMaterial",this.color=new f(16777215),this.specular=new f(1118481),this.shininess=30,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new f(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new a(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Bt,this.combine=0,this.reflectivity=1,this.envMapIntensity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.specular.copy(t.specular),this.shininess=t.shininess,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.envMapIntensity=t.envMapIntensity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}}class yt extends nt{constructor(t){super(),this.isMeshLambertMaterial=!0,this.type="MeshLambertMaterial",this.color=new f(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new f(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new a(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new Bt,this.combine=0,this.reflectivity=1,this.envMapIntensity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.envMapIntensity=t.envMapIntensity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}}class Wl extends nt{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=3200,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}}class Vl extends nt{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}}class rc extends nt{constructor(t){super(),this.isMeshMatcapMaterial=!0,this.defines={MATCAP:""},this.type="MeshMatcapMaterial",this.color=new f(16777215),this.matcap=null,this.map=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=0,this.normalScale=new a(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.alphaMap=null,this.wireframe=!1,this.wireframeLinewidth=1,this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={MATCAP:""},this.color.copy(t.color),this.matcap=t.matcap,this.map=t.map,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.alphaMap=t.alphaMap,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.flatShading=t.flatShading,this.fog=t.fog,this}}function Ii(t,e){if(!t||t.constructor===e)return t;if(typeof e.BYTES_PER_ELEMENT==="number")return new e(t);return Array.prototype.slice.call(t)}function Vs(t){return t!==void 0&&t.inTangents!==void 0&&t.outTangents!==void 0}function Kf(t){function e(r,o){return t[r]-t[o]}let n=t.length,s=Array(n);for(let r=0;r!==n;++r)s[r]=r;return s.sort(e),s}function Mh(t,e,n){let s=t.length,r=new t.constructor(s);for(let o=0,c=0;c!==s;++o){let d=n[o]*e;for(let p=0;p!==e;++p)r[c++]=t[d+p]}return r}function Qf(t,e,n,s){let r=1,o=t[0];while(o!==void 0&&o[s]===void 0)o=t[r++];if(o===void 0)return;let c=o[s];if(c===void 0)return;if(Array.isArray(c))do{if(c=o[s],c!==void 0)e.push(o.time),n.push(...c);o=t[r++]}while(o!==void 0);else if(c.toArray!==void 0)do{if(c=o[s],c!==void 0)e.push(o.time),c.toArray(n,n.length);o=t[r++]}while(o!==void 0);else do{if(c=o[s],c!==void 0)e.push(o.time),n.push(c);o=t[r++]}while(o!==void 0)}class Yi{constructor(t,e,n,s){this.parameterPositions=t,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new e.constructor(n),this.sampleValues=e,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(t){let e=this.parameterPositions,n=this._cachedIndex,s=e[n],r=e[n-1];n:{t:{let o;e:{i:if(!(t<s)){for(let c=n+2;;){if(s===void 0){if(t<r)break i;return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===c)break;if(r=s,s=e[++n],t<s)break t}o=e.length;break e}if(!(t>=r)){let c=e[1];if(t<c)n=2,r=c;for(let d=n-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===d)break;if(s=r,r=e[--n-1],t>=r)break t}o=n,n=0;break e}break n}while(n<o){let c=n+o>>>1;if(t<e[c])o=c;else n=c+1}if(s=e[n],r=e[n-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,r,s)}return this.interpolate_(n,r,t,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(t){let e=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=t*s;for(let o=0;o!==s;++o)e[o]=n[r+o];return e}interpolate_(){throw Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}}class Xl extends Yi{constructor(t,e,n,s){super(t,e,n,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:2400,endingEnd:2400}}intervalChanged_(t,e,n){let s=this.parameterPositions,r=t-2,o=t+1,c=s[r],d=s[o];if(c===void 0)switch(this.getSettings_().endingStart){case 2401:r=t,c=2*e-n;break;case 2402:r=s.length-2,c=e+s[r]-s[r+1];break;default:r=t,c=n}if(d===void 0)switch(this.getSettings_().endingEnd){case 2401:o=t,d=2*n-e;break;case 2402:o=1,d=n+s[1]-s[0];break;default:o=t-1,d=e}let p=(n-e)*.5,g=this.valueSize;this._weightPrev=p/(e-c),this._weightNext=p/(d-n),this._offsetPrev=r*g,this._offsetNext=o*g}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,c=this.valueSize,d=t*c,p=d-c,g=this._offsetPrev,x=this._offsetNext,y=this._weightPrev,v=this._weightNext,S=(n-e)/(s-e),A=S*S,L=A*S,b=-y*L+2*y*A-y*S,T=(1+y)*L+(-1.5-2*y)*A+(-.5+y)*S+1,O=(-1-v)*L+(1.5+v)*A+.5*S,D=v*L-v*A;for(let I=0;I!==c;++I)r[I]=b*o[g+I]+T*o[p+I]+O*o[d+I]+D*o[x+I];return r}}class Yl extends Yi{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,c=this.valueSize,d=t*c,p=d-c,g=(n-e)/(s-e),x=1-g;for(let y=0;y!==c;++y)r[y]=o[p+y]*x+o[d+y]*g;return r}}class Zl extends Yi{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t){return this.copySampleValue_(t-1)}}class jl extends Yi{interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,c=this.valueSize,d=t*c,p=d-c,g=this.inTangents,x=this.outTangents;if(!g||!x){let S=(n-e)/(s-e),A=1-S;for(let L=0;L!==c;++L)r[L]=o[p+L]*A+o[d+L]*S;return r}let y=c*2,v=t-1;for(let S=0;S!==c;++S){let A=o[p+S],L=o[d+S],b=v*y+S*2,T=x[b],O=x[b+1],D=t*y+S*2,I=g[D],k=g[D+1],W=tp(n,e,T,I,s);r[S]=Cu(W,A,O,k,L)}return r}}function Cu(t,e,n,s,r){let o=1-t;return o*o*o*e+3*o*o*t*n+3*o*t*t*s+t*t*t*r}function jf(t,e,n,s,r){let o=1-t;return 3*o*o*(n-e)+6*o*t*(s-n)+3*t*t*(r-s)}function tp(t,e,n,s,r){let o=(t-e)/(r-e);for(let c=0;c<8;c++){let d=Cu(o,e,n,s,r)-t;if(Math.abs(d)<1e-10)break;let p=jf(o,e,n,s,r);if(Math.abs(p)<1e-10)break;o=Math.max(0,Math.min(1,o-d/p))}return o}class Jn{constructor(t,e,n,s){if(t===void 0)throw Error("THREE.KeyframeTrack: track name is undefined");if(e===void 0||e.length===0)throw Error("THREE.KeyframeTrack: no keyframes in track named "+t);this.name=t,this.times=Ii(e,this.TimeBufferType),this.values=Ii(n,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(t){let e=t.constructor,n;if(e.toJSON!==this.toJSON)n=e.toJSON(t);else{n={name:t.name,times:Ii(t.times,Array),values:Ii(t.values,Array)};let s=t.getInterpolation();if(s!==t.DefaultInterpolation)n.interpolation=s;if(Vs(t.settings))n.settings={inTangents:Ii(t.settings.inTangents,Array),outTangents:Ii(t.settings.outTangents,Array)}}return n.type=t.ValueTypeName,n}InterpolantFactoryMethodDiscrete(t){return new Zl(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodLinear(t){return new Yl(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodSmooth(t){return new Xl(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodBezier(t){let e=new jl(this.times,this.values,this.getValueSize(),t);if(this.settings)e.inTangents=this.settings.inTangents,e.outTangents=this.settings.outTangents;return e}setInterpolation(t){let e;switch(t){case 2300:e=this.InterpolantFactoryMethodDiscrete;break;case 2301:e=this.InterpolantFactoryMethodLinear;break;case 2302:e=this.InterpolantFactoryMethodSmooth;break;case 2303:e=this.InterpolantFactoryMethodBezier;break}if(e===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(t!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw Error(n);return Ce("KeyframeTrack:",n),this}return this.createInterpolant=e,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return 2300;case this.InterpolantFactoryMethodLinear:return 2301;case this.InterpolantFactoryMethodSmooth:return 2302;case this.InterpolantFactoryMethodBezier:return 2303}}getValueSize(){return this.values.length/this.times.length}shift(t){if(t!==0){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]+=t;if(Vs(this.settings))bh(this.settings.inTangents,t),bh(this.settings.outTangents,t)}return this}scale(t){if(t!==1){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]*=t;if(Vs(this.settings))Th(this.settings.inTangents,t),Th(this.settings.outTangents,t)}return this}trim(t,e){let n=this.times,s=n.length,r=0,o=s-1;while(r!==s&&n[r]<t)++r;while(o!==-1&&n[o]>e)--o;if(++o,r!==0||o!==s){if(r>=o)o=Math.max(o,1),r=o-1;let c=this.getValueSize();this.times=n.slice(r,o),this.values=this.values.slice(r*c,o*c)}return this}validate(){let t=!0,e=this.getValueSize();if(e-Math.floor(e)!==0)Ve("KeyframeTrack: Invalid value size in track.",this),t=!1;let n=this.times,s=this.values,r=n.length;if(r===0)Ve("KeyframeTrack: Track is empty.",this),t=!1;let o=null;for(let c=0;c!==r;c++){let d=n[c];if(typeof d==="number"&&isNaN(d)){Ve("KeyframeTrack: Time is not a valid number.",this,c,d),t=!1;break}if(o!==null&&o>d){Ve("KeyframeTrack: Out of order keys.",this,c,d,o),t=!1;break}o=d}if(s!==void 0){if(Pd(s))for(let c=0,d=s.length;c!==d;++c){let p=s[c];if(isNaN(p)){Ve("KeyframeTrack: Value is not a valid number.",this,c,p),t=!1;break}}}return t}optimize(){let t=this.times.slice(),e=this.values.slice(),n=this.getValueSize(),s=this.getInterpolation()===2302,r=t.length-1,o=1;for(let c=1;c<r;++c){let d=!1,p=t[c],g=t[c+1];if(p!==g&&(c!==1||p!==t[0]))if(!s){let x=c*n,y=x-n,v=x+n;for(let S=0;S!==n;++S){let A=e[x+S];if(A!==e[y+S]||A!==e[v+S]){d=!0;break}}}else d=!0;if(d){if(c!==o){t[o]=t[c];let x=c*n,y=o*n;for(let v=0;v!==n;++v)e[y+v]=e[x+v]}++o}}if(r>0){t[o]=t[r];for(let c=r*n,d=o*n,p=0;p!==n;++p)e[d+p]=e[c+p];++o}if(o!==t.length)this.times=t.slice(0,o),this.values=e.slice(0,o*n);else this.times=t,this.values=e;return this}clone(){let t=this.times.slice(),e=this.values.slice(),s=new this.constructor(this.name,t,e);if(s.createInterpolant=this.createInterpolant,Vs(this.settings))s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()};return s}}function bh(t,e){for(let n=0,s=t.length;n!==s;n+=2)t[n]+=e}function Th(t,e){for(let n=0,s=t.length;n!==s;n+=2)t[n]*=e}Jn.prototype.ValueTypeName="";Jn.prototype.TimeBufferType=Float32Array;Jn.prototype.ValueBufferType=Float32Array;Jn.prototype.DefaultInterpolation=2301;class Bi extends Jn{constructor(t,e,n){super(t,e,n)}}Bi.prototype.ValueTypeName="bool";Bi.prototype.ValueBufferType=Array;Bi.prototype.DefaultInterpolation=2300;Bi.prototype.InterpolantFactoryMethodLinear=void 0;Bi.prototype.InterpolantFactoryMethodSmooth=void 0;class Ga extends Jn{constructor(t,e,n,s){super(t,e,n,s)}}Ga.prototype.ValueTypeName="color";class fr extends Jn{constructor(t,e,n,s){super(t,e,n,s)}}fr.prototype.ValueTypeName="number";class pc extends Yi{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,o=this.sampleValues,c=this.valueSize,d=(n-e)/(s-e),p=t*c;for(let g=p+c;p!==g;p+=4)we.slerpFlat(r,0,o,p-c,o,p,d);return r}}class hr extends Jn{constructor(t,e,n,s){super(t,e,n,s)}InterpolantFactoryMethodLinear(t){return new pc(this.times,this.values,this.getValueSize(),t)}}hr.prototype.ValueTypeName="quaternion";hr.prototype.InterpolantFactoryMethodSmooth=void 0;class zi extends Jn{constructor(t,e,n){super(t,e,n)}}zi.prototype.ValueTypeName="string";zi.prototype.ValueBufferType=Array;zi.prototype.DefaultInterpolation=2300;zi.prototype.InterpolantFactoryMethodLinear=void 0;zi.prototype.InterpolantFactoryMethodSmooth=void 0;class Jr extends Jn{constructor(t,e,n,s){super(t,e,n,s)}}Jr.prototype.ValueTypeName="vector";class oc{constructor(t="",e=-1,n=[],s=2500){if(this.name=t,this.tracks=n,this.duration=e,this.blendMode=s,this.uuid=ni(),this.userData={},this.duration<0)this.resetDuration()}static parse(t){let e=[],n=t.tracks,s=1/(t.fps||1);for(let o=0,c=n.length;o!==c;++o)e.push(np(n[o]).scale(s));let r=new this(t.name,t.duration,e,t.blendMode);return r.uuid=t.uuid,r.userData=JSON.parse(t.userData||"{}"),r}static toJSON(t){let e=[],n=t.tracks,s={name:t.name,duration:t.duration,tracks:e,uuid:t.uuid,blendMode:t.blendMode,userData:JSON.stringify(t.userData)};for(let r=0,o=n.length;r!==o;++r)e.push(Jn.toJSON(n[r]));return s}static CreateFromMorphTargetSequence(t,e,n,s){let r=e.length,o=[];for(let c=0;c<r;c++){let d=[],p=[];d.push((c+r-1)%r,c,(c+1)%r),p.push(0,1,0);let g=Kf(d);if(d=Mh(d,1,g),p=Mh(p,1,g),!s&&d[0]===0)d.push(r),p.push(p[0]);o.push(new fr(".morphTargetInfluences["+e[c].name+"]",d,p).scale(1/n))}return new this(t,-1,o)}static findByName(t,e){let n=t;if(!Array.isArray(t)){let s=t;n=s.geometry&&s.geometry.animations||s.animations}for(let s=0;s<n.length;s++)if(n[s].name===e)return n[s];return null}static CreateClipsFromMorphTargetSequences(t,e,n){let s={},r=/^([\w-]*?)([\d]+)$/;for(let c=0,d=t.length;c<d;c++){let p=t[c],g=p.name.match(r);if(g&&g.length>1){let x=g[1],y=s[x];if(!y)s[x]=y=[];y.push(p)}}let o=[];for(let c in s)o.push(this.CreateFromMorphTargetSequence(c,s[c],e,n));return o}resetDuration(){let t=this.tracks,e=0;for(let n=0,s=t.length;n!==s;++n){let r=this.tracks[n];e=Math.max(e,r.times[r.times.length-1])}return this.duration=e,this}trim(){for(let t=0;t<this.tracks.length;t++)this.tracks[t].trim(0,this.duration);return this}validate(){let t=!0;for(let e=0;e<this.tracks.length;e++)t=t&&this.tracks[e].validate();return t}optimize(){for(let t=0;t<this.tracks.length;t++)this.tracks[t].optimize();return this}clone(){let t=[];for(let n=0;n<this.tracks.length;n++)t.push(this.tracks[n].clone());let e=new this.constructor(this.name,this.duration,t,this.blendMode);return e.userData=JSON.parse(JSON.stringify(this.userData)),e}toJSON(){return this.constructor.toJSON(this)}}function ep(t){switch(t.toLowerCase()){case"scalar":case"double":case"float":case"number":case"integer":return fr;case"vector":case"vector2":case"vector3":case"vector4":return Jr;case"color":return Ga;case"quaternion":return hr;case"bool":case"boolean":return Bi;case"string":return zi}throw Error("THREE.KeyframeTrack: Unsupported typeName: "+t)}function np(t){if(t.type===void 0)throw Error("THREE.KeyframeTrack: track type undefined, can not parse");let e=ep(t.type);if(t.times===void 0){let s=[],r=[];Qf(t.keys,s,r,"value"),t.times=s,t.values=r}let n;if(e.parse!==void 0)n=e.parse(t);else n=new e(t.name,t.times,t.values,t.interpolation);if(Vs(t.settings))n.settings={inTangents:Ii(t.settings.inTangents,Float32Array),outTangents:Ii(t.settings.outTangents,Float32Array)};return n}var li={enabled:!1,files:{},add:function(t,e){if(this.enabled===!1)return;if(Eh(t))return;this.files[t]=e},get:function(t){if(this.enabled===!1)return;if(Eh(t))return;return this.files[t]},remove:function(t){delete this.files[t]},clear:function(){this.files={}}};function Eh(t){try{let e=t.slice(t.indexOf(":")+1);return new URL(e).protocol==="blob:"}catch(e){return!1}}class gc{constructor(t,e,n){let s=this,r=!1,o=0,c=0,d=void 0,p=[];this.onStart=void 0,this.onLoad=t,this.onProgress=e,this.onError=n,this._abortController=null,this.itemStart=function(g){if(c++,r===!1){if(s.onStart!==void 0)s.onStart(g,o,c)}r=!0},this.itemEnd=function(g){if(o++,s.onProgress!==void 0)s.onProgress(g,o,c);if(o===c){if(r=!1,s.onLoad!==void 0)s.onLoad()}},this.itemError=function(g){if(s.onError!==void 0)s.onError(g)},this.resolveURL=function(g){if(g=g.normalize("NFC"),d)return d(g);return g},this.setURLModifier=function(g){return d=g,this},this.addHandler=function(g,x){return p.push(g,x),this},this.removeHandler=function(g){let x=p.indexOf(g);if(x!==-1)p.splice(x,2);return this},this.getHandler=function(g){for(let x=0,y=p.length;x<y;x+=2){let v=p[x],S=p[x+1];if(v.global)v.lastIndex=0;if(v.test(g))return S}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){if(!this._abortController)this._abortController=new AbortController;return this._abortController}}var Pu=new gc;class ri{constructor(t){if(this.manager=t!==void 0?t:Pu,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u")__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(t,e){let n=this;return new Promise(function(s,r){n.load(t,s,e,r)})}parse(){}setCrossOrigin(t){return this.crossOrigin=t,this}setWithCredentials(t){return this.withCredentials=t,this}setPath(t){return this.path=t,this}setResourcePath(t){return this.resourcePath=t,this}setRequestHeader(t){return this.requestHeader=t,this}setPriority(t){return this.priority=t,this}setCache(t){return this.cache=t,this}abort(){return this}}ri.DEFAULT_MATERIAL_NAME="__DEFAULT";var vi={};class Lu extends Error{constructor(t,e){super(t),this.response=e}}class as extends ri{constructor(t){super(t),this.mimeType="",this.responseType="",this._abortController=new AbortController}load(t,e,n,s){if(t===void 0)t="";if(this.path!==void 0)t=this.path+t;t=this.manager.resolveURL(t);let r=li.get(`file:${t}`);if(r!==void 0){this.manager.itemStart(t),setTimeout(()=>{if(e)e(r);this.manager.itemEnd(t)},0);return}if(vi[t]!==void 0){vi[t].push({onLoad:e,onProgress:n,onError:s});return}vi[t]=[],vi[t].push({onLoad:e,onProgress:n,onError:s});let o=new Request(t,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?"include":"same-origin",priority:this.priority,cache:this.cache,signal:typeof AbortSignal.any==="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),c=this.mimeType,d=this.responseType;fetch(o).then((p)=>{if(p.status===200||p.status===0){if(p.status===0)Ce("FileLoader: HTTP Status 0 received.");if(typeof ReadableStream>"u"||p.body===void 0||p.body.getReader===void 0)return p;let g=vi[t],x=p.body.getReader(),y=p.headers.get("X-File-Size")||p.headers.get("Content-Length"),v=y?parseInt(y):0,S=v!==0,A=0,L=new ReadableStream({start(b){T();function T(){x.read().then(({done:O,value:D})=>{if(O)b.close();else{A+=D.byteLength;let I=new ProgressEvent("progress",{lengthComputable:S,loaded:A,total:v});for(let k=0,W=g.length;k<W;k++){let E=g[k];if(E.onProgress)E.onProgress(I)}b.enqueue(D),T()}},(O)=>{b.error(O)})}}});return new Response(L)}else throw new Lu(`fetch for "${p.url}" responded with ${p.status}: ${p.statusText}`,p)}).then((p)=>{switch(d){case"arraybuffer":return p.arrayBuffer();case"blob":return p.blob();case"document":return p.text().then((g)=>new DOMParser().parseFromString(g,c));case"json":return p.json();default:if(c==="")return p.text();else{let x=/charset="?([^;"\s]*)"?/i.exec(c),y=x&&x[1]?x[1].toLowerCase():void 0,v=new TextDecoder(y);return p.arrayBuffer().then((S)=>v.decode(S))}}}).then((p)=>{li.add(`file:${t}`,p);let g=vi[t];delete vi[t];for(let x=0,y=g.length;x<y;x++){let v=g[x];if(v.onLoad)v.onLoad(p)}}).catch((p)=>{let g=vi[t];if(g===void 0)throw this.manager.itemError(t),p;delete vi[t];for(let x=0,y=g.length;x<y;x++){let v=g[x];if(v.onError)v.onError(p)}this.manager.itemError(t)}).finally(()=>{this.manager.itemEnd(t)}),this.manager.itemStart(t)}setResponseType(t){return this.responseType=t,this}setMimeType(t){return this.mimeType=t,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}}class sc extends ri{constructor(t){super(t)}load(t,e,n,s){let r=this,o=[],c=new bn,d=new as(this.manager);d.setPriority(this.priority),d.setCache(this.cache),d.setPath(this.path),d.setResponseType("arraybuffer"),d.setRequestHeader(this.requestHeader),d.setWithCredentials(r.withCredentials);let p=0;function g(x){d.load(t[x],function(y){let v=r.parse(y,!0);if(o[x]={width:v.width,height:v.height,format:v.format,mipmaps:v.mipmaps},p+=1,p===6){if(v.mipmapCount===1)c.minFilter=1006;if(c.image=o,c.format=v.format,c.needsUpdate=!0,e)e(c)}},n,s)}if(Array.isArray(t))for(let x=0,y=t.length;x<y;++x)g(x);else d.load(t,function(x){let y=r.parse(x,!0);if(y.isCubemap){let v=y.mipmaps.length/y.mipmapCount;for(let S=0;S<v;S++){o[S]={mipmaps:[]};for(let A=0;A<y.mipmapCount;A++)o[S].mipmaps.push(y.mipmaps[S*y.mipmapCount+A]),o[S].format=y.format,o[S].width=y.width,o[S].height=y.height}c.image=o}else c.image.width=y.width,c.image.height=y.height,c.mipmaps=y.mipmaps;if(y.mipmapCount===1)c.minFilter=1006;if(c.format=y.format,c.needsUpdate=!0,e)e(c)},n,s);return c}}var Ss=new WeakMap;class _c extends ri{constructor(t){super(t)}load(t,e,n,s){if(this.path!==void 0)t=this.path+t;t=this.manager.resolveURL(t);let r=this,o=li.get(`image:${t}`);if(o!==void 0){if(o.complete===!0)r.manager.itemStart(t),setTimeout(function(){if(e)e(o);r.manager.itemEnd(t)},0);else{let x=Ss.get(o);if(x===void 0)x=[],Ss.set(o,x);x.push({onLoad:e,onError:s})}return o}let c=ws("img");function d(){if(g(),e)e(this);let x=Ss.get(this)||[];for(let y=0;y<x.length;y++){let v=x[y];if(v.onLoad)v.onLoad(this)}Ss.delete(this),r.manager.itemEnd(t)}function p(x){if(g(),s)s(x);li.remove(`image:${t}`);let y=Ss.get(this)||[];for(let v=0;v<y.length;v++){let S=y[v];if(S.onError)S.onError(x)}Ss.delete(this),r.manager.itemError(t),r.manager.itemEnd(t)}function g(){c.removeEventListener("load",d,!1),c.removeEventListener("error",p,!1)}if(c.addEventListener("load",d,!1),c.addEventListener("error",p,!1),t.slice(0,5)!=="data:"){if(this.crossOrigin!==void 0)c.crossOrigin=this.crossOrigin}return li.add(`image:${t}`,c),r.manager.itemStart(t),c.fetchPriority=this.priority,c.src=t,c}}class qr extends ri{constructor(t){super(t)}load(t,e,n,s){let r=new Z,o=new _c(this.manager);return o.setPriority(this.priority),o.setCache(this.cache),o.setCrossOrigin(this.crossOrigin),o.setPath(this.path),o.load(t,function(c){if(r.image=c,r.needsUpdate=!0,e!==void 0)e(r)},n,s),r}}class In extends he{static registerNode(t){this.prototype._lightNode=t}constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new f(t),this.intensity=e}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){let e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,e}}class $t extends In{constructor(t,e,n){super(t,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy(he.DEFAULT_UP),this.updateMatrix(),this.groundColor=new f(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}toJSON(t){let e=super.toJSON(t);return e.object.groundColor=this.groundColor.getHex(),e}}var Eo=new u,Ah=new i,wh=new i;class Qr{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.biasNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new a(512,512),this.mapType=1009,this.map=null,this.mapPass=null,this.matrix=new u,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new dt,this._frameExtents=new a(1,1),this._viewportCount=1,this._viewports=[new B(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(t){let e=this.camera;Ah.setFromMatrixPosition(t.matrixWorld),e.position.copy(Ah),wh.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(wh),e.updateMatrixWorld(),this._updateMatrix(e,this.matrix,this._frustum)}_updateMatrix(t,e,n,s){Eo.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),n.setFromProjectionMatrix(Eo,t.coordinateSystem,t.reversedDepth);let r=this._frameExtents,o=s?s.z/r.x:1,c=s?s.w/r.y:1,d=s?s.x/r.x:0,p=s?s.y/r.y:0;if(t.coordinateSystem===2001||t.reversedDepth)e.set(.5*o,0,0,.5*o+d,0,.5*c,0,.5*c+p,0,0,1,0,0,0,0,1);else e.set(.5*o,0,0,.5*o+d,0,.5*c,0,.5*c+p,0,0,.5,.5,0,0,0,1);e.multiply(Eo)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){if(this.map)this.map.dispose();if(this.mapPass)this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.autoUpdate=t.autoUpdate,this.needsUpdate=t.needsUpdate,this.normalBias=t.normalBias,this.blurSamples=t.blurSamples,this.mapSize.copy(t.mapSize),this.mapType=t.mapType,this.biasNode=t.biasNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let t={};return t.intensity=this.intensity,t.bias=this.bias,t.normalBias=this.normalBias,t.radius=this.radius,t.blurSamples=this.blurSamples,t.mapSize=this.mapSize.toArray(),t.mapType=this.mapType,t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}}var oa=new i,la=new we,ai=new i;class ka extends he{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new u,this.projectionMatrix=new u,this.projectionMatrixInverse=new u,this.coordinateSystem=2e3,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){if(super.updateMatrixWorld(t),this.matrixWorld.decompose(oa,la,ai),ai.x===1&&ai.y===1&&ai.z===1)this.matrixWorldInverse.copy(this.matrixWorld).invert();else this.matrixWorldInverse.compose(oa,la,ai.set(1,1,1)).invert()}updateWorldMatrix(t,e,n=!1){if(super.updateWorldMatrix(t,e,n),this.matrixWorld.decompose(oa,la,ai),ai.x===1&&ai.y===1&&ai.z===1)this.matrixWorldInverse.copy(this.matrixWorld).invert();else this.matrixWorldInverse.compose(oa,la,ai.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}}var Ri=new i,Rh=new a,Ch=new a;class re extends ka{constructor(t=50,e=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){let e=.5*this.getFilmHeight()/t;this.fov=Qi*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){let t=Math.tan(Xs*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return Qi*2*Math.atan(Math.tan(Xs*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,n){Ri.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(Ri.x,Ri.y).multiplyScalar(-t/Ri.z),Ri.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Ri.x,Ri.y).multiplyScalar(-t/Ri.z)}getViewSize(t,e){return this.getViewBounds(t,Rh,Ch),e.subVectors(Ch,Rh)}setViewOffset(t,e,n,s,r,o){if(this.aspect=t/e,this.view===null)this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1};this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){if(this.view!==null)this.view.enabled=!1;this.updateProjectionMatrix()}updateProjectionMatrix(){let t=this.near,e=t*Math.tan(Xs*.5*this.fov)/this.zoom,n=2*e,s=this.aspect*n,r=-.5*s,o=this.view;if(this.view!==null&&this.view.enabled){let{fullWidth:d,fullHeight:p}=o;r+=o.offsetX*s/d,e-=o.offsetY*n/p,s*=o.width/d,n*=o.height/p}let c=this.filmOffset;if(c!==0)r+=t*c/this.getFilmWidth();this.projectionMatrix.makePerspective(r,r+s,e,e-n,t,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);if(e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null)e.object.view=Object.assign({},this.view);return e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}}class Nu extends Qr{constructor(){super(new re(50,1,.5,500)),this.isSpotLightShadow=!0,this.focus=1,this.aspect=1}updateMatrices(t){let e=this.camera,n=Qi*2*t.angle*this.focus,s=this.mapSize.width/this.mapSize.height*this.aspect,r=t.distance||e.far;if(n!==e.fov||s!==e.aspect||r!==e.far)e.fov=n,e.aspect=s,e.far=r,e.updateProjectionMatrix();super.updateMatrices(t)}copy(t){return super.copy(t),this.focus=t.focus,this.aspect=t.aspect,this}toJSON(){let t=super.toJSON();return t.focus=this.focus,t.aspect=this.aspect,t}}class ac extends In{constructor(t,e,n=0,s=Math.PI/3,r=0,o=2){super(t,e),this.isSpotLight=!0,this.type="SpotLight",this.position.copy(he.DEFAULT_UP),this.updateMatrix(),this.target=new he,this.distance=n,this.angle=s,this.penumbra=r,this.decay=o,this.map=null,this.shadow=new Nu}get power(){return this.intensity*Math.PI}set power(t){this.intensity=t/Math.PI}dispose(){super.dispose(),this.shadow.dispose()}copy(t,e){return super.copy(t,e),this.distance=t.distance,this.angle=t.angle,this.penumbra=t.penumbra,this.decay=t.decay,this.target=t.target.clone(),this.map=t.map,this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);if(e.object.distance=this.distance,e.object.angle=this.angle,e.object.decay=this.decay,e.object.penumbra=this.penumbra,e.object.target=this.target.uuid,this.map&&this.map.isTexture)e.object.map=this.map.toJSON(t).uuid;return e.object.shadow=this.shadow.toJSON(),e}}class Du extends Qr{constructor(){super(new re(90,1,.5,500)),this.isPointLightShadow=!0}}class oi extends In{constructor(t,e,n=0,s=2){super(t,e),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=s,this.shadow=new Du}get power(){return this.intensity*4*Math.PI}set power(t){this.intensity=t/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(t,e){return super.copy(t,e),this.distance=t.distance,this.decay=t.decay,this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);return e.object.distance=this.distance,e.object.decay=this.decay,e.object.shadow=this.shadow.toJSON(),e}}class rt extends ka{constructor(t=-1,e=1,n=1,s=-1,r=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=n,this.bottom=s,this.near=r,this.far=o,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,n,s,r,o){if(this.view===null)this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1};this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){if(this.view!==null)this.view.enabled=!1;this.updateProjectionMatrix()}updateProjectionMatrix(){let t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=n-t,o=n+t,c=s+e,d=s-e;if(this.view!==null&&this.view.enabled){let p=(this.right-this.left)/this.view.fullWidth/this.zoom,g=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=p*this.view.offsetX,o=r+p*this.view.width,c-=g*this.view.offsetY,d=c-g*this.view.height}this.projectionMatrix.makeOrthographic(r,o,c,d,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);if(e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null)e.object.view=Object.assign({},this.view);return e}}class Uu extends Qr{constructor(){super(new rt(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}}class ot extends In{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy(he.DEFAULT_UP),this.updateMatrix(),this.target=new he,this.shadow=new Uu}dispose(){super.dispose(),this.shadow.dispose()}copy(t){return super.copy(t),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);return e.object.shadow=this.shadow.toJSON(),e.object.target=this.target.uuid,e}}class lc extends In{constructor(t,e){super(t,e),this.isAmbientLight=!0,this.type="AmbientLight"}}class mr{static extractUrlBase(t){let e=t.lastIndexOf("/");if(e===-1)return"./";return t.slice(0,e+1)}static resolveURL(t,e){if(typeof t!=="string"||t==="")return"";if(/^https?:\/\//i.test(e)&&/^\//.test(t))e=e.replace(/(^https?:\/\/[^\/]+).*/i,"$1");if(/^(https?:)?\/\//i.test(t))return t;if(/^data:.*,.*$/i.test(t))return t;if(/^blob:.*$/i.test(t))return t;return e+t}}class cc extends h{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type="InstancedBufferGeometry",this.instanceCount=1/0}copy(t){return super.copy(t),this.instanceCount=t.instanceCount,this}toJSON(){let t=super.toJSON();return t.instanceCount=this.instanceCount,t.isInstancedBufferGeometry=!0,t}}var Ao=new WeakMap;class uc extends ri{constructor(t){if(super(t),this.isImageBitmapLoader=!0,typeof createImageBitmap>"u")Ce("ImageBitmapLoader: createImageBitmap() not supported.");if(typeof fetch>"u")Ce("ImageBitmapLoader: fetch() not supported.");this.options={premultiplyAlpha:"none"},this._abortController=new AbortController}setOptions(t){return this.options=t,this}load(t,e,n,s){if(t===void 0)t="";if(this.path!==void 0)t=this.path+t;t=this.manager.resolveURL(t);let r=this,o=li.get(`image-bitmap:${t}`);if(o!==void 0){if(r.manager.itemStart(t),o.then){o.then((p)=>{if(Ao.has(o)===!0){if(s)s(Ao.get(o));r.manager.itemError(t),r.manager.itemEnd(t)}else{if(e)e(p);r.manager.itemEnd(t)}});return}setTimeout(function(){if(e)e(o);r.manager.itemEnd(t)},0);return}let c={};c.credentials=this.withCredentials||this.crossOrigin!=="anonymous"?"include":"same-origin",c.headers=this.requestHeader,c.priority=this.priority,c.cache=this.cache,c.signal=typeof AbortSignal.any==="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal;let d=fetch(t,c).then(function(p){return p.blob()}).then(function(p){return createImageBitmap(p,Object.assign({},r.options,{colorSpaceConversion:"none"}))}).then(function(p){if(li.add(`image-bitmap:${t}`,p),e)e(p);return r.manager.itemEnd(t),p}).catch(function(p){if(s)s(p);Ao.set(d,p),li.remove(`image-bitmap:${t}`),r.manager.itemError(t),r.manager.itemEnd(t)});li.add(`image-bitmap:${t}`,d),r.manager.itemStart(t)}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}}var Ms=-90,bs=1;class vr extends he{constructor(t,e,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new re(Ms,bs,t,e);s.layers=this.layers,this.add(s);let r=new re(Ms,bs,t,e);r.layers=this.layers,this.add(r);let o=new re(Ms,bs,t,e);o.layers=this.layers,this.add(o);let c=new re(Ms,bs,t,e);c.layers=this.layers,this.add(c);let d=new re(Ms,bs,t,e);d.layers=this.layers,this.add(d);let p=new re(Ms,bs,t,e);p.layers=this.layers,this.add(p)}updateCoordinateSystem(){let t=this.coordinateSystem,e=this.children.concat(),[n,s,r,o,c,d]=e;for(let p of e)this.remove(p);if(t===2e3)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),c.up.set(0,1,0),c.lookAt(0,0,1),d.up.set(0,1,0),d.lookAt(0,0,-1);else if(t===2001)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),c.up.set(0,-1,0),c.lookAt(0,0,1),d.up.set(0,-1,0),d.lookAt(0,0,-1);else throw Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(let p of e)this.add(p),p.updateMatrixWorld()}update(t,e){if(this.parent===null)this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:s}=this;if(this.coordinateSystem!==t.coordinateSystem)this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem();let[r,o,c,d,p,g]=this.children,x=t.getRenderTarget(),y=t.getActiveCubeFace(),v=t.getActiveMipmapLevel(),S=t.xr.enabled;t.xr.enabled=!1;let A=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let L=!1;if(t.isWebGLRenderer===!0)L=t.state.buffers.depth.getReversed();else L=t.reversedDepthBuffer;if(t.setRenderTarget(n,0,s),L&&t.autoClear===!1)t.clearDepth();if(t.render(e,r),t.setRenderTarget(n,1,s),L&&t.autoClear===!1)t.clearDepth();if(t.render(e,o),t.setRenderTarget(n,2,s),L&&t.autoClear===!1)t.clearDepth();if(t.render(e,c),t.setRenderTarget(n,3,s),L&&t.autoClear===!1)t.clearDepth();if(t.render(e,d),t.setRenderTarget(n,4,s),L&&t.autoClear===!1)t.clearDepth();if(t.render(e,p),n.texture.mipmapsAutoUpdate=A,t.setRenderTarget(n,5,s),L&&t.autoClear===!1)t.clearDepth();t.render(e,g),t.setRenderTarget(x,y,v),t.xr.enabled=S,n.texture.needsPMREMUpdate=!0}}class xc extends re{constructor(t=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=t,this.perCameraFrustumCulled=!1}}var vc="\\[\\]\\.:\\/",ip=new RegExp("["+vc+"]","g"),yc="[^"+vc+"]",sp="[^"+vc.replace("\\.","")+"]",rp=/((?:WC+[\/:])*)/.source.replace("WC",yc),ap=/(WCOD+)?/.source.replace("WCOD",sp),op=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",yc),lp=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",yc),cp=new RegExp("^"+rp+ap+op+lp+"$"),hp=["material","materials","bones","map"];class Fu{constructor(t,e,n){let s=n||be.parseTrackName(e);this._targetGroup=t,this._bindings=t.subscribe_(e,s)}getValue(t,e){this.bind();let n=this._targetGroup.nCachedObjects_,s=this._bindings[n];if(s!==void 0)s.getValue(t,e)}setValue(t,e){let n=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=n.length;s!==r;++s)n[s].setValue(t,e)}bind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].bind()}unbind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].unbind()}}class be{constructor(t,e,n){this.path=e,this.parsedPath=n||be.parseTrackName(e),this.node=be.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,e,n){if(!(t&&t.isAnimationObjectGroup))return new be(t,e,n);else return new be.Composite(t,e,n)}static sanitizeNodeName(t){return t.replace(/\s/g,"_").replace(ip,"")}static parseTrackName(t){let e=cp.exec(t);if(e===null)throw Error("THREE.PropertyBinding: Cannot parse trackName: "+t);let n={nodeName:e[2],objectName:e[3],objectIndex:e[4],propertyName:e[5],propertyIndex:e[6]},s=n.nodeName&&n.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=n.nodeName.substring(s+1);if(hp.indexOf(r)!==-1)n.nodeName=n.nodeName.substring(0,s),n.objectName=r}if(n.propertyName===null||n.propertyName.length===0)throw Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+t);return n}static findNode(t,e){if(e===void 0||e===""||e==="."||e===-1||e===t.name||e===t.uuid)return t;if(t.skeleton){let n=t.skeleton.getBoneByName(e);if(n!==void 0)return n}if(t.children){let n=function(r){for(let o=0;o<r.length;o++){let c=r[o];if(c.name===e||c.uuid===e)return c;let d=n(c.children);if(d)return d}return null},s=n(t.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(t,e){t[e]=this.targetObject[this.propertyName]}_getValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)t[e++]=n[s]}_getValue_arrayElement(t,e){t[e]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(t,e){this.resolvedProperty.toArray(t,e)}_setValue_direct(t,e){this.targetObject[this.propertyName]=t[e]}_setValue_direct_setNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++]}_setValue_array_setNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(t,e){this.resolvedProperty[this.propertyIndex]=t[e]}_setValue_arrayElement_setNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(t,e){this.resolvedProperty.fromArray(t,e)}_setValue_fromArray_setNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(t,e){this.bind(),this.getValue(t,e)}_setValue_unbound(t,e){this.bind(),this.setValue(t,e)}bind(){let t=this.node,e=this.parsedPath,{objectName:n,propertyName:s,propertyIndex:r}=e;if(!t)t=be.findNode(this.rootNode,e.nodeName),this.node=t;if(this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){Ce("PropertyBinding: No target node found for track: "+this.path+".");return}if(n){let p=e.objectIndex;switch(n){case"materials":if(!t.material){Ve("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.materials){Ve("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}t=t.material.materials;break;case"bones":if(!t.skeleton){Ve("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}t=t.skeleton.bones;for(let g=0;g<t.length;g++)if(t[g].name===p){p=g;break}break;case"map":if("map"in t){t=t.map;break}if(!t.material){Ve("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.map){Ve("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}t=t.material.map;break;default:if(t[n]===void 0){Ve("PropertyBinding: Can not bind to objectName of node undefined.",this);return}t=t[n]}if(p!==void 0){if(t[p]===void 0){Ve("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,t);return}t=t[p]}}let o=t[s];if(o===void 0){let p=e.nodeName;Ve("PropertyBinding: Trying to update property for track: "+p+"."+s+" but it wasn't found.",t);return}let c=this.Versioning.None;if(this.targetObject=t,t.isMaterial===!0)c=this.Versioning.NeedsUpdate;else if(t.isObject3D===!0)c=this.Versioning.MatrixWorldNeedsUpdate;let d=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!t.geometry){Ve("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!t.geometry.morphAttributes){Ve("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}if(t.morphTargetDictionary[r]!==void 0)r=t.morphTargetDictionary[r]}d=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=r}else if(o.fromArray!==void 0&&o.toArray!==void 0)d=this.BindingType.HasFromToArray,this.resolvedProperty=o;else if(Array.isArray(o))d=this.BindingType.EntireArray,this.resolvedProperty=o;else this.propertyName=s;this.getValue=this.GetterByBindingType[d],this.setValue=this.SetterByBindingTypeAndVersioning[d][c]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}}be.Composite=Fu;be.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};be.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};be.prototype.GetterByBindingType=[be.prototype._getValue_direct,be.prototype._getValue_array,be.prototype._getValue_arrayElement,be.prototype._getValue_toArray];be.prototype.SetterByBindingTypeAndVersioning=[[be.prototype._setValue_direct,be.prototype._setValue_direct_setNeedsUpdate,be.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[be.prototype._setValue_array,be.prototype._setValue_array_setNeedsUpdate,be.prototype._setValue_array_setMatrixWorldNeedsUpdate],[be.prototype._setValue_arrayElement,be.prototype._setValue_arrayElement_setNeedsUpdate,be.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[be.prototype._setValue_fromArray,be.prototype._setValue_fromArray_setNeedsUpdate,be.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var j0=new Float32Array(1);class eo extends pn{constructor(t,e,n=1){super(t,e),this.isInstancedInterleavedBuffer=!0,this.meshPerAttribute=n}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}clone(t){let e=super.clone(t);return e.meshPerAttribute=this.meshPerAttribute,e}toJSON(t){let e=super.toJSON(t);return e.isInstancedInterleavedBuffer=!0,e.meshPerAttribute=this.meshPerAttribute,e}}class dc{constructor(t,e,n,s,r,o=!1){this.isGLBufferAttribute=!0,this.name="",this.buffer=t,this.type=e,this.itemSize=n,this.elementSize=s,this.count=r,this.normalized=o,this.version=0}set needsUpdate(t){if(t===!0)this.version++}setBuffer(t){return this.buffer=t,this}setType(t,e){return this.type=t,this.elementSize=e,this}setItemSize(t){return this.itemSize=t,this}setCount(t){return this.count=t,this}}var Ih=new u;class pe{constructor(t,e,n=0,s=1/0){this.ray=new it(t,e),this.near=n,this.far=s,this.camera=null,this.layers=new ir,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(t,e){this.ray.set(t,e)}setFromCamera(t,e){if(e.isPerspectiveCamera)this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(t.x,t.y,.5).unproject(e).sub(this.ray.origin).normalize(),this.camera=e;else if(e.isOrthographicCamera)this.ray.origin.set(t.x,t.y,e.projectionMatrix.elements[14]).unproject(e),this.ray.direction.set(0,0,-1).transformDirection(e.matrixWorld),this.camera=e;else Ve("Raycaster: Unsupported camera type: "+e.type)}setFromXRController(t){return Ih.identity().extractRotation(t.matrixWorld),this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Ih),this}intersectObject(t,e=!0,n=[]){return Lo(t,this,n,e),n.sort(Ph),n}intersectObjects(t,e=!0,n=[]){for(let s=0,r=t.length;s<r;s++)Lo(t[s],this,n,e);return n.sort(Ph),n}}function Ph(t,e){return t.distance-e.distance}function Lo(t,e,n,s){let r=!0;if(t.layers.test(e.layers)){if(t.raycast(e,n)===!1)r=!1}if(r===!0&&s===!0){let o=t.children;for(let c=0,d=o.length;c<d;c++)Lo(o[c],e,n,!0)}}class pr{constructor(t=1,e=0,n=0){this.radius=t,this.phi=e,this.theta=n}set(t,e,n){return this.radius=t,this.phi=e,this.theta=n,this}copy(t){return this.radius=t.radius,this.phi=t.phi,this.theta=t.theta,this}makeSafe(){return this.phi=Xe(this.phi,1e-6,Math.PI-1e-6),this}setFromVector3(t){return this.setFromCartesianCoords(t.x,t.y,t.z)}setFromCartesianCoords(t,e,n){if(this.radius=Math.sqrt(t*t+e*e+n*n),this.radius===0)this.theta=0,this.phi=0;else this.theta=Math.atan2(t,n),this.phi=Math.acos(Xe(e/this.radius,-1,1));return this}clone(){return new this.constructor().copy(this)}}class Bu{static{this.prototype.isMatrix2=!0}constructor(t,e,n,s){if(this.elements=[1,0,0,1],t!==void 0)this.set(t,e,n,s)}identity(){return this.set(1,0,0,1),this}fromArray(t,e=0){for(let n=0;n<4;n++)this.elements[n]=t[n+e];return this}set(t,e,n,s){let r=this.elements;return r[0]=t,r[2]=e,r[1]=n,r[3]=s,this}}var Lh=new a;class fc{constructor(t=new a(1/0,1/0),e=new a(-1/0,-1/0)){this.isBox2=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromPoints(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let n=Lh.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(n),this.max.copy(t).add(n),this}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=1/0,this.max.x=this.max.y=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y}getCenter(t){return this.isEmpty()?t.set(0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}containsPoint(t){return t.x>=this.min.x&&t.x<=this.max.x&&t.y>=this.min.y&&t.y<=this.max.y}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y))}intersectsBox(t){return t.max.x>=this.min.x&&t.min.x<=this.max.x&&t.max.y>=this.min.y&&t.min.y<=this.max.y}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,Lh).distanceTo(t)}intersect(t){if(this.min.max(t.min),this.max.min(t.max),this.isEmpty())this.makeEmpty();return this}union(t){return this.min.min(t.min),this.max.max(t.max),this}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}}var Nh=new i,ca=new i,Ts=new i,Es=new i,wo=new i,up=new i,dp=new i;class Fe{constructor(t=new i,e=new i){this.start=t,this.end=e}set(t,e){return this.start.copy(t),this.end.copy(e),this}copy(t){return this.start.copy(t.start),this.end.copy(t.end),this}getCenter(t){return t.addVectors(this.start,this.end).multiplyScalar(.5)}delta(t){return t.subVectors(this.end,this.start)}distanceSq(){return this.start.distanceToSquared(this.end)}distance(){return this.start.distanceTo(this.end)}at(t,e){return this.delta(e).multiplyScalar(t).add(this.start)}closestPointToPointParameter(t,e){Nh.subVectors(t,this.start),ca.subVectors(this.end,this.start);let n=ca.dot(ca);if(n===0)return 0;let r=ca.dot(Nh)/n;if(e)r=Xe(r,0,1);return r}closestPointToPoint(t,e,n){let s=this.closestPointToPointParameter(t,e);return this.delta(n).multiplyScalar(s).add(this.start)}distanceSqToLine3(t,e=up,n=dp){let r,o,c=this.start,d=t.start,p=this.end,g=t.end;Ts.subVectors(p,c),Es.subVectors(g,d),wo.subVectors(c,d);let x=Ts.dot(Ts),y=Es.dot(Es),v=Es.dot(wo);if(x<=10000000000000001e-32&&y<=10000000000000001e-32)return e.copy(c),n.copy(d),e.distanceToSquared(n);if(x<=10000000000000001e-32)r=0,o=v/y,o=Xe(o,0,1);else{let S=Ts.dot(wo);if(y<=10000000000000001e-32)o=0,r=Xe(-S/x,0,1);else{let A=Ts.dot(Es),L=x*y-A*A;if(L!==0)r=Xe((A*v-S*y)/L,0,1);else r=0;if(o=(A*r+v)/y,o<0)o=0,r=Xe(-S/x,0,1);else if(o>1)o=1,r=Xe((A-S)/x,0,1)}}return e.copy(c).addScaledVector(Ts,r),n.copy(d).addScaledVector(Es,o),e.distanceToSquared(n)}applyMatrix4(t){return this.start.applyMatrix4(t),this.end.applyMatrix4(t),this}equals(t){return t.start.equals(this.start)&&t.end.equals(this.end)}clone(){return new this.constructor().copy(this)}}class hc extends Ne{constructor(t=10,e=10,n=4473924,s=8947848){n=new f(n),s=new f(s);let r=e/2,o=t/e,c=t/2,d=[],p=[];for(let y=0,v=0,S=-c;y<=e;y++,S+=o){d.push(-c,0,S,c,0,S),d.push(S,0,-c,S,0,c);let A=y===r?n:s;A.toArray(p,v),v+=3,A.toArray(p,v),v+=3,A.toArray(p,v),v+=3,A.toArray(p,v),v+=3}let g=new h;g.setAttribute("position",new U(d,3)),g.setAttribute("color",new U(p,3));let x=new Ae({vertexColors:!0,toneMapped:!1});super(g,x),this.type="GridHelper"}dispose(){super.dispose(),this.geometry.dispose(),this.material.dispose()}}class mc extends hi{constructor(t,e=null){super(),this.object=t,this.domElement=e,this.enabled=!0,this.state=-1,this.keys={},this.mouseButtons={LEFT:null,MIDDLE:null,RIGHT:null},this.touches={ONE:null,TWO:null}}connect(t){if(this.domElement!==null)this.disconnect();this.domElement=t}disconnect(){}dispose(){}update(){}}function Sc(t,e,n,s){let r=fp(s);switch(n){case 1021:return t*e;case 1028:return t*e/r.components*r.byteLength;case 1029:return t*e/r.components*r.byteLength;case 1030:return t*e*2/r.components*r.byteLength;case 1031:return t*e*2/r.components*r.byteLength;case 1022:return t*e*3/r.components*r.byteLength;case 1023:return t*e*4/r.components*r.byteLength;case 1033:return t*e*4/r.components*r.byteLength;case 33776:case 33777:return Math.floor((t+3)/4)*Math.floor((e+3)/4)*8;case 33778:case 33779:return Math.floor((t+3)/4)*Math.floor((e+3)/4)*16;case 35841:case 35843:return Math.max(t,16)*Math.max(e,8)/4;case 35840:case 35842:return Math.max(t,8)*Math.max(e,8)/2;case 36196:case 37492:case 37488:case 37489:return Math.floor((t+3)/4)*Math.floor((e+3)/4)*8;case 37496:case 37490:case 37491:return Math.floor((t+3)/4)*Math.floor((e+3)/4)*16;case 37808:return Math.floor((t+3)/4)*Math.floor((e+3)/4)*16;case 37809:return Math.floor((t+4)/5)*Math.floor((e+3)/4)*16;case 37810:return Math.floor((t+4)/5)*Math.floor((e+4)/5)*16;case 37811:return Math.floor((t+5)/6)*Math.floor((e+4)/5)*16;case 37812:return Math.floor((t+5)/6)*Math.floor((e+5)/6)*16;case 37813:return Math.floor((t+7)/8)*Math.floor((e+4)/5)*16;case 37814:return Math.floor((t+7)/8)*Math.floor((e+5)/6)*16;case 37815:return Math.floor((t+7)/8)*Math.floor((e+7)/8)*16;case 37816:return Math.floor((t+9)/10)*Math.floor((e+4)/5)*16;case 37817:return Math.floor((t+9)/10)*Math.floor((e+5)/6)*16;case 37818:return Math.floor((t+9)/10)*Math.floor((e+7)/8)*16;case 37819:return Math.floor((t+9)/10)*Math.floor((e+9)/10)*16;case 37820:return Math.floor((t+11)/12)*Math.floor((e+9)/10)*16;case 37821:return Math.floor((t+11)/12)*Math.floor((e+11)/12)*16;case 36492:case 36494:case 36495:return Math.ceil(t/4)*Math.ceil(e/4)*16;case 36283:case 36284:return Math.ceil(t/4)*Math.ceil(e/4)*8;case 36285:case 36286:return Math.ceil(t/4)*Math.ceil(e/4)*16}throw Error(`Unable to determine texture byte length for ${n} format.`)}function fp(t){switch(t){case 1009:case 1010:return{byteLength:1,components:1};case 1012:case 1011:case 1016:return{byteLength:2,components:1};case 1017:case 1018:return{byteLength:2,components:4};case 1014:case 1013:case 1015:return{byteLength:4,components:1};case 35902:case 35899:return{byteLength:4,components:3}}throw Error(`THREE.TextureUtils: Unknown texture type ${t}.`)}if(typeof __THREE_DEVTOOLS__<"u")__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));if(typeof window<"u")if(window.__THREE__)Ce("WARNING: Multiple instances of Three.js being imported.");else window.__THREE__="187";function od(){let t=null,e=!1,n=null,s=null;function r(o,c){s=t.requestAnimationFrame(r),n(o,c)}return{start:function(){if(e===!0)return;if(n===null)return;if(t===null)return;s=t.requestAnimationFrame(r),e=!0},stop:function(){if(t!==null)t.cancelAnimationFrame(s);e=!1},setAnimationLoop:function(o){n=o},setContext:function(o){t=o}}}function pp(t){let e=new WeakMap;function n(d,p){let{array:g,usage:x}=d,y=g.byteLength,v=t.createBuffer();t.bindBuffer(p,v),t.bufferData(p,g,x),d.onUploadCallback();let S;if(g instanceof Float32Array)S=t.FLOAT;else if(typeof Float16Array<"u"&&g instanceof Float16Array)S=t.HALF_FLOAT;else if(g instanceof Uint16Array)if(d.isFloat16BufferAttribute)S=t.HALF_FLOAT;else S=t.UNSIGNED_SHORT;else if(g instanceof Int16Array)S=t.SHORT;else if(g instanceof Uint32Array)S=t.UNSIGNED_INT;else if(g instanceof Int32Array)S=t.INT;else if(g instanceof Int8Array)S=t.BYTE;else if(g instanceof Uint8Array)S=t.UNSIGNED_BYTE;else if(g instanceof Uint8ClampedArray)S=t.UNSIGNED_BYTE;else throw Error("THREE.WebGLAttributes: Unsupported buffer data format: "+g);return{buffer:v,type:S,bytesPerElement:g.BYTES_PER_ELEMENT,version:d.version,size:y}}function s(d,p,g){let{array:x,updateRanges:y}=p;if(t.bindBuffer(g,d),y.length===0)t.bufferSubData(g,0,x);else{y.sort((S,A)=>S.start-A.start);let v=0;for(let S=1;S<y.length;S++){let A=y[v],L=y[S];if(L.start<=A.start+A.count+1)A.count=Math.max(A.count,L.start+L.count-A.start);else++v,y[v]=L}y.length=v+1;for(let S=0,A=y.length;S<A;S++){let L=y[S];t.bufferSubData(g,L.start*x.BYTES_PER_ELEMENT,x,L.start,L.count)}p.clearUpdateRanges()}p.onUploadCallback()}function r(d){if(d.isInterleavedBufferAttribute)d=d.data;return e.get(d)}function o(d){if(d.isInterleavedBufferAttribute)d=d.data;let p=e.get(d);if(p)t.deleteBuffer(p.buffer),e.delete(d)}function c(d,p){if(d.isInterleavedBufferAttribute)d=d.data;if(d.isGLBufferAttribute){let x=e.get(d);if(!x||x.version<d.version)e.set(d,{buffer:d.buffer,type:d.type,bytesPerElement:d.elementSize,version:d.version});return}let g=e.get(d);if(g===void 0)e.set(d,n(d,p));else if(g.version<d.version){if(g.size!==d.array.byteLength)throw Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");s(g.buffer,d,p),g.version=d.version}}return{get:r,remove:o,update:c}}var mp=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,gp=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,_p=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,xp=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,vp=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,yp=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,Sp=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,Mp=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,bp=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,Tp=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,Ep=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Ap=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,wp=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,Rp=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,Cp=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,Ip=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,Pp=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Lp=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,Np=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Dp=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,Up=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,Fp=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,Op=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,Bp=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,zp=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,Gp=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,kp=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,Hp=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Wp=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Vp="gl_FragColor = linearToOutputTexel( gl_FragColor );",Xp=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,qp=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,Yp=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,Zp=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Jp=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,$p=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Kp=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Qp=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,jp=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,tm=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,em=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,nm=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,im=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,sm=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,rm=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,am=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,om=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,lm=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,cm=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,hm=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,um=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,dm=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,fm=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,pm=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,mm=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,gm=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,_m=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,xm=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,vm=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,ym=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Sm=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Mm=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,bm=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,Tm=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Em=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Am=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,wm=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Rm=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Cm=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Im=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,Pm=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,Lm=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,Nm=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,Dm=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Um=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,Fm=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,Om=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,Bm=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,zm=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,Gm=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,km=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,Hm=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,Wm=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,Vm=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,Xm=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,qm=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,Ym=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,Zm=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,Jm=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,$m=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,Km=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,Qm=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,jm=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,tg=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,eg=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,ng=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,ig=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,sg=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,rg=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,ag=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,og=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,lg=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,cg=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,hg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,ug=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,dg=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`;var fg=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,pg=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,mg=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,gg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,_g=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,xg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,vg=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,yg=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Sg=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Mg=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,bg=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,Tg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Eg=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Ag=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,wg=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Rg=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,Cg=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Ig=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Pg=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Lg=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,Ng=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Dg=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,Ug=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,Fg=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Og=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Bg=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,zg=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Gg=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,kg=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Hg=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Wg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Vg=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Xg=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,qg=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Yg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,X={alphahash_fragment:mp,alphahash_pars_fragment:gp,alphamap_fragment:_p,alphamap_pars_fragment:xp,alphatest_fragment:vp,alphatest_pars_fragment:yp,aomap_fragment:Sp,aomap_pars_fragment:Mp,batching_pars_vertex:bp,batching_vertex:Tp,begin_vertex:Ep,beginnormal_vertex:Ap,bsdfs:wp,iridescence_fragment:Rp,bumpmap_pars_fragment:Cp,clipping_planes_fragment:Ip,clipping_planes_pars_fragment:Pp,clipping_planes_pars_vertex:Lp,clipping_planes_vertex:Np,color_fragment:Dp,color_pars_fragment:Up,color_pars_vertex:Fp,color_vertex:Op,common:Bp,defaultnormal_vertex:zp,displacementmap_pars_vertex:Gp,displacementmap_vertex:kp,emissivemap_fragment:Hp,emissivemap_pars_fragment:Wp,colorspace_fragment:Vp,colorspace_pars_fragment:Xp,envmap_fragment:qp,envmap_common_pars_fragment:Yp,envmap_pars_fragment:Zp,envmap_pars_vertex:Jp,envmap_physical_pars_fragment:am,envmap_vertex:$p,fog_vertex:Kp,fog_pars_vertex:Qp,fog_fragment:jp,fog_pars_fragment:tm,gradientmap_pars_fragment:em,lightmap_pars_fragment:nm,lights_lambert_fragment:im,lights_lambert_pars_fragment:sm,lights_pars_begin:rm,lights_toon_fragment:om,lights_toon_pars_fragment:lm,lights_phong_fragment:cm,lights_phong_pars_fragment:hm,lights_physical_fragment:um,lights_physical_pars_fragment:dm,lights_fragment_begin:fm,lights_fragment_maps:pm,lights_fragment_end:mm,lightprobes_pars_fragment:gm,logdepthbuf_fragment:_m,logdepthbuf_pars_fragment:xm,logdepthbuf_pars_vertex:vm,logdepthbuf_vertex:ym,map_fragment:Sm,map_pars_fragment:Mm,map_particle_fragment:bm,map_particle_pars_fragment:Tm,metalnessmap_fragment:Em,metalnessmap_pars_fragment:Am,morphinstance_vertex:wm,morphcolor_vertex:Rm,morphnormal_vertex:Cm,morphtarget_pars_vertex:Im,morphtarget_vertex:Pm,normal_fragment_begin:Lm,normal_fragment_maps:Nm,normal_pars_fragment:Dm,normal_pars_vertex:Um,normal_vertex:Fm,normalmap_pars_fragment:Om,clearcoat_normal_fragment_begin:Bm,clearcoat_normal_fragment_maps:zm,clearcoat_pars_fragment:Gm,iridescence_pars_fragment:km,opaque_fragment:Hm,packing:Wm,premultiplied_alpha_fragment:Vm,project_vertex:Xm,dithering_fragment:qm,dithering_pars_fragment:Ym,roughnessmap_fragment:Zm,roughnessmap_pars_fragment:Jm,shadowmap_pars_fragment:$m,shadowmap_pars_vertex:Km,shadowmap_vertex:Qm,shadowmask_pars_fragment:jm,skinbase_vertex:tg,skinning_pars_vertex:eg,skinning_vertex:ng,skinnormal_vertex:ig,specularmap_fragment:sg,specularmap_pars_fragment:rg,tonemapping_fragment:ag,tonemapping_pars_fragment:og,transmission_fragment:lg,transmission_pars_fragment:cg,uv_pars_fragment:hg,uv_pars_vertex:ug,uv_vertex:dg,worldpos_vertex:fg,background_vert:pg,background_frag:mg,backgroundCube_vert:gg,backgroundCube_frag:_g,cube_vert:xg,cube_frag:vg,depth_vert:yg,depth_frag:Sg,distance_vert:Mg,distance_frag:bg,equirect_vert:Tg,equirect_frag:Eg,linedashed_vert:Ag,linedashed_frag:wg,meshbasic_vert:Rg,meshbasic_frag:Cg,meshlambert_vert:Ig,meshlambert_frag:Pg,meshmatcap_vert:Lg,meshmatcap_frag:Ng,meshnormal_vert:Dg,meshnormal_frag:Ug,meshphong_vert:Fg,meshphong_frag:Og,meshphysical_vert:Bg,meshphysical_frag:zg,meshtoon_vert:Gg,meshtoon_frag:kg,points_vert:Hg,points_frag:Wg,shadow_vert:Vg,shadow_frag:Xg,sprite_vert:qg,sprite_frag:Yg},_={common:{diffuse:{value:new f(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new F},alphaMap:{value:null},alphaMapTransform:{value:new F},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new F}},envmap:{envMap:{value:null},envMapRotation:{value:new F},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new F}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new F}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new F},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new F},normalScale:{value:new a(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new F},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new F}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new F}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new F}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new f(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new f(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new F},alphaTest:{value:0},uvTransform:{value:new F}},sprite:{diffuse:{value:new f(16777215)},opacity:{value:1},center:{value:new a(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new F},alphaMap:{value:null},alphaMapTransform:{value:new F},alphaTest:{value:0}}},Ht={basic:{uniforms:Hn([_.common,_.specularmap,_.envmap,_.aomap,_.lightmap,_.fog]),vertexShader:X.meshbasic_vert,fragmentShader:X.meshbasic_frag},lambert:{uniforms:Hn([_.common,_.specularmap,_.envmap,_.aomap,_.lightmap,_.emissivemap,_.bumpmap,_.normalmap,_.displacementmap,_.fog,_.lights,{emissive:{value:new f(0)},envMapIntensity:{value:1}}]),vertexShader:X.meshlambert_vert,fragmentShader:X.meshlambert_frag},phong:{uniforms:Hn([_.common,_.specularmap,_.envmap,_.aomap,_.lightmap,_.emissivemap,_.bumpmap,_.normalmap,_.displacementmap,_.fog,_.lights,{emissive:{value:new f(0)},specular:{value:new f(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:X.meshphong_vert,fragmentShader:X.meshphong_frag},standard:{uniforms:Hn([_.common,_.envmap,_.aomap,_.lightmap,_.emissivemap,_.bumpmap,_.normalmap,_.displacementmap,_.roughnessmap,_.metalnessmap,_.fog,_.lights,{emissive:{value:new f(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:X.meshphysical_vert,fragmentShader:X.meshphysical_frag},toon:{uniforms:Hn([_.common,_.aomap,_.lightmap,_.emissivemap,_.bumpmap,_.normalmap,_.displacementmap,_.gradientmap,_.fog,_.lights,{emissive:{value:new f(0)}}]),vertexShader:X.meshtoon_vert,fragmentShader:X.meshtoon_frag},matcap:{uniforms:Hn([_.common,_.bumpmap,_.normalmap,_.displacementmap,_.fog,{matcap:{value:null}}]),vertexShader:X.meshmatcap_vert,fragmentShader:X.meshmatcap_frag},points:{uniforms:Hn([_.points,_.fog]),vertexShader:X.points_vert,fragmentShader:X.points_frag},dashed:{uniforms:Hn([_.common,_.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:X.linedashed_vert,fragmentShader:X.linedashed_frag},depth:{uniforms:Hn([_.common,_.displacementmap]),vertexShader:X.depth_vert,fragmentShader:X.depth_frag},normal:{uniforms:Hn([_.common,_.bumpmap,_.normalmap,_.displacementmap,{opacity:{value:1}}]),vertexShader:X.meshnormal_vert,fragmentShader:X.meshnormal_frag},sprite:{uniforms:Hn([_.sprite,_.fog]),vertexShader:X.sprite_vert,fragmentShader:X.sprite_frag},background:{uniforms:{uvTransform:{value:new F},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:X.background_vert,fragmentShader:X.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new F}},vertexShader:X.backgroundCube_vert,fragmentShader:X.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:X.cube_vert,fragmentShader:X.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:X.equirect_vert,fragmentShader:X.equirect_frag},distance:{uniforms:Hn([_.common,_.displacementmap,{referencePosition:{value:new i},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:X.distance_vert,fragmentShader:X.distance_frag},shadow:{uniforms:Hn([_.lights,_.fog,{color:{value:new f(0)},opacity:{value:1}}]),vertexShader:X.shadow_vert,fragmentShader:X.shadow_frag}};Ht.physical={uniforms:Hn([Ht.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new F},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new F},clearcoatNormalScale:{value:new a(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new F},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new F},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new F},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new F},sheen:{value:0},sheenColor:{value:new f(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new F},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new F},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new F},transmissionSamplerSize:{value:new a},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new F},attenuationDistance:{value:0},attenuationColor:{value:new f(0)},specularColor:{value:new f(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new F},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new F},anisotropyVector:{value:new a},anisotropyMap:{value:null},anisotropyMapTransform:{value:new F}}]),vertexShader:X.meshphysical_vert,fragmentShader:X.meshphysical_frag};var Ha={r:0,b:0,g:0},Zg=new u,ld=new F;ld.set(-1,0,0,0,1,0,0,0,1);function Jg(t,e,n,s,r,o){let c=new f(0),d=r===!0?0:1,p,g,x=null,y=0,v=null;function S(O){let D=O.isScene===!0?O.background:null;if(D&&D.isTexture){let I=O.backgroundBlurriness>0;D=e.get(D,I)}return D}function A(O){let D=!1,I=S(O);if(I===null)b(c,d);else if(I&&I.isColor)b(I,1),D=!0;let k=t.xr.getEnvironmentBlendMode();if(k==="additive")n.buffers.color.setClear(0,0,0,1,o);else if(k==="alpha-blend")n.buffers.color.setClear(0,0,0,0,o);if(t.autoClear||D)n.buffers.depth.setTest(!0),n.buffers.depth.setMask(!0),n.buffers.color.setMask(!0),t.clear(t.autoClearColor,t.autoClearDepth,t.autoClearStencil)}function L(O,D){let I=S(D);if(I&&I.isCubeTexture){if(g===void 0)g=new l(new Lt(1,1,1),new me({name:"BackgroundCubeMaterial",uniforms:cs(Ht.backgroundCube.uniforms),vertexShader:Ht.backgroundCube.vertexShader,fragmentShader:Ht.backgroundCube.fragmentShader,side:Ze,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),g.geometry.deleteAttribute("normal"),g.geometry.deleteAttribute("uv"),g.onBeforeRender=function(k,W,E){this.matrixWorld.copyPosition(E.matrixWorld)},Object.defineProperty(g.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),s.update(g);if(g.material.uniforms.envMap.value=I,g.material.uniforms.backgroundBlurriness.value=D.backgroundBlurriness,g.material.uniforms.backgroundIntensity.value=D.backgroundIntensity,g.material.uniforms.backgroundRotation.value.setFromMatrix4(Zg.makeRotationFromEuler(D.backgroundRotation)).transpose(),I.isRenderTargetTexture===!1)g.material.uniforms.backgroundRotation.value.premultiply(ld);if(g.material.toneMapped=ne.getTransfer(I.colorSpace)!==_n,x!==I||y!==I.version||v!==t.toneMapping)g.material.needsUpdate=!0,x=I,y=I.version,v=t.toneMapping;g.layers.enableAll(),O.unshift(g,g.geometry,g.material,0,0,null)}else if(I&&I.isTexture){if(p===void 0)p=new l(new Vt(2,2),new me({name:"BackgroundMaterial",uniforms:cs(Ht.background.uniforms),vertexShader:Ht.background.vertexShader,fragmentShader:Ht.background.fragmentShader,side:hn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),p.geometry.deleteAttribute("normal"),Object.defineProperty(p.material,"map",{get:function(){return this.uniforms.t2D.value}}),s.update(p);if(p.material.uniforms.t2D.value=I,p.material.uniforms.backgroundIntensity.value=D.backgroundIntensity,p.material.toneMapped=ne.getTransfer(I.colorSpace)!==_n,I.matrixAutoUpdate===!0)I.updateMatrix();if(p.material.uniforms.uvTransform.value.copy(I.matrix),x!==I||y!==I.version||v!==t.toneMapping)p.material.needsUpdate=!0,x=I,y=I.version,v=t.toneMapping;p.layers.enableAll(),O.unshift(p,p.geometry,p.material,0,0,null)}}function b(O,D){O.getRGB(Ha,kl(t)),n.buffers.color.setClear(Ha.r,Ha.g,Ha.b,D,o)}function T(){if(g!==void 0)g.geometry.dispose(),g.material.dispose(),g=void 0;if(p!==void 0)p.geometry.dispose(),p.material.dispose(),p=void 0}return{getClearColor:function(){return c},setClearColor:function(O,D=1){c.set(O),d=D,b(c,d)},getClearAlpha:function(){return d},setClearAlpha:function(O){d=O,b(c,d)},render:A,addToRenderList:L,dispose:T}}function $g(t,e){let n=t.getParameter(t.MAX_VERTEX_ATTRIBS),s={},r=v(null),o=r,c=!1;function d(Q,gt,Nt,q,Mt){let Et=!1,pt=y(Q,q,Nt,gt);if(o!==pt)o=pt,g(o.object);if(Et=S(Q,q,Nt,Mt),Et)A(Q,q,Nt,Mt);if(Mt!==null)e.update(Mt,t.ELEMENT_ARRAY_BUFFER);if(Et||c){if(c=!1,I(Q,gt,Nt,q),Mt!==null)t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,e.get(Mt).buffer)}}function p(){return t.createVertexArray()}function g(Q){return t.bindVertexArray(Q)}function x(Q){return t.deleteVertexArray(Q)}function y(Q,gt,Nt,q){let Mt=q.wireframe===!0,Et=s[gt.id];if(Et===void 0)Et={},s[gt.id]=Et;let pt=Q.isInstancedMesh===!0?Q.id:0,kt=Et[pt];if(kt===void 0)kt={},Et[pt]=kt;let vt=kt[Nt.id];if(vt===void 0)vt={},kt[Nt.id]=vt;let It=vt[Mt];if(It===void 0)It=v(p()),vt[Mt]=It;return It}function v(Q){let gt=[],Nt=[],q=[];for(let Mt=0;Mt<n;Mt++)gt[Mt]=0,Nt[Mt]=0,q[Mt]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:gt,enabledAttributes:Nt,attributeDivisors:q,object:Q,attributes:{},index:null}}function S(Q,gt,Nt,q){let Mt=o.attributes,Et=gt.attributes,pt=0,kt=Nt.getAttributes();for(let vt in kt)if(kt[vt].location>=0){let Ot=Mt[vt],de=Et[vt];if(de===void 0){if(vt==="instanceMatrix"&&Q.instanceMatrix)de=Q.instanceMatrix;if(vt==="instanceColor"&&Q.instanceColor)de=Q.instanceColor}if(Ot===void 0)return!0;if(Ot.attribute!==de)return!0;if(de&&Ot.data!==de.data)return!0;pt++}if(o.attributesNum!==pt)return!0;if(o.index!==q)return!0;return!1}function A(Q,gt,Nt,q){let Mt={},Et=gt.attributes,pt=0,kt=Nt.getAttributes();for(let vt in kt)if(kt[vt].location>=0){let Ot=Et[vt];if(Ot===void 0){if(vt==="instanceMatrix"&&Q.instanceMatrix)Ot=Q.instanceMatrix;if(vt==="instanceColor"&&Q.instanceColor)Ot=Q.instanceColor}let de={};if(de.attribute=Ot,Ot&&Ot.data)de.data=Ot.data;Mt[vt]=de,pt++}o.attributes=Mt,o.attributesNum=pt,o.index=q}function L(){let Q=o.newAttributes;for(let gt=0,Nt=Q.length;gt<Nt;gt++)Q[gt]=0}function b(Q){T(Q,0)}function T(Q,gt){let Nt=o.newAttributes,q=o.enabledAttributes,Mt=o.attributeDivisors;if(Nt[Q]=1,q[Q]===0)t.enableVertexAttribArray(Q),q[Q]=1;if(Mt[Q]!==gt)t.vertexAttribDivisor(Q,gt),Mt[Q]=gt}function O(){let Q=o.newAttributes,gt=o.enabledAttributes;for(let Nt=0,q=gt.length;Nt<q;Nt++)if(gt[Nt]!==Q[Nt])t.disableVertexAttribArray(Nt),gt[Nt]=0}function D(Q,gt,Nt,q,Mt,Et,pt){if(pt===!0)t.vertexAttribIPointer(Q,gt,Nt,Mt,Et);else t.vertexAttribPointer(Q,gt,Nt,q,Mt,Et)}function I(Q,gt,Nt,q){L();let Mt=q.attributes,Et=Nt.getAttributes(),pt=gt.defaultAttributeValues;for(let kt in Et){let vt=Et[kt];if(vt.location>=0){let It=Mt[kt];if(It===void 0){if(kt==="instanceMatrix"&&Q.instanceMatrix)It=Q.instanceMatrix;if(kt==="instanceColor"&&Q.instanceColor)It=Q.instanceColor}if(It!==void 0){let Ot=It.normalized,de=It.itemSize,wt=e.get(It);if(wt===void 0)continue;let{buffer:zt,type:ge,bytesPerElement:De}=wt,Ue=ge===t.INT||ge===t.UNSIGNED_INT||It.gpuType===Ho;if(It.isInterleavedBufferAttribute){let le=It.data,an=le.isInterleavedBuffer===!0?le.stride:le.itemSize,Qe=It.offset;if(le.isInstancedInterleavedBuffer||le.isInstancedBufferAttribute){for(let We=0;We<vt.locationSize;We++)T(vt.location+We,le.meshPerAttribute);if(Q.isInstancedMesh!==!0&&q._maxInstanceCount===void 0)q._maxInstanceCount=le.meshPerAttribute*le.count}else for(let We=0;We<vt.locationSize;We++)b(vt.location+We);t.bindBuffer(t.ARRAY_BUFFER,zt);for(let We=0;We<vt.locationSize;We++)D(vt.location+We,de/vt.locationSize,ge,Ot,an*De,(Qe+de/vt.locationSize*We)*De,Ue)}else{if(It.isInstancedBufferAttribute){for(let le=0;le<vt.locationSize;le++)T(vt.location+le,It.meshPerAttribute);if(Q.isInstancedMesh!==!0&&q._maxInstanceCount===void 0)q._maxInstanceCount=It.meshPerAttribute*It.count}else for(let le=0;le<vt.locationSize;le++)b(vt.location+le);t.bindBuffer(t.ARRAY_BUFFER,zt);for(let le=0;le<vt.locationSize;le++)D(vt.location+le,de/vt.locationSize,ge,Ot,de*De,de/vt.locationSize*le*De,Ue)}}else if(pt!==void 0){let Ot=pt[kt];if(Ot!==void 0)switch(Ot.length){case 2:t.vertexAttrib2fv(vt.location,Ot);break;case 3:t.vertexAttrib3fv(vt.location,Ot);break;case 4:t.vertexAttrib4fv(vt.location,Ot);break;default:t.vertexAttrib1fv(vt.location,Ot)}}}}O()}function k(){Y();for(let Q in s){let gt=s[Q];for(let Nt in gt){let q=gt[Nt];for(let Mt in q){let Et=q[Mt];for(let pt in Et)x(Et[pt].object),delete Et[pt];delete q[Mt]}}delete s[Q]}}function W(Q){if(s[Q.id]===void 0)return;let gt=s[Q.id];for(let Nt in gt){let q=gt[Nt];for(let Mt in q){let Et=q[Mt];for(let pt in Et)x(Et[pt].object),delete Et[pt];delete q[Mt]}}delete s[Q.id]}function E(Q){for(let gt in s){let Nt=s[gt];for(let q in Nt){let Mt=Nt[q];if(Mt[Q.id]===void 0)continue;let Et=Mt[Q.id];for(let pt in Et)x(Et[pt].object),delete Et[pt];delete Mt[Q.id]}}}function N(Q){for(let gt in s){let Nt=s[gt],q=Q.isInstancedMesh===!0?Q.id:0,Mt=Nt[q];if(Mt===void 0)continue;for(let Et in Mt){let pt=Mt[Et];for(let kt in pt)x(pt[kt].object),delete pt[kt];delete Mt[Et]}if(delete Nt[q],Object.keys(Nt).length===0)delete s[gt]}}function Y(){if(at(),c=!0,o===r)return;o=r,g(o.object)}function at(){r.geometry=null,r.program=null,r.wireframe=!1}return{setup:d,reset:Y,resetDefaultState:at,dispose:k,releaseStatesOfGeometry:W,releaseStatesOfObject:N,releaseStatesOfProgram:E,initAttributes:L,enableAttribute:b,disableUnusedAttributes:O}}function Kg(t,e,n){let s;function r(p){s=p}function o(p,g){t.drawArrays(s,p,g),n.update(g,s,1)}function c(p,g,x){if(x===0)return;t.drawArraysInstanced(s,p,g,x),n.update(g,s,x)}function d(p,g,x){if(x===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(s,p,0,g,0,x);let v=0;for(let S=0;S<x;S++)v+=g[S];n.update(v,s,1)}this.setMode=r,this.render=o,this.renderInstances=c,this.renderMultiDraw=d}function Qg(t,e,n,s){let r;function o(){if(r!==void 0)return r;if(e.has("EXT_texture_filter_anisotropic")===!0){let E=e.get("EXT_texture_filter_anisotropic");r=t.getParameter(E.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else r=0;return r}function c(E){if(E!==ct&&s.convert(E)!==t.getParameter(t.IMPLEMENTATION_COLOR_READ_FORMAT))return!1;return!0}function d(E){let N=E===Pt&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));if(E!==Ct&&E!==Si&&!N&&s.convert(E)!==t.getParameter(t.IMPLEMENTATION_COLOR_READ_TYPE))return!1;return!0}function p(E){if(E==="highp"){if(t.getShaderPrecisionFormat(t.VERTEX_SHADER,t.HIGH_FLOAT).precision>0&&t.getShaderPrecisionFormat(t.FRAGMENT_SHADER,t.HIGH_FLOAT).precision>0)return"highp";E="mediump"}if(E==="mediump"){if(t.getShaderPrecisionFormat(t.VERTEX_SHADER,t.MEDIUM_FLOAT).precision>0&&t.getShaderPrecisionFormat(t.FRAGMENT_SHADER,t.MEDIUM_FLOAT).precision>0)return"mediump"}return"lowp"}let g=n.precision!==void 0?n.precision:"highp",x=p(g);if(x!==g)Ce("WebGLRenderer:",g,"not supported, using",x,"instead."),g=x;let y=n.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),v=n.logarithmicDepthBuffer===!0&&y===!1;if(n.reversedDepthBuffer===!0&&y===!1)Ce("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");if(n.logarithmicDepthBuffer===!0&&y===!0)Ce("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let S=t.getParameter(t.MAX_TEXTURE_IMAGE_UNITS),A=t.getParameter(t.MAX_VERTEX_TEXTURE_IMAGE_UNITS),L=t.getParameter(t.MAX_TEXTURE_SIZE),b=t.getParameter(t.MAX_CUBE_MAP_TEXTURE_SIZE),T=t.getParameter(t.MAX_VERTEX_ATTRIBS),O=t.getParameter(t.MAX_VERTEX_UNIFORM_VECTORS),D=t.getParameter(t.MAX_VARYING_VECTORS),I=t.getParameter(t.MAX_FRAGMENT_UNIFORM_VECTORS),k=t.getParameter(t.MAX_SAMPLES),W=t.getParameter(t.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:o,getMaxPrecision:p,textureFormatReadable:c,textureTypeReadable:d,precision:g,logarithmicDepthBuffer:v,reversedDepthBuffer:y,maxTextures:S,maxVertexTextures:A,maxTextureSize:L,maxCubemapSize:b,maxAttributes:T,maxVertexUniforms:O,maxVaryings:D,maxFragmentUniforms:I,maxSamples:k,samples:W}}function jg(t){let e=this,n=null,s=0,r=!1,o=!1,c=new Se,d=new F,p={value:null,needsUpdate:!1};this.uniform=p,this.numPlanes=0,this.numIntersection=0,this.init=function(y,v){let S=y.length!==0||v||s!==0||r;return r=v,s=y.length,S},this.beginShadows=function(){o=!0,x(null)},this.endShadows=function(){o=!1},this.setGlobalState=function(y,v){n=x(y,v,0)},this.setState=function(y,v,S){let{clippingPlanes:A,clipIntersection:L,clipShadows:b}=y,T=t.get(y);if(!r||A===null||A.length===0||o&&!b)if(o)x(null);else g();else{let O=o?0:s,D=O*4,I=T.clippingState||null;p.value=I,I=x(A,v,D,S);for(let k=0;k!==D;++k)I[k]=n[k];T.clippingState=I,this.numIntersection=L?this.numPlanes:0,this.numPlanes+=O}};function g(){if(p.value!==n)p.value=n,p.needsUpdate=s>0;e.numPlanes=s,e.numIntersection=0}function x(y,v,S,A){let L=y!==null?y.length:0,b=null;if(L!==0){if(b=p.value,A!==!0||b===null){let T=S+L*4,O=v.matrixWorldInverse;if(d.getNormalMatrix(O),b===null||b.length<T)b=new Float32Array(T);for(let D=0,I=S;D!==L;++D,I+=4)c.copy(y[D]).applyMatrix4(O,d),c.normal.toArray(b,I),b[I+3]=c.constant}p.value=b,p.needsUpdate=!0}return e.numPlanes=L,e.numIntersection=0,b}}class Va extends et{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;let n={width:t,height:t,depth:1},s=[n,n,n,n,n,n];this.texture=new Na(s),this._setTextureOptions(e),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Lt(5,5,5),r=new me({name:"CubemapFromEquirect",uniforms:cs(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:Ze,blending:ts});r.uniforms.tEquirect.value=e;let o=new l(s,r),c=e.minFilter;if(e.minFilter===Te)e.minFilter=ie;return new vr(1,10,this).update(t,o),e.minFilter=c,o.geometry.dispose(),o.material.dispose(),this}clear(t,e=!0,n=!0,s=!0){let r=t.getRenderTarget();for(let o=0;o<6;o++)t.setRenderTarget(this,o),t.clear(e,n,s);t.setRenderTarget(r)}}var zu=256,t_=3,e_=20,cd=256,hd=16,n_=3,i_=new i,s_=new f;class Ni{constructor(t){this._renderer=t,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new vr(1,10,null),this._boxMesh=new l(new Lt(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(t,e=0,n=.1,s=100,r={}){let{size:o=256,position:c=i_}=r,d=this._renderer;this._setSize(o);let p=this._allocateTarget(),g=this._getSourceTarget(!0);if(e>0)g.texture.mipmapsAutoUpdate=!1;let{autoClear:x,autoClearColor:y,autoClearDepth:v,autoClearStencil:S}=d,A=t.background;if(d.autoClear=!0,d.autoClearColor=!0,d.autoClearDepth=!0,d.autoClearStencil=!0,A===null)t.background=d.getClearColor(s_);let L=new vr(n,s,g);if(L.position.copy(c),L.update(d,t),d.autoClear=x,d.autoClearColor=y,d.autoClearDepth=v,d.autoClearStencil=S,t.background=A,e>0)g.texture.mipmapsAutoUpdate=!0,this._blur(p,e);return this._applyPMREM(p),p}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){if(this._cubemapMaterial===null)this._cubemapMaterial=Hu(),this._compileMaterial(this._cubemapMaterial)}compileEquirectangularShader(){if(this._equirectMaterial===null)this._equirectMaterial=ku(),this._compileMaterial(this._equirectMaterial)}dispose(){if(this._sourceTarget!==null)this._sourceTarget.dispose();if(this._cubemapMaterial!==null)this._cubemapMaterial.dispose();if(this._equirectMaterial!==null)this._equirectMaterial.dispose();if(this._blurMaterial!==null)this._blurMaterial.dispose();if(this._ggxMaterial!==null)this._ggxMaterial.dispose();if(this._integrationMaterial!==null)this._integrationMaterial.dispose();this._boxMesh.geometry.dispose()}static lodToRoughness(t,e){return e>0?1-Math.sqrt(1-t/e):0}_setSize(t){this._cubeSize=Math.max(zu,Rl(t))}_fromTexture(t,e){if(t.mapping===tr||t.mapping===Ps)this._setSize(t.image.length===0?zu:t.image[0].width||t.image[0].image.width);else this._setSize(t.image.width/4);let n=e||this._allocateTarget();return this._textureToCubemap(t),this._applyPMREM(n),n}_allocateTarget(){let t=this._cubeSize,e=Gu(t,!1,!1),n=Math.log2(t)-t_;for(let s=0;s<=n;s++)e.texture.mipmaps.push({width:t>>s,height:t>>s});return e.texture.name="PMREM",e.texture.isPMREMTexture=!0,e}_getSourceTarget(t=!1){let e=this._cubeSize,n=this._sourceTarget;if(n===null||n.width!==e||t&&n.depthBuffer===!1){if(n!==null)n.dispose();this._sourceTarget=Gu(e,!0,t)}return this._sourceTarget}_compileMaterial(t){this._boxMesh.material=t,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(t,e,n){let s=this._boxMesh,r=this._cubeCamera;s.material=n,r.renderTarget=t,r.activeMipmapLevel=e;let o=t.width>>e;t.viewport.set(0,0,o,o),r.update(this._renderer,s),t.viewport.set(0,0,t.width,t.height)}_textureToCubemap(t){let e;if(t.mapping===tr||t.mapping===Ps){if(this._cubemapMaterial===null)this._cubemapMaterial=Hu();e=this._cubemapMaterial,e.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1}else{if(this._equirectMaterial===null)this._equirectMaterial=ku();e=this._equirectMaterial}e.uniforms.envMap.value=t,this._renderCube(this._getSourceTarget(),0,e)}_applyPMREM(t){if(this._ggxMaterial===null)this._ggxMaterial=r_(),this._integrationMaterial=a_();let e=this._cubeSize,n=t.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(e/hd);for(let o=0;o<=n;o++){let c=Ni.lodToRoughness(o,n);if(o>n-n_)r.roughness.value=c,this._renderCube(t,o,this._integrationMaterial);else{let d=c>0?Math.log2(e)+.5*Math.log2(6/(cd*Math.pow(c,4)))+.5:0;s.roughness.value=c,s.lodBias.value=d,this._renderCube(t,o,this._ggxMaterial)}}}_blur(t,e){if(this._blurMaterial===null)this._blurMaterial=o_();let n=this._blurMaterial,s=n.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(e,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._renderCube(t,0,n),s.envMap.value=t.texture,this._renderCube(r,0,n)}}function Gu(t,e,n){return new Va(t,{minFilter:Te,generateMipmaps:e,type:Pt,colorSpace:ut,depthBuffer:n})}function br(t,e,n){return new me({name:t,uniforms:e,vertexShader:X.cube_vert,fragmentShader:n,side:Ze,blending:ts,depthTest:!1,depthWrite:!1})}function r_(){return br("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${cd}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function a_(){return br("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:hd}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function o_(){return br("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${e_}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function ku(){return br("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function Hu(){return br("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function l_(t){let e=new WeakMap,n=new WeakMap,s=null;function r(v,S=!1){if(v===null||v===void 0)return null;if(S)return c(v);return o(v)}function o(v){if(v&&v.isTexture){let S=v.mapping;if(S===ns||S===Ta)if(e.has(v)){let A=e.get(v).texture;return d(A,v.mapping)}else{let A=v.image;if(A&&A.height>0){let L=new Va(A.height);return L.fromEquirectangularTexture(t,v),e.set(v,L),v.addEventListener("dispose",g),d(L.texture,v.mapping)}else return null}}return v}function c(v){if(v&&v.isTexture&&v.isPMREMTexture!==!0){let S=v.mapping,A=S===ns||S===Ta,L=S===tr||S===Ps;if(A||L){let b=n.get(v),T=b!==void 0?b.texture.pmremVersion:0;if(v.isRenderTargetTexture&&v.pmremVersion!==T){if(s===null)s=new Ni(t);return b=A?s.fromEquirectangular(v,b):s.fromCubemap(v,b),b.texture.pmremVersion=v.pmremVersion,n.set(v,b),b.texture}else if(b!==void 0)return b.texture;else{let O=v.image;if(A&&O&&O.height>0||L&&O&&p(O)){if(s===null)s=new Ni(t);return b=A?s.fromEquirectangular(v):s.fromCubemap(v),b.texture.pmremVersion=v.pmremVersion,n.set(v,b),v.addEventListener("dispose",x),b.texture}else return null}}}return v}function d(v,S){if(S===ns)v.mapping=tr;else if(S===Ta)v.mapping=Ps;return v}function p(v){let S=0,A=6;for(let L=0;L<A;L++)if(v[L]!==void 0)S++;return S===A}function g(v){let S=v.target;S.removeEventListener("dispose",g);let A=e.get(S);if(A!==void 0)e.delete(S),A.dispose()}function x(v){let S=v.target;S.removeEventListener("dispose",x);let A=n.get(S);if(A!==void 0)n.delete(S),A.dispose()}function y(){if(e=new WeakMap,n=new WeakMap,s!==null)s.dispose(),s=null}return{get:r,dispose:y}}function c_(t){let e={};function n(s){if(e[s]!==void 0)return e[s];let r=t.getExtension(s);return e[s]=r,r}return{has:function(s){return n(s)!==null},init:function(){n("EXT_color_buffer_float"),n("WEBGL_clip_cull_distance"),n("OES_texture_float_linear"),n("EXT_color_buffer_half_float"),n("WEBGL_multisampled_render_to_texture"),n("WEBGL_render_shared_exponent")},get:function(s){let r=n(s);if(r===null)Ki("WebGLRenderer: "+s+" extension not supported.");return r}}}function h_(t,e,n,s){let r={},o=new WeakMap,c=new FinalizationRegistry((A)=>delete r[A]);function d(A){p(A.target)}function p(A){if(A.index!==null)e.remove(A.index);for(let b in A.attributes)e.remove(A.attributes[b]);A.removeEventListener("dispose",d),delete r[A.id],c.unregister(A);let L=o.get(A);if(L)e.remove(L),o.delete(A);if(s.releaseStatesOfGeometry(A),A.isInstancedBufferGeometry===!0)delete A._maxInstanceCount;n.memory.geometries--}function g(A,L){if(r[L.id]!==void 0)return L;return L.addEventListener("dispose",d),r[L.id]=new WeakRef(L),c.register(L,L.id,L),n.memory.geometries++,L}function x(A){let L=A.attributes;for(let b in L)e.update(L[b],t.ARRAY_BUFFER)}function y(A){let L=A.index,b=A.attributes.position,T=0;if(b===void 0)return;let O=L!==null?L.array.length:b.array.length/3-1,I=new(b.count>=65535?La:Pa)(Math.ceil(O/3)*6,1),k=I.array;if(L!==null){let E=L.array;T=L.version;for(let N=0,Y=0;N<O;N+=3){let at=E[N+0],Q=E[N+1],gt=E[N+2];k[Y++]=at,k[Y++]=Q,k[Y++]=Q,k[Y++]=gt,k[Y++]=gt,k[Y++]=at}}else{T=b.version;for(let E=0,N=0;E<O;E+=3){let Y=E+0,at=E+1,Q=E+2;k[N++]=Y,k[N++]=at,k[N++]=at,k[N++]=Q,k[N++]=Q,k[N++]=Y}}I.version=T;let W=o.get(A);if(W)e.remove(W);o.set(A,I)}function v(A){let L=o.get(A);if(L){let b=A.index;if(b!==null){if(L.version<b.version)y(A)}}else y(A);return o.get(A)}function S(){for(let A in r){let L=r[A].deref();if(L!==void 0)p(L)}}return{get:g,update:x,getWireframeAttribute:v,dispose:S}}function u_(t,e,n){let s;function r(y){s=y}let o,c;function d(y){o=y.type,c=y.bytesPerElement}function p(y,v){t.drawElements(s,v,o,y*c),n.update(v,s,1)}function g(y,v,S){if(S===0)return;t.drawElementsInstanced(s,v,o,y*c,S),n.update(v,s,S)}function x(y,v,S){if(S===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(s,v,0,o,y,0,S);let L=0;for(let b=0;b<S;b++)L+=v[b];n.update(L,s,1)}this.setMode=r,this.setIndex=d,this.render=p,this.renderInstances=g,this.renderMultiDraw=x}function d_(t){let e={geometries:0,textures:0},n={frame:0,calls:0,triangles:0,points:0,lines:0};function s(o,c,d){switch(n.calls++,c){case t.TRIANGLES:n.triangles+=d*(o/3);break;case t.LINES:n.lines+=d*(o/2);break;case t.LINE_STRIP:n.lines+=d*(o-1);break;case t.LINE_LOOP:n.lines+=d*o;break;case t.POINTS:n.points+=d*o;break;default:Ve("WebGLInfo: Unknown draw mode:",c);break}}function r(){n.calls=0,n.triangles=0,n.points=0,n.lines=0}return{memory:e,render:n,programs:null,autoReset:!0,reset:r,update:s}}function f_(t,e,n){let s=new WeakMap,r=new B;function o(c,d,p){let g=c.morphTargetInfluences,x=d.morphAttributes.position||d.morphAttributes.normal||d.morphAttributes.color,y=x!==void 0?x.length:0,v=s.get(d);if(v===void 0||v.count!==y){let Y=function(){E.dispose(),s.delete(d),d.removeEventListener("dispose",Y)};if(v!==void 0)v.texture.dispose();let S=d.morphAttributes.position!==void 0,A=d.morphAttributes.normal!==void 0,L=d.morphAttributes.color!==void 0,b=d.morphAttributes.position||[],T=d.morphAttributes.normal||[],O=d.morphAttributes.color||[],D=0;if(S===!0)D=1;if(A===!0)D=2;if(L===!0)D=3;let I=d.attributes.position.count*D,k=1;if(I>e.maxTextureSize)k=Math.ceil(I/e.maxTextureSize),I=e.maxTextureSize;let W=new Float32Array(I*k*4*y),E=new ii(W,I,k,y);E.type=Si,E.needsUpdate=!0;let N=D*4;for(let at=0;at<y;at++){let Q=b[at],gt=T[at],Nt=O[at],q=I*k*4*at;for(let Mt=0;Mt<Q.count;Mt++){let Et=Mt*N;if(S===!0)r.fromBufferAttribute(Q,Mt),W[q+Et+0]=r.x,W[q+Et+1]=r.y,W[q+Et+2]=r.z,W[q+Et+3]=0;if(A===!0)r.fromBufferAttribute(gt,Mt),W[q+Et+4]=r.x,W[q+Et+5]=r.y,W[q+Et+6]=r.z,W[q+Et+7]=0;if(L===!0)r.fromBufferAttribute(Nt,Mt),W[q+Et+8]=r.x,W[q+Et+9]=r.y,W[q+Et+10]=r.z,W[q+Et+11]=Nt.itemSize===4?r.w:1}}v={count:y,texture:E,size:new a(I,k)},s.set(d,v),d.addEventListener("dispose",Y)}if(c.isInstancedMesh===!0&&c.morphTexture!==null)p.getUniforms().setValue(t,"morphTexture",c.morphTexture,n);else{let S=0;for(let L=0;L<g.length;L++)S+=g[L];let A=d.morphTargetsRelative?1:1-S;p.getUniforms().setValue(t,"morphTargetBaseInfluence",A),p.getUniforms().setValue(t,"morphTargetInfluences",g)}p.getUniforms().setValue(t,"morphTargetsTexture",v.texture,n),p.getUniforms().setValue(t,"morphTargetsTextureSize",v.size)}return{update:o}}function p_(t,e,n,s,r){let o=new WeakMap;function c(g){let x=r.render.frame,y=g.geometry,v=e.get(g,y);if(o.get(v)!==x)e.update(v),o.set(v,x);if(g.isInstancedMesh){if(g.hasEventListener("dispose",p)===!1)g.addEventListener("dispose",p);if(o.get(g)!==x){if(n.update(g.instanceMatrix,t.ARRAY_BUFFER),g.instanceColor!==null)n.update(g.instanceColor,t.ARRAY_BUFFER);o.set(g,x)}}if(g.isSkinnedMesh){let S=g.skeleton;if(o.get(S)!==x)S.update(),o.set(S,x)}return v}function d(){o=new WeakMap}function p(g){let x=g.target;if(x.removeEventListener("dispose",p),s.releaseStatesOfObject(x),n.remove(x.instanceMatrix),x.instanceColor!==null)n.remove(x.instanceColor)}return{update:c,dispose:d}}var m_={[Fo]:"LINEAR_TONE_MAPPING",[Oo]:"REINHARD_TONE_MAPPING",[Bo]:"CINEON_TONE_MAPPING",[Pn]:"ACES_FILMIC_TONE_MAPPING",[Go]:"AGX_TONE_MAPPING",[ko]:"NEUTRAL_TONE_MAPPING",[zo]:"CUSTOM_TONE_MAPPING"};function g_(t,e,n,s,r,o){let c=new et(e,n,{type:t,depthBuffer:r,stencilBuffer:o,samples:s?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),d=null,p=null,g=null,x=new h;x.setAttribute("position",new U([-1,3,0,-1,-1,0,3,-1,0],3)),x.setAttribute("uv",new U([0,2,0,0,2,0],2));let y=new Hl({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),v=new l(x,y),S=new rt(-1,1,1,-1,0,1),A=null,L=null,b=!1,T,O=null,D=[],I=!1;this.setSize=function(k,W){if(c.setSize(k,W),d!==null)d.setSize(k,W);if(p!==null)p.setSize(k,W);for(let E=0;E<D.length;E++){let N=D[E];if(N.setSize)N.setSize(k,W)}},this.setEffects=function(k){D=k,I=D.length>0&&D[0].isRenderPass===!0;let{width:W,height:E}=c;if(D.length>0&&d===null)d=new et(W,E,{type:Pt,depthBuffer:!1,stencilBuffer:!1}),p=new et(W,E,{type:Pt,depthBuffer:!1,stencilBuffer:!1});let N=r===!0&&D.some((Y)=>Y.needsDepthTexture===!0);if(N!==(c.depthTexture!==null)){if(N===!0&&g===null){if(g=new Oi(W,E),o===!0)g.format=Fi,g.type=es}c.dispose(),c.depthTexture=N?g:null,c.resolveDepthBuffer=N,c.storeMultisampledDepthBuffer=N}for(let Y=0;Y<D.length;Y++){let at=D[Y];if(at.setSize)at.setSize(W,E);if(N&&at.needsDepthTexture===!0&&at.setDepthTexture)at.setDepthTexture(g)}},this.begin=function(k,W){if(b)return!1;if(k.toneMapping===ci&&D.length===0)return!1;if(O=W,W!==null){let{width:E,height:N}=W;if(c.width!==E||c.height!==N)this.setSize(E,N)}if(I===!1)k.setRenderTarget(c);return T=k.toneMapping,k.toneMapping=ci,!0},this.hasRenderPass=function(){return I},this.end=function(k,W){k.toneMapping=T,b=!0;let E=c,N=d;for(let Y=0;Y<D.length;Y++){let at=D[Y];if(at.enabled===!1)continue;if(at.render(k,N,E,W),at.needsSwap!==!1)E=N,N=N===d?p:d}if(A!==k.outputColorSpace||L!==k.toneMapping){if(A=k.outputColorSpace,L=k.toneMapping,y.defines={},ne.getTransfer(A)===_n)y.defines.SRGB_TRANSFER="";let Y=m_[L];if(Y)y.defines[Y]="";y.needsUpdate=!0}y.uniforms.tDiffuse.value=E.texture,k.setRenderTarget(O),k.render(v,S),O=null,b=!1},this.isCompositing=function(){return b},this.dispose=function(){if(c.dispose(),d!==null)d.dispose();if(p!==null)p.dispose();x.dispose(),y.dispose()}}var ud=new Z,dd=new Oi(1,1),fd=new Da(1),pd=new ii,md=new Nl,gd=new Na,Vu=[],Xu=[],qu=new Float32Array(16),Yu=new Float32Array(9),Zu=new Float32Array(4);function Ns(t,e,n){let s=t[0];if(s<=0||s>0)return t;let r=e*n,o=Vu[r];if(o===void 0)o=new Float32Array(r),Vu[r]=o;if(e!==0){s.toArray(o,0);for(let c=1,d=0;c!==e;++c)d+=n,t[c].toArray(o,d)}return o}function wn(t,e){if(t.length!==e.length)return!1;for(let n=0,s=t.length;n<s;n++)if(t[n]!==e[n])return!1;return!0}function Rn(t,e){for(let n=0,s=e.length;n<s;n++)t[n]=e[n]}function Xa(t,e){let n=Xu[e];if(n===void 0)n=new Int32Array(e),Xu[e]=n;for(let s=0;s!==e;++s)n[s]=t.allocateTextureUnit();return n}function __(t,e){let n=this.cache;if(n[0]===e)return;t.uniform1f(this.addr,e),n[0]=e}function x_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y)t.uniform2f(this.addr,e.x,e.y),n[0]=e.x,n[1]=e.y}else{if(wn(n,e))return;t.uniform2fv(this.addr,e),Rn(n,e)}}function v_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z)t.uniform3f(this.addr,e.x,e.y,e.z),n[0]=e.x,n[1]=e.y,n[2]=e.z}else if(e.r!==void 0){if(n[0]!==e.r||n[1]!==e.g||n[2]!==e.b)t.uniform3f(this.addr,e.r,e.g,e.b),n[0]=e.r,n[1]=e.g,n[2]=e.b}else{if(wn(n,e))return;t.uniform3fv(this.addr,e),Rn(n,e)}}function y_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z||n[3]!==e.w)t.uniform4f(this.addr,e.x,e.y,e.z,e.w),n[0]=e.x,n[1]=e.y,n[2]=e.z,n[3]=e.w}else{if(wn(n,e))return;t.uniform4fv(this.addr,e),Rn(n,e)}}function S_(t,e){let n=this.cache,s=e.elements;if(s===void 0){if(wn(n,e))return;t.uniformMatrix2fv(this.addr,!1,e),Rn(n,e)}else{if(wn(n,s))return;Zu.set(s),t.uniformMatrix2fv(this.addr,!1,Zu),Rn(n,s)}}function M_(t,e){let n=this.cache,s=e.elements;if(s===void 0){if(wn(n,e))return;t.uniformMatrix3fv(this.addr,!1,e),Rn(n,e)}else{if(wn(n,s))return;Yu.set(s),t.uniformMatrix3fv(this.addr,!1,Yu),Rn(n,s)}}function b_(t,e){let n=this.cache,s=e.elements;if(s===void 0){if(wn(n,e))return;t.uniformMatrix4fv(this.addr,!1,e),Rn(n,e)}else{if(wn(n,s))return;qu.set(s),t.uniformMatrix4fv(this.addr,!1,qu),Rn(n,s)}}function T_(t,e){let n=this.cache;if(n[0]===e)return;t.uniform1i(this.addr,e),n[0]=e}function E_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y)t.uniform2i(this.addr,e.x,e.y),n[0]=e.x,n[1]=e.y}else{if(wn(n,e))return;t.uniform2iv(this.addr,e),Rn(n,e)}}function A_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z)t.uniform3i(this.addr,e.x,e.y,e.z),n[0]=e.x,n[1]=e.y,n[2]=e.z}else{if(wn(n,e))return;t.uniform3iv(this.addr,e),Rn(n,e)}}function w_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z||n[3]!==e.w)t.uniform4i(this.addr,e.x,e.y,e.z,e.w),n[0]=e.x,n[1]=e.y,n[2]=e.z,n[3]=e.w}else{if(wn(n,e))return;t.uniform4iv(this.addr,e),Rn(n,e)}}function R_(t,e){let n=this.cache;if(n[0]===e)return;t.uniform1ui(this.addr,e),n[0]=e}function C_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y)t.uniform2ui(this.addr,e.x,e.y),n[0]=e.x,n[1]=e.y}else{if(wn(n,e))return;t.uniform2uiv(this.addr,e),Rn(n,e)}}function I_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z)t.uniform3ui(this.addr,e.x,e.y,e.z),n[0]=e.x,n[1]=e.y,n[2]=e.z}else{if(wn(n,e))return;t.uniform3uiv(this.addr,e),Rn(n,e)}}function P_(t,e){let n=this.cache;if(e.x!==void 0){if(n[0]!==e.x||n[1]!==e.y||n[2]!==e.z||n[3]!==e.w)t.uniform4ui(this.addr,e.x,e.y,e.z,e.w),n[0]=e.x,n[1]=e.y,n[2]=e.z,n[3]=e.w}else{if(wn(n,e))return;t.uniform4uiv(this.addr,e),Rn(n,e)}}function qa(t){if(t.version===0)t.compareFunction=Tl,t.needsUpdate=!0;return t}function L_(t,e,n){let s=this.cache,r=n.allocateTextureUnit();if(s[0]!==r)t.uniform1i(this.addr,r),s[0]=r;let o;if(this.type===t.SAMPLER_2D_SHADOW)o=qa(dd);else o=ud;n.setTexture2D(e||o,r)}function N_(t,e,n){let s=this.cache,r=n.allocateTextureUnit();if(s[0]!==r)t.uniform1i(this.addr,r),s[0]=r;n.setTexture3D(e||md,r)}function D_(t,e,n){let s=this.cache,r=n.allocateTextureUnit();if(s[0]!==r)t.uniform1i(this.addr,r),s[0]=r;let o;if(this.type===t.SAMPLER_CUBE_SHADOW)o=qa(fd);else o=gd;n.setTextureCube(e||o,r)}function U_(t,e,n){let s=this.cache,r=n.allocateTextureUnit();if(s[0]!==r)t.uniform1i(this.addr,r),s[0]=r;n.setTexture2DArray(e||pd,r)}function F_(t){switch(t){case 5126:return __;case 35664:return x_;case 35665:return v_;case 35666:return y_;case 35674:return S_;case 35675:return M_;case 35676:return b_;case 5124:case 35670:return T_;case 35667:case 35671:return E_;case 35668:case 35672:return A_;case 35669:case 35673:return w_;case 5125:return R_;case 36294:return C_;case 36295:return I_;case 36296:return P_;case 35678:case 36198:case 36298:case 36306:case 35682:return L_;case 35679:case 36299:case 36307:return N_;case 35680:case 36300:case 36308:case 36293:return D_;case 36289:case 36303:case 36311:case 36292:return U_}}function O_(t,e){t.uniform1fv(this.addr,e)}function B_(t,e){let n=Ns(e,this.size,2);t.uniform2fv(this.addr,n)}function z_(t,e){let n=Ns(e,this.size,3);t.uniform3fv(this.addr,n)}function G_(t,e){let n=Ns(e,this.size,4);t.uniform4fv(this.addr,n)}function k_(t,e){let n=Ns(e,this.size,4);t.uniformMatrix2fv(this.addr,!1,n)}function H_(t,e){let n=Ns(e,this.size,9);t.uniformMatrix3fv(this.addr,!1,n)}function W_(t,e){let n=Ns(e,this.size,16);t.uniformMatrix4fv(this.addr,!1,n)}function V_(t,e){t.uniform1iv(this.addr,e)}function X_(t,e){t.uniform2iv(this.addr,e)}function q_(t,e){t.uniform3iv(this.addr,e)}function Y_(t,e){t.uniform4iv(this.addr,e)}function Z_(t,e){t.uniform1uiv(this.addr,e)}function J_(t,e){t.uniform2uiv(this.addr,e)}function $_(t,e){t.uniform3uiv(this.addr,e)}function K_(t,e){t.uniform4uiv(this.addr,e)}function Q_(t,e,n){let s=this.cache,r=e.length,o=Xa(n,r);if(!wn(s,o))t.uniform1iv(this.addr,o),Rn(s,o);let c;if(this.type===t.SAMPLER_2D_SHADOW)c=qa(dd);else c=ud;for(let d=0;d!==r;++d)n.setTexture2D(e[d]||c,o[d])}function j_(t,e,n){let s=this.cache,r=e.length,o=Xa(n,r);if(!wn(s,o))t.uniform1iv(this.addr,o),Rn(s,o);for(let c=0;c!==r;++c)n.setTexture3D(e[c]||md,o[c])}function t0(t,e,n){let s=this.cache,r=e.length,o=Xa(n,r);if(!wn(s,o))t.uniform1iv(this.addr,o),Rn(s,o);let c;if(this.type===t.SAMPLER_CUBE_SHADOW)c=qa(fd);else c=gd;for(let d=0;d!==r;++d)n.setTextureCube(e[d]||c,o[d])}function e0(t,e,n){let s=this.cache,r=e.length,o=Xa(n,r);if(!wn(s,o))t.uniform1iv(this.addr,o),Rn(s,o);for(let c=0;c!==r;++c)n.setTexture2DArray(e[c]||pd,o[c])}function n0(t){switch(t){case 5126:return O_;case 35664:return B_;case 35665:return z_;case 35666:return G_;case 35674:return k_;case 35675:return H_;case 35676:return W_;case 5124:case 35670:return V_;case 35667:case 35671:return X_;case 35668:case 35672:return q_;case 35669:case 35673:return Y_;case 5125:return Z_;case 36294:return J_;case 36295:return $_;case 36296:return K_;case 35678:case 36198:case 36298:case 36306:case 35682:return Q_;case 35679:case 36299:case 36307:return j_;case 35680:case 36300:case 36308:case 36293:return t0;case 36289:case 36303:case 36311:case 36292:return e0}}class _d{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.setValue=F_(e.type)}}class xd{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=n0(e.type)}}class vd{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,n){let s=this.seq;for(let r=0,o=s.length;r!==o;++r){let c=s[r];c.setValue(t,e[c.id],n)}}}var Mc=/(\w+)(\])?(\[|\.)?/g;function Ju(t,e){t.seq.push(e),t.map[e.id]=e}function i0(t,e,n){let s=t.name,r=s.length;Mc.lastIndex=0;while(!0){let o=Mc.exec(s),c=Mc.lastIndex,d=o[1],p=o[2]==="]",g=o[3];if(p)d=d|0;if(g===void 0||g==="["&&c+2===r){Ju(n,g===void 0?new _d(d,t,e):new xd(d,t,e));break}else{let y=n.map[d];if(y===void 0)y=new vd(d),Ju(n,y);n=y}}}class Mr{constructor(t,e){this.seq=[],this.map={};let n=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let o=0;o<n;++o){let c=t.getActiveUniform(e,o),d=t.getUniformLocation(e,c.name);i0(c,d,this)}let s=[],r=[];for(let o of this.seq)if(o.type===t.SAMPLER_2D_SHADOW||o.type===t.SAMPLER_CUBE_SHADOW||o.type===t.SAMPLER_2D_ARRAY_SHADOW)s.push(o);else r.push(o);if(s.length>0)this.seq=s.concat(r)}setValue(t,e,n,s){let r=this.map[e];if(r!==void 0)r.setValue(t,n,s)}setOptional(t,e,n){let s=e[n];if(s!==void 0)this.setValue(t,n,s)}static upload(t,e,n,s){for(let r=0,o=e.length;r!==o;++r){let c=e[r],d=n[c.id];if(d.needsUpdate!==!1)c.setValue(t,d.value,s)}}static seqWithValue(t,e){let n=[];for(let s=0,r=t.length;s!==r;++s){let o=t[s];if(o.id in e)n.push(o)}return n}}function $u(t,e,n){let s=t.createShader(e);return t.shaderSource(s,n),t.compileShader(s),s}var s0=37297,r0=0;function a0(t,e){let n=t.split(`
`),s=[],r=Math.max(e-6,0),o=Math.min(e+6,n.length);for(let c=r;c<o;c++){let d=c+1;s.push(`${d===e?">":" "} ${d}: ${n[c]}`)}return s.join(`
`)}var Ku=new F;function o0(t){ne._getMatrix(Ku,ne.workingColorSpace,t);let e=`mat3( ${Ku.elements.map((n)=>n.toFixed(4))} )`;switch(ne.getTransfer(t)){case Sl:return[e,"LinearTransferOETF"];case _n:return[e,"sRGBTransferOETF"];default:return Ce("WebGLProgram: Unsupported color space: ",t),[e,"LinearTransferOETF"]}}function Qu(t,e,n){let s=t.getShaderParameter(e,t.COMPILE_STATUS),o=(t.getShaderInfoLog(e)||"").trim();if(s&&o==="")return"";let c=/ERROR: 0:(\d+)/.exec(o);if(c){let d=parseInt(c[1]);return n.toUpperCase()+`

`+o+`

`+a0(t.getShaderSource(e),d)}else return o}function l0(t,e){let n=o0(e);return[`vec4 ${t}( vec4 value ) {`,`	return ${n[1]}( vec4( ${n[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var c0={[Fo]:"Linear",[Oo]:"Reinhard",[Bo]:"Cineon",[Pn]:"ACESFilmic",[Go]:"AgX",[ko]:"Neutral",[zo]:"Custom"};function h0(t,e){let n=c0[e];if(n===void 0)return Ce("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+t+"( vec3 color ) { return LinearToneMapping( color ); }";return"vec3 "+t+"( vec3 color ) { return "+n+"ToneMapping( color ); }"}var Wa=new i;function u0(){ne.getLuminanceCoefficients(Wa);let t=Wa.x.toFixed(4),e=Wa.y.toFixed(4),n=Wa.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${t}, ${e}, ${n} );`,"\treturn dot( weights, rgb );","}"].join(`
`)}function d0(t){return[t.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",t.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(Sr).join(`
`)}function f0(t){let e=[];for(let n in t){let s=t[n];if(s===!1)continue;e.push("#define "+n+" "+s)}return e.join(`
`)}function p0(t,e){let n={},s=t.getProgramParameter(e,t.ACTIVE_ATTRIBUTES);for(let r=0;r<s;r++){let o=t.getActiveAttrib(e,r),c=o.name,d=1;if(o.type===t.FLOAT_MAT2)d=2;if(o.type===t.FLOAT_MAT3)d=3;if(o.type===t.FLOAT_MAT4)d=4;n[c]={type:o.type,location:t.getAttribLocation(e,c),locationSize:d}}return n}function Sr(t){return t!==""}function ju(t,e){let n=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return t.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,n).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function td(t,e){return t.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var m0=/^[ \t]*#include +<([\w\d./]+)>/gm;function Tc(t){return t.replace(m0,g0)}function g0(t,e){let n=X[e];if(n===void 0)throw Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return Tc(n)}var _0=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function ed(t){return t.replace(_0,x0)}function x0(t,e,n,s){let r="";for(let o=parseInt(e);o<parseInt(n);o++)r+=s.replace(/\[\s*i\s*\]/g,"[ "+o+" ]").replace(/UNROLLED_LOOP_INDEX/g,o);return r}function nd(t){let e=`precision ${t.precision} float;
	precision ${t.precision} int;
	precision ${t.precision} sampler2D;
	precision ${t.precision} samplerCube;
	precision ${t.precision} sampler3D;
	precision ${t.precision} sampler2DArray;
	precision ${t.precision} sampler2DShadow;
	precision ${t.precision} samplerCubeShadow;
	precision ${t.precision} sampler2DArrayShadow;
	precision ${t.precision} isampler2D;
	precision ${t.precision} isampler3D;
	precision ${t.precision} isamplerCube;
	precision ${t.precision} isampler2DArray;
	precision ${t.precision} usampler2D;
	precision ${t.precision} usampler3D;
	precision ${t.precision} usamplerCube;
	precision ${t.precision} usampler2DArray;
	`;if(t.precision==="highp")e+=`
#define HIGH_PRECISION`;else if(t.precision==="mediump")e+=`
#define MEDIUM_PRECISION`;else if(t.precision==="lowp")e+=`
#define LOW_PRECISION`;return e}var v0={[jr]:"SHADOWMAP_TYPE_PCF",[Is]:"SHADOWMAP_TYPE_VSM"};function y0(t){return v0[t.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var S0={[Ps]:"ENVMAP_MODE_REFRACTION"};function M0(t){if(t.envMap===!1)return"ENVMAP_MODE_REFLECTION";return S0[t.envMapMode]||"ENVMAP_MODE_REFLECTION"}var b0={[su]:"ENVMAP_BLENDING_MULTIPLY",[ru]:"ENVMAP_BLENDING_MIX",[au]:"ENVMAP_BLENDING_ADD"};function T0(t){if(t.envMap===!1)return"ENVMAP_BLENDING_NONE";return b0[t.combine]||"ENVMAP_BLENDING_NONE"}function E0(t,e,n,s){let r=t.getContext(),{defines:o,vertexShader:c,fragmentShader:d}=n,p=y0(n),g=n.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",x=M0(n),y=T0(n),v=d0(n),S=f0(o),A=r.createProgram(),L,b,T=n.glslVersion?"#version "+n.glslVersion+`
`:"";if(n.isRawShaderMaterial){if(L=["#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,S].filter(Sr).join(`
`),L.length>0)L+=`
`;if(b=["#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,S].filter(Sr).join(`
`),b.length>0)b+=`
`}else L=[nd(n),"#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,S,n.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",n.batching?"#define USE_BATCHING":"",n.batchingColor?"#define USE_BATCHING_COLOR":"",n.instancing?"#define USE_INSTANCING":"",n.instancingColor?"#define USE_INSTANCING_COLOR":"",n.instancingMorph?"#define USE_INSTANCING_MORPH":"",n.useFog&&n.fog?"#define USE_FOG":"",n.useFog&&n.fogExp2?"#define FOG_EXP2":"",n.map?"#define USE_MAP":"",n.envMap?"#define USE_ENVMAP":"",n.envMap?"#define "+x:"",n.lightMap?"#define USE_LIGHTMAP":"",n.aoMap?"#define USE_AOMAP":"",n.bumpMap?"#define USE_BUMPMAP":"",n.normalMap?"#define USE_NORMALMAP":"",n.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",n.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",n.displacementMap?"#define USE_DISPLACEMENTMAP":"",n.emissiveMap?"#define USE_EMISSIVEMAP":"",n.anisotropy?"#define USE_ANISOTROPY":"",n.anisotropyMap?"#define USE_ANISOTROPYMAP":"",n.clearcoatMap?"#define USE_CLEARCOATMAP":"",n.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",n.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",n.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",n.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",n.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",n.specularMap?"#define USE_SPECULARMAP":"",n.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",n.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",n.roughnessMap?"#define USE_ROUGHNESSMAP":"",n.metalnessMap?"#define USE_METALNESSMAP":"",n.alphaMap?"#define USE_ALPHAMAP":"",n.alphaHash?"#define USE_ALPHAHASH":"",n.transmission?"#define USE_TRANSMISSION":"",n.transmissionMap?"#define USE_TRANSMISSIONMAP":"",n.thicknessMap?"#define USE_THICKNESSMAP":"",n.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",n.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",n.mapUv?"#define MAP_UV "+n.mapUv:"",n.alphaMapUv?"#define ALPHAMAP_UV "+n.alphaMapUv:"",n.lightMapUv?"#define LIGHTMAP_UV "+n.lightMapUv:"",n.aoMapUv?"#define AOMAP_UV "+n.aoMapUv:"",n.emissiveMapUv?"#define EMISSIVEMAP_UV "+n.emissiveMapUv:"",n.bumpMapUv?"#define BUMPMAP_UV "+n.bumpMapUv:"",n.normalMapUv?"#define NORMALMAP_UV "+n.normalMapUv:"",n.displacementMapUv?"#define DISPLACEMENTMAP_UV "+n.displacementMapUv:"",n.metalnessMapUv?"#define METALNESSMAP_UV "+n.metalnessMapUv:"",n.roughnessMapUv?"#define ROUGHNESSMAP_UV "+n.roughnessMapUv:"",n.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+n.anisotropyMapUv:"",n.clearcoatMapUv?"#define CLEARCOATMAP_UV "+n.clearcoatMapUv:"",n.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+n.clearcoatNormalMapUv:"",n.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+n.clearcoatRoughnessMapUv:"",n.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+n.diffuseRoughnessMapUv:"",n.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+n.iridescenceMapUv:"",n.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+n.iridescenceThicknessMapUv:"",n.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+n.sheenColorMapUv:"",n.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+n.sheenRoughnessMapUv:"",n.specularMapUv?"#define SPECULARMAP_UV "+n.specularMapUv:"",n.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+n.specularColorMapUv:"",n.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+n.specularIntensityMapUv:"",n.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+n.transmissionMapUv:"",n.thicknessMapUv?"#define THICKNESSMAP_UV "+n.thicknessMapUv:"",n.vertexTangents&&n.flatShading===!1?"#define USE_TANGENT":"",n.vertexNormals?"#define HAS_NORMAL":"",n.vertexColors?"#define USE_COLOR":"",n.vertexAlphas?"#define USE_COLOR_ALPHA":"",n.vertexUv1s?"#define USE_UV1":"",n.vertexUv2s?"#define USE_UV2":"",n.vertexUv3s?"#define USE_UV3":"",n.pointsUvs?"#define USE_POINTS_UV":"",n.flatShading?"#define FLAT_SHADED":"",n.skinning?"#define USE_SKINNING":"",n.morphTargets?"#define USE_MORPHTARGETS":"",n.morphNormals&&n.flatShading===!1?"#define USE_MORPHNORMALS":"",n.morphColors?"#define USE_MORPHCOLORS":"",n.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+n.morphTextureStride:"",n.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+n.morphTargetsCount:"",n.doubleSided?"#define DOUBLE_SIDED":"",n.flipSided?"#define FLIP_SIDED":"",n.shadowMapEnabled?"#define USE_SHADOWMAP":"",n.shadowMapEnabled?"#define "+p:"",n.sizeAttenuation?"#define USE_SIZEATTENUATION":"",n.numLightProbes>0?"#define USE_LIGHT_PROBES":"",n.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",n.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","\tattribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","\tattribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","\tuniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","\tattribute vec2 uv1;","#endif","#ifdef USE_UV2","\tattribute vec2 uv2;","#endif","#ifdef USE_UV3","\tattribute vec2 uv3;","#endif","#ifdef USE_TANGENT","\tattribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","\tattribute vec4 color;","#elif defined( USE_COLOR )","\tattribute vec3 color;","#endif","#ifdef USE_SKINNING","\tattribute vec4 skinIndex;","\tattribute vec4 skinWeight;","#endif",`
`].filter(Sr).join(`
`),b=[nd(n),"#define SHADER_TYPE "+n.shaderType,"#define SHADER_NAME "+n.shaderName,S,n.useFog&&n.fog?"#define USE_FOG":"",n.useFog&&n.fogExp2?"#define FOG_EXP2":"",n.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",n.map?"#define USE_MAP":"",n.matcap?"#define USE_MATCAP":"",n.envMap?"#define USE_ENVMAP":"",n.envMap?"#define "+g:"",n.envMap?"#define "+x:"",n.envMap?"#define "+y:"",n.envMapPMREM?"#define ENVMAP_MAX_LOD "+n.envMapMaxLod+".0":"",n.envMapPMREM?"#define ENVMAP_SIZE "+n.envMapSize+".0":"",n.lightMap?"#define USE_LIGHTMAP":"",n.aoMap?"#define USE_AOMAP":"",n.bumpMap?"#define USE_BUMPMAP":"",n.normalMap?"#define USE_NORMALMAP":"",n.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",n.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",n.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",n.emissiveMap?"#define USE_EMISSIVEMAP":"",n.anisotropy?"#define USE_ANISOTROPY":"",n.anisotropyMap?"#define USE_ANISOTROPYMAP":"",n.clearcoat?"#define USE_CLEARCOAT":"",n.clearcoatMap?"#define USE_CLEARCOATMAP":"",n.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",n.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",n.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",n.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",n.dispersion?"#define USE_DISPERSION":"",n.retroreflection?"#define USE_RETROREFLECTION":"",n.iridescence?"#define USE_IRIDESCENCE":"",n.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",n.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",n.specularMap?"#define USE_SPECULARMAP":"",n.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",n.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",n.roughnessMap?"#define USE_ROUGHNESSMAP":"",n.metalnessMap?"#define USE_METALNESSMAP":"",n.alphaMap?"#define USE_ALPHAMAP":"",n.alphaTest?"#define USE_ALPHATEST":"",n.alphaHash?"#define USE_ALPHAHASH":"",n.sheen?"#define USE_SHEEN":"",n.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",n.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",n.transmission?"#define USE_TRANSMISSION":"",n.transmissionMap?"#define USE_TRANSMISSIONMAP":"",n.thicknessMap?"#define USE_THICKNESSMAP":"",n.vertexTangents&&n.flatShading===!1?"#define USE_TANGENT":"",n.vertexColors||n.instancingColor?"#define USE_COLOR":"",n.vertexAlphas||n.batchingColor?"#define USE_COLOR_ALPHA":"",n.vertexUv1s?"#define USE_UV1":"",n.vertexUv2s?"#define USE_UV2":"",n.vertexUv3s?"#define USE_UV3":"",n.pointsUvs?"#define USE_POINTS_UV":"",n.gradientMap?"#define USE_GRADIENTMAP":"",n.flatShading?"#define FLAT_SHADED":"",n.doubleSided?"#define DOUBLE_SIDED":"",n.flipSided?"#define FLIP_SIDED":"",n.shadowMapEnabled?"#define USE_SHADOWMAP":"",n.shadowMapEnabled?"#define "+p:"",n.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",n.numLightProbes>0?"#define USE_LIGHT_PROBES":"",n.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",n.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",n.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",n.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",n.toneMapping!==ci?"#define TONE_MAPPING":"",n.toneMapping!==ci?X.tonemapping_pars_fragment:"",n.toneMapping!==ci?h0("toneMapping",n.toneMapping):"",n.dithering?"#define DITHERING":"",n.opaque?"#define OPAQUE":"",X.colorspace_pars_fragment,l0("linearToOutputTexel",n.outputColorSpace),u0(),n.useDepthPacking?"#define DEPTH_PACKING "+n.depthPacking:"",`
`].filter(Sr).join(`
`);if(c=Tc(c),c=ju(c,n),c=td(c,n),d=Tc(d),d=ju(d,n),d=td(d,n),c=ed(c),d=ed(d),n.isRawShaderMaterial!==!0)T=`#version 300 es
`,L=[v,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+L,b=["#define varying in",n.glslVersion===El?"":"layout(location = 0) out highp vec4 pc_fragColor;",n.glslVersion===El?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+b;let O=T+L+c,D=T+b+d,I=$u(r,r.VERTEX_SHADER,O),k=$u(r,r.FRAGMENT_SHADER,D);if(r.attachShader(A,I),r.attachShader(A,k),n.index0AttributeName!==void 0)r.bindAttribLocation(A,0,n.index0AttributeName);else if(n.hasPositionAttribute===!0)r.bindAttribLocation(A,0,"position");r.linkProgram(A);function W(at){if(t.debug.checkShaderErrors){let Q=r.getProgramInfoLog(A)||"",gt=r.getShaderInfoLog(I)||"",Nt=r.getShaderInfoLog(k)||"",q=Q.trim(),Mt=gt.trim(),Et=Nt.trim(),pt=!0,kt=!0;if(r.getProgramParameter(A,r.LINK_STATUS)===!1)if(pt=!1,typeof t.debug.onShaderError==="function")t.debug.onShaderError(r,A,I,k);else{let vt=Qu(r,I,"vertex"),It=Qu(r,k,"fragment");Ve("WebGLProgram: Shader Error "+r.getError()+" - VALIDATE_STATUS "+r.getProgramParameter(A,r.VALIDATE_STATUS)+`

Material Name: `+at.name+`
Material Type: `+at.type+`

Program Info Log: `+q+`
`+vt+`
`+It)}else if(q!=="")Ce("WebGLProgram: Program Info Log:",q);else if(Mt===""||Et==="")kt=!1;if(kt)at.diagnostics={runnable:pt,programLog:q,vertexShader:{log:Mt,prefix:L},fragmentShader:{log:Et,prefix:b}}}r.deleteShader(I),r.deleteShader(k),E=new Mr(r,A),N=p0(r,A)}let E;this.getUniforms=function(){if(E===void 0)W(this);return E};let N;this.getAttributes=function(){if(N===void 0)W(this);return N};let Y=n.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){if(Y===!1)Y=r.getProgramParameter(A,s0);return Y},this.destroy=function(){s.releaseStatesOfProgram(this),r.deleteProgram(A),this.program=void 0},this.type=n.shaderType,this.name=n.shaderName,this.id=r0++,this.cacheKey=e,this.usedTimes=1,this.program=A,this.vertexShader=I,this.fragmentShader=k,this}var A0=0;class yd{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t,e,n){let s=this._getShaderCacheForMaterial(t);if(s.has(e)===!1)s.add(e),e.usedTimes++;if(s.has(n)===!1)s.add(n),n.usedTimes++;return this}remove(t){let e=this.materialCache.get(t);for(let n of e)if(n.usedTimes--,n.usedTimes===0)this.shaderCache.delete(n.code);return this.materialCache.delete(t),this}getVertexShaderStage(t){return this._getShaderStage(t.vertexShader)}getFragmentShaderStage(t){return this._getShaderStage(t.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){let e=this.materialCache,n=e.get(t);if(n===void 0)n=new Set,e.set(t,n);return n}_getShaderStage(t){let e=this.shaderCache,n=e.get(t);if(n===void 0)n=new Sd(t),e.set(t,n);return n}}class Sd{constructor(t){this.id=A0++,this.code=t,this.usedTimes=0}}function w0(t){return t===ls||t===Ra||t===Ca}function R0(t,e,n,s,r,o){let c=new ir,d=new yd,p=new Set,g=[],x=new Map,y=s.logarithmicDepthBuffer,v={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function S(E){if(p.add(E),E===0)return"uv";return`uv${E}`}function A(E,N,Y,at,Q,gt){let Nt=at.fog,q=Q.geometry,Mt=E.isMeshStandardMaterial||E.isMeshLambertMaterial||E.isMeshPhongMaterial?at.environment:null,Et=E.isMeshStandardMaterial||E.isMeshLambertMaterial&&!E.envMap||E.isMeshPhongMaterial&&!E.envMap,pt=e.get(E.envMap||Mt,Et),kt=v[E.type],vt=s.precision;if(E.precision!==null){if(vt=s.getMaxPrecision(E.precision),vt!==E.precision)Ce("WebGLProgram.getParameters:",E.precision,"not supported, using",vt,"instead.")}let It=q.morphAttributes.position||q.morphAttributes.normal||q.morphAttributes.color,Ot=It!==void 0?It.length:0,de=0;if(q.morphAttributes.position!==void 0)de=1;if(q.morphAttributes.normal!==void 0)de=2;if(q.morphAttributes.color!==void 0)de=3;let wt,zt,ge,De;if(kt){let ae=Ht[kt];wt=ae.vertexShader,zt=ae.fragmentShader}else{wt=E.vertexShader,zt=E.fragmentShader;let ae=d.getVertexShaderStage(E),dn=d.getFragmentShaderStage(E);d.update(E,ae,dn),ge=ae.id,De=dn.id}let Ue=t.getRenderTarget(),le=t.state.buffers.depth.getReversed(),an=Q.isInstancedMesh===!0,Qe=Q.isBatchedMesh===!0,We=!!E.map,rn=!!E.matcap,Dt=!!pt,Wt=Dt&&pt.isPMREMTexture===!0,Yt=!!E.aoMap,fe=!!E.lightMap,ue=!!E.bumpMap&&E.wireframe===!1,ze=!!E.normalMap,Pe=!!E.displacementMap,je=!!E.emissiveMap,tn=!!E.metalnessMap,ln=!!E.roughnessMap,st=E.anisotropy>0,En=E.clearcoat>0,$e=E.diffuseRoughness>0,Sn=E.dispersion>0,ee=E.retroreflectivity>0,un=E.iridescence>0,Ge=E.sheen>0,qe=E.transmission>0,An=st&&!!E.anisotropyMap,G=En&&!!E.clearcoatMap,R=En&&!!E.clearcoatNormalMap,lt=En&&!!E.clearcoatRoughnessMap,Ft=$e&&!!E.diffuseRoughnessMap,Ut=un&&!!E.iridescenceMap,qt=un&&!!E.iridescenceThicknessMap,Qt=Ge&&!!E.sheenColorMap,xt=Ge&&!!E.sheenRoughnessMap,Rt=!!E.specularMap,Jt=!!E.specularColorMap,J=!!E.specularIntensityMap,At=qe&&!!E.transmissionMap,St=qe&&!!E.thicknessMap,Gt=!!E.gradientMap,Xt=!!E.alphaMap,te=E.alphaTest>0,Le=!!E.alphaHash,Ie=!!E.extensions,se=ci;if(E.toneMapped){if(Ue===null||Ue.isXRRenderTarget===!0)se=t.toneMapping}let Oe=Wt?pt.isCompressedCubeTexture?pt.image[0].mipmaps:pt.mipmaps:null,Ke={shaderID:kt,shaderType:E.type,shaderName:E.name,vertexShader:wt,fragmentShader:zt,defines:E.defines,customVertexShaderID:ge,customFragmentShaderID:De,isRawShaderMaterial:E.isRawShaderMaterial===!0,glslVersion:E.glslVersion,precision:vt,batching:Qe,batchingColor:Qe&&Q._colorsTexture!==null,instancing:an,instancingColor:an&&Q.instanceColor!==null,instancingMorph:an&&Q.morphTexture!==null,outputColorSpace:Ue===null?t.outputColorSpace:Ue.isXRRenderTarget===!0?Ue.texture.colorSpace:ne.workingColorSpace,alphaToCoverage:!!E.alphaToCoverage,map:We,matcap:rn,envMap:Dt,envMapMode:Dt&&pt.mapping,envMapPMREM:Wt,envMapMaxLod:Wt?Oe.length-1:null,envMapSize:Wt?Oe[0].width:null,aoMap:Yt,lightMap:fe,bumpMap:ue,normalMap:ze,displacementMap:Pe,emissiveMap:je,normalMapObjectSpace:ze&&E.normalMapType===du,normalMapTangentSpace:ze&&E.normalMapType===yl,packedNormalMap:ze&&E.normalMapType===yl&&w0(E.normalMap.format),metalnessMap:tn,roughnessMap:ln,anisotropy:st,anisotropyMap:An,clearcoat:En,clearcoatMap:G,clearcoatNormalMap:R,clearcoatRoughnessMap:lt,diffuseRoughness:$e,diffuseRoughnessMap:Ft,dispersion:Sn,retroreflection:ee,iridescence:un,iridescenceMap:Ut,iridescenceThicknessMap:qt,sheen:Ge,sheenColorMap:Qt,sheenRoughnessMap:xt,specularMap:Rt,specularColorMap:Jt,specularIntensityMap:J,transmission:qe,transmissionMap:At,thicknessMap:St,gradientMap:Gt,opaque:E.transparent===!1&&E.blending===js&&E.alphaToCoverage===!1,alphaMap:Xt,alphaTest:te,alphaHash:Le,combine:E.combine,mapUv:We&&S(E.map.channel),aoMapUv:Yt&&S(E.aoMap.channel),lightMapUv:fe&&S(E.lightMap.channel),bumpMapUv:ue&&S(E.bumpMap.channel),normalMapUv:ze&&S(E.normalMap.channel),displacementMapUv:Pe&&S(E.displacementMap.channel),emissiveMapUv:je&&S(E.emissiveMap.channel),metalnessMapUv:tn&&S(E.metalnessMap.channel),roughnessMapUv:ln&&S(E.roughnessMap.channel),anisotropyMapUv:An&&S(E.anisotropyMap.channel),clearcoatMapUv:G&&S(E.clearcoatMap.channel),clearcoatNormalMapUv:R&&S(E.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:lt&&S(E.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:Ft&&S(E.diffuseRoughnessMap.channel),iridescenceMapUv:Ut&&S(E.iridescenceMap.channel),iridescenceThicknessMapUv:qt&&S(E.iridescenceThicknessMap.channel),sheenColorMapUv:Qt&&S(E.sheenColorMap.channel),sheenRoughnessMapUv:xt&&S(E.sheenRoughnessMap.channel),specularMapUv:Rt&&S(E.specularMap.channel),specularColorMapUv:Jt&&S(E.specularColorMap.channel),specularIntensityMapUv:J&&S(E.specularIntensityMap.channel),transmissionMapUv:At&&S(E.transmissionMap.channel),thicknessMapUv:St&&S(E.thicknessMap.channel),alphaMapUv:Xt&&S(E.alphaMap.channel),vertexTangents:!!q.attributes.tangent&&(ze||st),vertexNormals:!!q.attributes.normal,vertexColors:E.vertexColors,vertexAlphas:E.vertexColors===!0&&!!q.attributes.color&&q.attributes.color.itemSize===4,pointsUvs:Q.isPoints===!0&&!!q.attributes.uv&&(We||Xt),fog:!!Nt,useFog:E.fog===!0,fogExp2:!!Nt&&Nt.isFogExp2,flatShading:E.wireframe===!1&&(E.flatShading===!0||q.attributes.normal===void 0&&ze===!1&&(E.isMeshLambertMaterial||E.isMeshPhongMaterial||E.isMeshStandardMaterial||E.isMeshPhysicalMaterial)),sizeAttenuation:E.sizeAttenuation===!0,logarithmicDepthBuffer:y,reversedDepthBuffer:le,skinning:Q.isSkinnedMesh===!0,hasPositionAttribute:q.attributes.position!==void 0,morphTargets:q.morphAttributes.position!==void 0,morphNormals:q.morphAttributes.normal!==void 0,morphColors:q.morphAttributes.color!==void 0,morphTargetsCount:Ot,morphTextureStride:de,numSunLights:N.sun.length,numDirLights:N.directional.length,numPointLights:N.point.length,numSpotLights:N.spot.length,numSpotLightMaps:N.spotLightMap.length,numRectAreaLights:N.rectArea.length,numHemiLights:N.hemi.length,numSunLightShadows:N.sunShadowMap.length,numDirLightShadows:N.directionalShadowMap.length,numPointLightShadows:N.pointShadowMap.length,numSpotLightShadows:N.spotShadowMap.length,numSpotLightShadowsWithMaps:N.numSpotLightShadowsWithMaps,numLightProbes:N.numLightProbes,numLightProbeGrids:gt.filter((ae)=>ae.texture!==null).length,numClippingPlanes:o.numPlanes,numClipIntersection:o.numIntersection,dithering:E.dithering,shadowMapEnabled:t.shadowMap.enabled&&Y.length>0,shadowMapType:t.shadowMap.type,toneMapping:se,decodeVideoTexture:We&&E.map.isVideoTexture===!0&&ne.getTransfer(E.map.colorSpace)===_n,decodeVideoTextureEmissive:je&&E.emissiveMap.isVideoTexture===!0&&ne.getTransfer(E.emissiveMap.colorSpace)===_n,premultipliedAlpha:E.premultipliedAlpha,doubleSided:E.side===P,flipSided:E.side===Ze,useDepthPacking:E.depthPacking>=0,depthPacking:E.depthPacking||0,index0AttributeName:E.index0AttributeName,extensionClipCullDistance:Ie&&E.extensions.clipCullDistance===!0&&n.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Ie&&E.extensions.multiDraw===!0||Qe)&&n.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:n.has("KHR_parallel_shader_compile"),customProgramCacheKey:E.customProgramCacheKey()};return Ke.vertexUv1s=p.has(1),Ke.vertexUv2s=p.has(2),Ke.vertexUv3s=p.has(3),p.clear(),Ke}function L(E){let N=[];if(E.shaderID)N.push(E.shaderID);else N.push(E.customVertexShaderID),N.push(E.customFragmentShaderID);if(E.defines!==void 0)for(let Y in E.defines)N.push(Y),N.push(E.defines[Y]);if(E.isRawShaderMaterial===!1)b(N,E),T(N,E),N.push(t.outputColorSpace);return N.push(E.customProgramCacheKey),N.join()}function b(E,N){E.push(N.precision),E.push(N.outputColorSpace),E.push(N.envMapMode),E.push(N.envMapPMREM),E.push(N.envMapMaxLod),E.push(N.envMapSize),E.push(N.mapUv),E.push(N.alphaMapUv),E.push(N.lightMapUv),E.push(N.aoMapUv),E.push(N.bumpMapUv),E.push(N.normalMapUv),E.push(N.displacementMapUv),E.push(N.emissiveMapUv),E.push(N.metalnessMapUv),E.push(N.roughnessMapUv),E.push(N.anisotropyMapUv),E.push(N.clearcoatMapUv),E.push(N.clearcoatNormalMapUv),E.push(N.clearcoatRoughnessMapUv),E.push(N.diffuseRoughnessMapUv),E.push(N.iridescenceMapUv),E.push(N.iridescenceThicknessMapUv),E.push(N.sheenColorMapUv),E.push(N.sheenRoughnessMapUv),E.push(N.specularMapUv),E.push(N.specularColorMapUv),E.push(N.specularIntensityMapUv),E.push(N.transmissionMapUv),E.push(N.thicknessMapUv),E.push(N.combine),E.push(N.fogExp2),E.push(N.sizeAttenuation),E.push(N.morphTargetsCount),E.push(N.numSunLights),E.push(N.numDirLights),E.push(N.numPointLights),E.push(N.numSpotLights),E.push(N.numSpotLightMaps),E.push(N.numHemiLights),E.push(N.numRectAreaLights),E.push(N.numSunLightShadows),E.push(N.numDirLightShadows),E.push(N.numPointLightShadows),E.push(N.numSpotLightShadows),E.push(N.numSpotLightShadowsWithMaps),E.push(N.numLightProbes),E.push(N.numLightProbeGrids),E.push(N.shadowMapType),E.push(N.toneMapping),E.push(N.numClippingPlanes),E.push(N.numClipIntersection),E.push(N.depthPacking)}function T(E,N){if(c.disableAll(),N.instancing)c.enable(0);if(N.instancingColor)c.enable(1);if(N.instancingMorph)c.enable(2);if(N.matcap)c.enable(3);if(N.envMap)c.enable(4);if(N.normalMapObjectSpace)c.enable(5);if(N.normalMapTangentSpace)c.enable(6);if(N.clearcoat)c.enable(7);if(N.iridescence)c.enable(8);if(N.alphaTest)c.enable(9);if(N.vertexColors)c.enable(10);if(N.vertexAlphas)c.enable(11);if(N.vertexUv1s)c.enable(12);if(N.vertexUv2s)c.enable(13);if(N.vertexUv3s)c.enable(14);if(N.vertexTangents)c.enable(15);if(N.anisotropy)c.enable(16);if(N.alphaHash)c.enable(17);if(N.batching)c.enable(18);if(N.dispersion)c.enable(19);if(N.retroreflection)c.enable(24);if(N.diffuseRoughness)c.enable(25);if(N.batchingColor)c.enable(20);if(N.gradientMap)c.enable(21);if(N.packedNormalMap)c.enable(22);if(N.vertexNormals)c.enable(23);if(E.push(c.mask),c.disableAll(),N.fog)c.enable(0);if(N.useFog)c.enable(1);if(N.flatShading)c.enable(2);if(N.logarithmicDepthBuffer)c.enable(3);if(N.reversedDepthBuffer)c.enable(4);if(N.skinning)c.enable(5);if(N.morphTargets)c.enable(6);if(N.morphNormals)c.enable(7);if(N.morphColors)c.enable(8);if(N.premultipliedAlpha)c.enable(9);if(N.shadowMapEnabled)c.enable(10);if(N.doubleSided)c.enable(11);if(N.flipSided)c.enable(12);if(N.useDepthPacking)c.enable(13);if(N.dithering)c.enable(14);if(N.transmission)c.enable(15);if(N.sheen)c.enable(16);if(N.opaque)c.enable(17);if(N.pointsUvs)c.enable(18);if(N.decodeVideoTexture)c.enable(19);if(N.decodeVideoTextureEmissive)c.enable(20);if(N.alphaToCoverage)c.enable(21);if(N.numLightProbeGrids>0)c.enable(22);if(N.hasPositionAttribute)c.enable(23);E.push(c.mask)}function O(E){let N=v[E.type],Y;if(N){let at=Ht[N];Y=Ea.clone(at.uniforms)}else Y=E.uniforms;return Y}function D(E,N){let Y=x.get(N);if(Y!==void 0)++Y.usedTimes;else Y=new E0(t,N,E,r),g.push(Y),x.set(N,Y);return Y}function I(E){if(--E.usedTimes===0){let N=g.indexOf(E);g[N]=g[g.length-1],g.pop(),x.delete(E.cacheKey),E.destroy()}}function k(E){d.remove(E)}function W(){d.dispose()}return{getParameters:A,getProgramCacheKey:L,getUniforms:O,acquireProgram:D,releaseProgram:I,releaseShaderCache:k,programs:g,dispose:W}}function C0(){let t=new WeakMap;function e(c){return t.has(c)}function n(c){let d=t.get(c);if(d===void 0)d={},t.set(c,d);return d}function s(c){t.delete(c)}function r(c,d,p){t.get(c)[d]=p}function o(){t=new WeakMap}return{has:e,get:n,remove:s,update:r,dispose:o}}function I0(t,e){if(t.groupOrder!==e.groupOrder)return t.groupOrder-e.groupOrder;else if(t.renderOrder!==e.renderOrder)return t.renderOrder-e.renderOrder;else if(t.material.id!==e.material.id)return t.material.id-e.material.id;else if(t.materialVariant!==e.materialVariant)return t.materialVariant-e.materialVariant;else if(t.z!==e.z)return t.z-e.z;else return t.id-e.id}function id(t,e){if(t.groupOrder!==e.groupOrder)return t.groupOrder-e.groupOrder;else if(t.renderOrder!==e.renderOrder)return t.renderOrder-e.renderOrder;else if(t.z!==e.z)return e.z-t.z;else return t.id-e.id}function sd(){let t=[],e=0,n=[],s=[],r=[];function o(){e=0,n.length=0,s.length=0,r.length=0}function c(v){let S=0;if(v.isInstancedMesh)S+=2;if(v.isSkinnedMesh)S+=1;return S}function d(v,S,A,L,b,T){let O=t[e];if(O===void 0)O={id:v.id,object:v,geometry:S,material:A,materialVariant:c(v),groupOrder:L,renderOrder:v.renderOrder,z:b,group:T},t[e]=O;else O.id=v.id,O.object=v,O.geometry=S,O.material=A,O.materialVariant=c(v),O.groupOrder=L,O.renderOrder=v.renderOrder,O.z=b,O.group=T;return e++,O}function p(v,S,A,L,b,T,O){if(O.reversedDepth===!0)b=-b;let D=d(v,S,A,L,b,T);if(A.transmission>0)s.push(D);else if(A.transparent===!0)r.push(D);else n.push(D)}function g(v,S,A,L,b,T){let O=d(v,S,A,L,b,T);if(A.transmission>0)s.unshift(O);else if(A.transparent===!0)r.unshift(O);else n.unshift(O)}function x(v,S){if(n.length>1)n.sort(v||I0);if(s.length>1)s.sort(S||id);if(r.length>1)r.sort(S||id)}function y(){for(let v=e,S=t.length;v<S;v++){let A=t[v];if(A.id===null)break;A.id=null,A.object=null,A.geometry=null,A.material=null,A.group=null}}return{opaque:n,transmissive:s,transparent:r,init:o,push:p,unshift:g,finish:y,sort:x}}function P0(){let t=new WeakMap;function e(s,r){let o=t.get(s),c;if(o===void 0)c=new sd,t.set(s,[c]);else if(r>=o.length)c=new sd,o.push(c);else c=o[r];return c}function n(){t=new WeakMap}return{get:e,dispose:n}}function L0(){let t={};return{get:function(e){if(t[e.id]!==void 0)return t[e.id];let n;switch(e.type){case"SunLight":case"DirectionalLight":n={direction:new i,color:new f};break;case"SpotLight":n={position:new i,direction:new i,color:new f,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":n={position:new i,color:new f,distance:0,decay:0};break;case"HemisphereLight":n={direction:new i,skyColor:new f,groundColor:new f};break;case"RectAreaLight":n={color:new f,position:new i,halfWidth:new i,halfHeight:new i};break}return t[e.id]=n,n}}}function N0(){let t={};return{get:function(e){if(t[e.id]!==void 0)return t[e.id];let n;switch(e.type){case"SunLight":case"DirectionalLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new a};break;case"SpotLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new a};break;case"PointLight":n={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new a,shadowCameraNear:1,shadowCameraFar:1e3};break}return t[e.id]=n,n}}}var D0=0;function U0(t,e){return(e.castShadow?2:0)-(t.castShadow?2:0)+(e.map?1:0)-(t.map?1:0)}function F0(t){let e=new L0,n=N0(),s={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let g=0;g<9;g++)s.probe.push(new i);let r=new i,o=new u,c=new u;function d(g){let x=0,y=0,v=0;for(let gt=0;gt<9;gt++)s.probe[gt].set(0,0,0);let S=0,A=0,L=0,b=0,T=0,O=0,D=0,I=0,k=0,W=0,E=0,N=0,Y=0,at=0;g.sort(U0);for(let gt=0,Nt=g.length;gt<Nt;gt++){let q=g[gt],{color:Mt,intensity:Et,distance:pt}=q,kt=null;if(q.shadow&&q.shadow.map)if(q.shadow.map.texture.format===ls)kt=q.shadow.map.texture;else kt=q.shadow.map.depthTexture||q.shadow.map.texture;if(q.isAmbientLight)x+=Mt.r*Et,y+=Mt.g*Et,v+=Mt.b*Et;else if(q.isLightProbe){for(let vt=0;vt<9;vt++)s.probe[vt].addScaledVector(q.sh.coefficients[vt],Et);at++}else if(q.isSunLight){let vt=e.get(q);if(vt.color.copy(q.color).multiplyScalar(q.intensity),q.castShadow){let It=q.shadow,Ot=n.get(q);Ot.shadowIntensity=It.intensity,Ot.shadowBias=It.bias,Ot.shadowNormalBias=It.normalBias,Ot.shadowRadius=It.radius,Ot.shadowMapSize.copy(It.mapSize).multiply(It.getFrameExtents()),s.sunShadow[A]=Ot,s.sunShadowMap[A]=kt;let de=It.getViewportCount();for(let wt=0;wt<de;wt++)s.sunShadowMatrix[L+wt]=It.getMatrix(wt),s.sunShadowCascade[L+wt]=It._cascadeData[wt];L+=de,A++}s.sun[S]=vt,S++}else if(q.isDirectionalLight){let vt=e.get(q);if(vt.color.copy(q.color).multiplyScalar(q.intensity),q.castShadow){let It=q.shadow,Ot=n.get(q);Ot.shadowIntensity=It.intensity,Ot.shadowBias=It.bias,Ot.shadowNormalBias=It.normalBias,Ot.shadowRadius=It.radius,Ot.shadowMapSize=It.mapSize,s.directionalShadow[b]=Ot,s.directionalShadowMap[b]=kt,s.directionalShadowMatrix[b]=q.shadow.matrix,k++}s.directional[b]=vt,b++}else if(q.isSpotLight){let vt=e.get(q);vt.position.setFromMatrixPosition(q.matrixWorld),vt.color.copy(Mt).multiplyScalar(Et),vt.distance=pt,vt.coneCos=Math.cos(q.angle),vt.penumbraCos=Math.cos(q.angle*(1-q.penumbra)),vt.decay=q.decay,s.spot[O]=vt;let It=q.shadow;if(q.map){if(s.spotLightMap[N]=q.map,N++,It.updateMatrices(q),q.castShadow)Y++}if(s.spotLightMatrix[O]=It.matrix,q.castShadow){let Ot=n.get(q);Ot.shadowIntensity=It.intensity,Ot.shadowBias=It.bias,Ot.shadowNormalBias=It.normalBias,Ot.shadowRadius=It.radius,Ot.shadowMapSize=It.mapSize,s.spotShadow[O]=Ot,s.spotShadowMap[O]=kt,E++}O++}else if(q.isRectAreaLight){let vt=e.get(q);vt.color.copy(Mt).multiplyScalar(Et),vt.halfWidth.set(q.width*.5,0,0),vt.halfHeight.set(0,q.height*.5,0),s.rectArea[D]=vt,D++}else if(q.isPointLight){let vt=e.get(q);if(vt.color.copy(q.color).multiplyScalar(q.intensity),vt.distance=q.distance,vt.decay=q.decay,q.castShadow){let It=q.shadow,Ot=n.get(q);Ot.shadowIntensity=It.intensity,Ot.shadowBias=It.bias,Ot.shadowNormalBias=It.normalBias,Ot.shadowRadius=It.radius,Ot.shadowMapSize=It.mapSize,Ot.shadowCameraNear=It.camera.near,Ot.shadowCameraFar=It.camera.far,s.pointShadow[T]=Ot,s.pointShadowMap[T]=kt,s.pointShadowMatrix[T]=q.shadow.matrix,W++}s.point[T]=vt,T++}else if(q.isHemisphereLight){let vt=e.get(q);vt.skyColor.copy(q.color).multiplyScalar(Et),vt.groundColor.copy(q.groundColor).multiplyScalar(Et),s.hemi[I]=vt,I++}}if(D>0)if(t.has("OES_texture_float_linear")===!0)s.rectAreaLTC1=_.LTC_FLOAT_1,s.rectAreaLTC2=_.LTC_FLOAT_2;else s.rectAreaLTC1=_.LTC_HALF_1,s.rectAreaLTC2=_.LTC_HALF_2;s.ambient[0]=x,s.ambient[1]=y,s.ambient[2]=v;let Q=s.hash;if(Q.sunLength!==S||Q.directionalLength!==b||Q.pointLength!==T||Q.spotLength!==O||Q.rectAreaLength!==D||Q.hemiLength!==I||Q.numSunShadows!==A||Q.numDirectionalShadows!==k||Q.numPointShadows!==W||Q.numSpotShadows!==E||Q.numSpotMaps!==N||Q.numLightProbes!==at)s.sun.length=S,s.directional.length=b,s.spot.length=O,s.rectArea.length=D,s.point.length=T,s.hemi.length=I,s.sunShadow.length=A,s.sunShadowMap.length=A,s.sunShadowMatrix.length=L,s.sunShadowCascade.length=L,s.directionalShadow.length=k,s.directionalShadowMap.length=k,s.directionalShadowMatrix.length=k,s.pointShadow.length=W,s.pointShadowMap.length=W,s.pointShadowMatrix.length=W,s.spotShadow.length=E,s.spotShadowMap.length=E,s.spotLightMatrix.length=E+N-Y,s.spotLightMap.length=N,s.numSpotLightShadowsWithMaps=Y,s.numLightProbes=at,Q.sunLength=S,Q.directionalLength=b,Q.pointLength=T,Q.spotLength=O,Q.rectAreaLength=D,Q.hemiLength=I,Q.numSunShadows=A,Q.numDirectionalShadows=k,Q.numPointShadows=W,Q.numSpotShadows=E,Q.numSpotMaps=N,Q.numLightProbes=at,s.version=D0++}function p(g,x){let y=0,v=0,S=0,A=0,L=0,b=0,T=x.matrixWorldInverse;for(let O=0,D=g.length;O<D;O++){let I=g[O];if(I.isSunLight){let k=s.sun[y];k.direction.setFromMatrixPosition(I.matrixWorld),k.direction.transformDirection(T),y++}else if(I.isDirectionalLight){let k=s.directional[v];k.direction.setFromMatrixPosition(I.matrixWorld),r.setFromMatrixPosition(I.target.matrixWorld),k.direction.sub(r),k.direction.transformDirection(T),v++}else if(I.isSpotLight){let k=s.spot[A];k.position.setFromMatrixPosition(I.matrixWorld),k.position.applyMatrix4(T),k.direction.setFromMatrixPosition(I.matrixWorld),r.setFromMatrixPosition(I.target.matrixWorld),k.direction.sub(r),k.direction.transformDirection(T),A++}else if(I.isRectAreaLight){let k=s.rectArea[L];k.position.setFromMatrixPosition(I.matrixWorld),k.position.applyMatrix4(T),c.identity(),o.copy(I.matrixWorld),o.premultiply(T),c.extractRotation(o),k.halfWidth.set(I.width*.5,0,0),k.halfHeight.set(0,I.height*.5,0),k.halfWidth.applyMatrix4(c),k.halfHeight.applyMatrix4(c),L++}else if(I.isPointLight){let k=s.point[S];k.position.setFromMatrixPosition(I.matrixWorld),k.position.applyMatrix4(T),S++}else if(I.isHemisphereLight){let k=s.hemi[b];k.direction.setFromMatrixPosition(I.matrixWorld),k.direction.transformDirection(T),b++}}}return{setup:d,setupView:p,state:s}}function rd(t){let e=new F0(t),n=[],s=[],r=[];function o(y){x.camera=y,n.length=0,s.length=0,r.length=0}function c(y){if(y.isLightProbeGrid)r.push(y);else n.push(y)}function d(y){s.push(y)}function p(){e.setup(n),r.sort((y,v)=>y.priority-v.priority||y.id-v.id)}function g(y){e.setupView(n,y)}let x={lightsArray:n,shadowsArray:s,lightProbeGridArray:r,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:o,state:x,setupLights:p,setupLightsView:g,pushLight:c,pushShadow:d}}function O0(t){let e=new WeakMap;function n(r,o=0){let c=e.get(r),d;if(c===void 0)d=new rd(t),e.set(r,[d]);else if(o>=c.length)d=new rd(t),c.push(d);else d=c[o];return d}function s(){e=new WeakMap}return{get:n,dispose:s}}var B0=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,z0=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,G0=[new i(1,0,0),new i(-1,0,0),new i(0,1,0),new i(0,-1,0),new i(0,0,1),new i(0,0,-1)],k0=[new i(0,-1,0),new i(0,-1,0),new i(0,0,1),new i(0,0,-1),new i(0,-1,0),new i(0,-1,0)],ad=new u,yr=new i,bc=new i;function H0(t,e,n){let s=new dt,r=new a,o=new a,c=new B,d=new Wl,p=new Vl,g={},x=n.maxTextureSize,y={[hn]:Ze,[Ze]:hn,[P]:P},v=new me({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new a},radius:{value:4}},vertexShader:B0,fragmentShader:z0}),S=v.clone();S.defines.HORIZONTAL_PASS=1;let A=new h;A.setAttribute("position",new m(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let L=new l(A,v),b=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=jr;let T=this.type;this.render=function(W,E,N){if(b.enabled===!1)return;if(b.autoUpdate===!1&&b.needsUpdate===!1)return;if(W.length===0)return;if(this.type===$l)Ce("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=jr;let Y=t.getRenderTarget(),at=t.getActiveCubeFace(),Q=t.getActiveMipmapLevel(),gt=t.state;if(gt.setBlending(ts),gt.buffers.depth.getReversed()===!0)gt.buffers.color.setClear(0,0,0,0);else gt.buffers.color.setClear(1,1,1,1);gt.buffers.depth.setTest(!0),gt.setScissorTest(!1);let Nt=T!==this.type;if(Nt)E.traverse(function(q){if(q.material)if(Array.isArray(q.material))q.material.forEach((Mt)=>Mt.needsUpdate=!0);else q.material.needsUpdate=!0});for(let q=0,Mt=W.length;q<Mt;q++){let Et=W[q],pt=Et.shadow;if(pt===void 0){Ce("WebGLShadowMap:",Et,"has no shadow.");continue}if(pt.autoUpdate===!1&&pt.needsUpdate===!1)continue;r.copy(pt.mapSize);let kt=pt.getFrameExtents();if(r.multiply(kt),o.copy(pt.mapSize),r.x>x||r.y>x){if(r.x>x)o.x=Math.floor(x/kt.x),r.x=o.x*kt.x,pt.mapSize.x=o.x;if(r.y>x)o.y=Math.floor(x/kt.y),r.y=o.y*kt.y,pt.mapSize.y=o.y}let vt=t.state.buffers.depth.getReversed();if(pt.camera._reversedDepth=vt,pt.map===null||Nt===!0){if(pt.map!==null){if(pt.map.depthTexture!==null)pt.map.depthTexture.dispose(),pt.map.depthTexture=null;pt.map.dispose()}if(this.type===Is){if(Et.isPointLight){Ce("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}pt.map=new et(r.x,r.y,{format:ls,type:Pt,minFilter:ie,magFilter:ie,generateMipmaps:!1}),pt.map.texture.name=Et.name+".shadowMap",pt.map.depthTexture=new Oi(r.x,r.y,Si),pt.map.depthTexture.name=Et.name+".shadowMapDepth",pt.map.depthTexture.format=Ls,pt.map.depthTexture.compareFunction=null,pt.map.depthTexture.minFilter=Zt,pt.map.depthTexture.magFilter=Zt}else{if(Et.isPointLight)pt.map=new Va(r.x),pt.map.depthTexture=new Da(r.x,Di);else pt.map=new et(r.x,r.y),pt.map.depthTexture=new Oi(r.x,r.y,Di);if(pt.map.depthTexture.name=Et.name+".shadowMap",pt.map.depthTexture.format=Ls,this.type===jr)pt.map.depthTexture.compareFunction=vt?bl:Ml,pt.map.depthTexture.minFilter=ie,pt.map.depthTexture.magFilter=ie;else pt.map.depthTexture.compareFunction=null,pt.map.depthTexture.minFilter=Zt,pt.map.depthTexture.magFilter=Zt}pt.camera.updateProjectionMatrix()}if(pt.map.isWebGLCubeRenderTarget!==!0&&(pt.map.width!==r.x||pt.map.height!==r.y))pt.map.setSize(r.x,r.y);let It=pt.map.isWebGLCubeRenderTarget?6:pt.getViewportCount();if(Et.isPointLight!==!0)pt.updateMatrices(Et,N);let Ot=(pt.camera.layers.mask&4294967294)!==0?pt.camera.layers:N.layers;for(let de=0;de<It;de++){let wt=pt.getCamera(de);if(Et.isPointLight){let{camera:zt,matrix:ge}=pt,De=Et.distance||zt.far;if(De!==zt.far)zt.far=De,zt.updateProjectionMatrix();yr.setFromMatrixPosition(Et.matrixWorld),zt.position.copy(yr),bc.copy(zt.position),bc.add(G0[de]),zt.up.copy(k0[de]),zt.lookAt(bc),zt.updateMatrixWorld(),ge.makeTranslation(-yr.x,-yr.y,-yr.z),ad.multiplyMatrices(zt.projectionMatrix,zt.matrixWorldInverse),pt._frustum.setFromProjectionMatrix(ad,zt.coordinateSystem,zt.reversedDepth)}if(pt.map.isWebGLCubeRenderTarget)t.setRenderTarget(pt.map,de),t.clear();else{if(de===0)t.setRenderTarget(pt.map),t.clear();let zt=pt.getViewport(de);c.set(o.x*zt.x,o.y*zt.y,o.x*zt.z,o.y*zt.w),gt.viewport(c)}s=pt.getFrustum(de),I(E,N,wt,Et,Ot,this.type)}if(pt.isPointLightShadow!==!0&&this.type===Is)O(pt,N);pt.needsUpdate=!1}T=this.type,b.needsUpdate=!1,t.setRenderTarget(Y,at,Q)};function O(W,E){let N=e.update(L);if(v.defines.VSM_SAMPLES!==W.blurSamples)v.defines.VSM_SAMPLES=W.blurSamples,S.defines.VSM_SAMPLES=W.blurSamples,v.needsUpdate=!0,S.needsUpdate=!0;if(W.mapPass===null)W.mapPass=new et(r.x,r.y,{format:ls,type:Pt});else if(W.mapPass.width!==W.map.width||W.mapPass.height!==W.map.height)W.mapPass.setSize(W.map.width,W.map.height);v.uniforms.shadow_pass.value=W.map.depthTexture,v.uniforms.resolution.value.set(W.map.width,W.map.height),v.uniforms.radius.value=W.radius,t.setRenderTarget(W.mapPass),t.clear(),t.renderBufferDirect(E,null,N,v,L,null),S.uniforms.shadow_pass.value=W.mapPass.texture,S.uniforms.resolution.value.set(W.map.width,W.map.height),S.uniforms.radius.value=W.radius,t.setRenderTarget(W.map),t.clear(),t.renderBufferDirect(E,null,N,S,L,null)}function D(W,E,N,Y){let at=null,Q=N.isPointLight===!0?W.customDistanceMaterial:W.customDepthMaterial;if(Q!==void 0)at=Q;else if(at=N.isPointLight===!0?p:d,t.localClippingEnabled&&E.clipShadows===!0&&Array.isArray(E.clippingPlanes)&&E.clippingPlanes.length!==0||E.displacementMap&&E.displacementScale!==0||E.alphaMap&&E.alphaTest>0||E.map&&E.alphaTest>0||E.alphaToCoverage===!0){let gt=at.uuid,Nt=E.uuid,q=g[gt];if(q===void 0)q={},g[gt]=q;let Mt=q[Nt];if(Mt===void 0)Mt=at.clone(),q[Nt]=Mt,E.addEventListener("dispose",k);at=Mt}if(at.visible=E.visible,at.wireframe=E.wireframe,Y===Is)at.side=E.shadowSide!==null?E.shadowSide:E.side;else at.side=E.shadowSide!==null?E.shadowSide:y[E.side];if(at.alphaMap=E.alphaMap,at.alphaTest=E.alphaToCoverage===!0?.5:E.alphaTest,at.map=E.map,at.clipShadows=E.clipShadows,at.clippingPlanes=E.clippingPlanes,at.clipIntersection=E.clipIntersection,at.displacementMap=E.displacementMap,at.displacementScale=E.displacementScale,at.displacementBias=E.displacementBias,at.wireframeLinewidth=E.wireframeLinewidth,at.linewidth=E.linewidth,N.isPointLight===!0&&at.isMeshDistanceMaterial===!0){let gt=t.properties.get(at);gt.light=N}return at}function I(W,E,N,Y,at,Q){if(W.visible===!1)return;if(W.layers.test(at)&&(W.isMesh||W.isLine||W.isPoints)){if((W.castShadow||W.receiveShadow&&Q===Is)&&(!W.frustumCulled||W.intersectsFrustum(s))){W.modelViewMatrix.multiplyMatrices(N.matrixWorldInverse,W.matrixWorld);let q=e.update(W),Mt=W.material;if(Array.isArray(Mt)){let Et=q.groups;for(let pt=0,kt=Et.length;pt<kt;pt++){let vt=Et[pt],It=Mt[vt.materialIndex];if(It&&It.visible){let Ot=D(W,It,Y,Q);W.onBeforeShadow(t,W,E,N,q,Ot,vt),t.renderBufferDirect(N,null,q,Ot,W,vt),W.onAfterShadow(t,W,E,N,q,Ot,vt)}}}else if(Mt.visible){let Et=D(W,Mt,Y,Q);W.onBeforeShadow(t,W,E,N,q,Et,null),t.renderBufferDirect(N,null,q,Et,W,null),W.onAfterShadow(t,W,E,N,q,Et,null)}}}let Nt=W.children;for(let q=0,Mt=Nt.length;q<Mt;q++)I(Nt[q],E,N,Y,at,Q)}function k(W){W.target.removeEventListener("dispose",k);for(let N in g){let Y=g[N],at=W.target.uuid;if(at in Y)Y[at].dispose(),delete Y[at]}}}function W0(t,e){function n(){let J=!1,At=new B,St=null,Gt=new B(0,0,0,0);return{setMask:function(Xt){if(St!==Xt&&!J)t.colorMask(Xt,Xt,Xt,Xt),St=Xt},setLocked:function(Xt){J=Xt},setClear:function(Xt,te,Le,Ie,se){if(se===!0)Xt*=Ie,te*=Ie,Le*=Ie;if(At.set(Xt,te,Le,Ie),Gt.equals(At)===!1)t.clearColor(Xt,te,Le,Ie),Gt.copy(At)},reset:function(){J=!1,St=null,Gt.set(-1,0,0,0)}}}function s(){let J=!1,At=!1,St=null,Gt=null,Xt=null;return{setReversed:function(te){if(At!==te){let Le=e.get("EXT_clip_control");if(te)Le.clipControlEXT(Le.LOWER_LEFT_EXT,Le.ZERO_TO_ONE_EXT);else Le.clipControlEXT(Le.LOWER_LEFT_EXT,Le.NEGATIVE_ONE_TO_ONE_EXT);At=te;let Ie=Xt;Xt=null,this.setClear(Ie)}},getReversed:function(){return At},setTest:function(te){if(te)le(t.DEPTH_TEST);else an(t.DEPTH_TEST)},setMask:function(te){if(St!==te&&!J)t.depthMask(te),St=te},setFunc:function(te){if(At)te=Su[te];if(Gt!==te){switch(te){case Qh:t.depthFunc(t.NEVER);break;case jh:t.depthFunc(t.ALWAYS);break;case tu:t.depthFunc(t.LESS);break;case da:t.depthFunc(t.LEQUAL);break;case Kl:t.depthFunc(t.EQUAL);break;case eu:t.depthFunc(t.GEQUAL);break;case nu:t.depthFunc(t.GREATER);break;case iu:t.depthFunc(t.NOTEQUAL);break;default:t.depthFunc(t.LEQUAL)}Gt=te}},setLocked:function(te){J=te},setClear:function(te){if(Xt!==te){if(Xt=te,At)te=1-te;t.clearDepth(te)}},reset:function(){J=!1,St=null,Gt=null,Xt=null,At=!1}}}function r(){let J=!1,At=null,St=null,Gt=null,Xt=null,te=null,Le=null,Ie=null,se=null;return{setTest:function(Oe){if(!J)if(Oe)le(t.STENCIL_TEST);else an(t.STENCIL_TEST)},setMask:function(Oe){if(At!==Oe&&!J)t.stencilMask(Oe),At=Oe},setFunc:function(Oe,Ke,ae){if(St!==Oe||Gt!==Ke||Xt!==ae)t.stencilFunc(Oe,Ke,ae),St=Oe,Gt=Ke,Xt=ae},setOp:function(Oe,Ke,ae){if(te!==Oe||Le!==Ke||Ie!==ae)t.stencilOp(Oe,Ke,ae),te=Oe,Le=Ke,Ie=ae},setLocked:function(Oe){J=Oe},setClear:function(Oe){if(se!==Oe)t.clearStencil(Oe),se=Oe},reset:function(){J=!1,At=null,St=null,Gt=null,Xt=null,te=null,Le=null,Ie=null,se=null}}}let o=new n,c=new s,d=new r,p={},g=new WeakMap,x={},y={},v={},S=new WeakMap,A=[],L=null,b=!1,T=null,O=null,D=null,I=null,k=null,W=null,E=null,N=new f(0,0,0),Y=0,at=!1,Q=null,gt=null,Nt=null,q=null,Mt=null,Et=t.getParameter(t.MAX_COMBINED_TEXTURE_IMAGE_UNITS),pt=!1,kt=0,vt=t.getParameter(t.VERSION);if(vt.indexOf("WebGL")!==-1)kt=parseFloat(/^WebGL (\d)/.exec(vt)[1]),pt=kt>=1;else if(vt.indexOf("OpenGL ES")!==-1)kt=parseFloat(/^OpenGL ES (\d)/.exec(vt)[1]),pt=kt>=2;let It=null,Ot={},de=t.getParameter(t.SCISSOR_BOX),wt=t.getParameter(t.VIEWPORT),zt=new B().fromArray(de),ge=new B().fromArray(wt);function De(J,At,St,Gt){let Xt=new Uint8Array(4),te=t.createTexture();t.bindTexture(J,te),t.texParameteri(J,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(J,t.TEXTURE_MAG_FILTER,t.NEAREST);for(let Le=0;Le<St;Le++)if(J===t.TEXTURE_3D||J===t.TEXTURE_2D_ARRAY)t.texImage3D(At,0,t.RGBA,1,1,Gt,0,t.RGBA,t.UNSIGNED_BYTE,Xt);else t.texImage2D(At+Le,0,t.RGBA,1,1,0,t.RGBA,t.UNSIGNED_BYTE,Xt);return te}let Ue={};Ue[t.TEXTURE_2D]=De(t.TEXTURE_2D,t.TEXTURE_2D,1),Ue[t.TEXTURE_CUBE_MAP]=De(t.TEXTURE_CUBE_MAP,t.TEXTURE_CUBE_MAP_POSITIVE_X,6),Ue[t.TEXTURE_2D_ARRAY]=De(t.TEXTURE_2D_ARRAY,t.TEXTURE_2D_ARRAY,1,1),Ue[t.TEXTURE_3D]=De(t.TEXTURE_3D,t.TEXTURE_3D,1,1),o.setClear(0,0,0,1),c.setClear(1),d.setClear(0),le(t.DEPTH_TEST),c.setFunc(da),ue(!1),ze(No),le(t.CULL_FACE),Yt(ts);function le(J){if(x[J]!==!0)t.enable(J),x[J]=!0}function an(J){if(x[J]!==!1)t.disable(J),x[J]=!1}function Qe(J,At){if(v[J]!==At){if(t.bindFramebuffer(J,At),v[J]=At,J===t.DRAW_FRAMEBUFFER)v[t.FRAMEBUFFER]=At;if(J===t.FRAMEBUFFER)v[t.DRAW_FRAMEBUFFER]=At;return!0}return!1}function We(J,At){let St=A,Gt=!1;if(J){if(St=S.get(At),St===void 0)St=[],S.set(At,St);let Xt=J.textures;if(St.length!==Xt.length||St[0]!==t.COLOR_ATTACHMENT0){for(let te=0,Le=Xt.length;te<Le;te++)St[te]=t.COLOR_ATTACHMENT0+te;St.length=Xt.length,Gt=!0}}else if(St[0]!==t.BACK)St[0]=t.BACK,Gt=!0;if(Gt)t.drawBuffers(St)}function rn(J){if(L!==J)return t.useProgram(J),L=J,!0;return!1}let Dt={[lr]:t.FUNC_ADD,[Fh]:t.FUNC_SUBTRACT,[Oh]:t.FUNC_REVERSE_SUBTRACT};Dt[Bh]=t.MIN,Dt[zh]=t.MAX;let Wt={[Gh]:t.ZERO,[Gr]:t.ONE,[kh]:t.SRC_COLOR,[Zr]:t.SRC_ALPHA,[Yh]:t.SRC_ALPHA_SATURATE,[Xh]:t.DST_COLOR,[Wh]:t.DST_ALPHA,[Hh]:t.ONE_MINUS_SRC_COLOR,[cr]:t.ONE_MINUS_SRC_ALPHA,[qh]:t.ONE_MINUS_DST_COLOR,[Vh]:t.ONE_MINUS_DST_ALPHA,[Zh]:t.CONSTANT_COLOR,[Jh]:t.ONE_MINUS_CONSTANT_COLOR,[$h]:t.CONSTANT_ALPHA,[Kh]:t.ONE_MINUS_CONSTANT_ALPHA};function Yt(J,At,St,Gt,Xt,te,Le,Ie,se,Oe){if(J===ts){if(b===!0)an(t.BLEND),b=!1;return}if(b===!1)le(t.BLEND),b=!0;if(J!==ki){if(J!==T||Oe!==at){if(O!==lr||k!==lr)t.blendEquation(t.FUNC_ADD),O=lr,k=lr;if(Oe)switch(J){case js:t.blendFuncSeparate(t.ONE,t.ONE_MINUS_SRC_ALPHA,t.ONE,t.ONE_MINUS_SRC_ALPHA);break;case ar:t.blendFunc(t.ONE,t.ONE);break;case Do:t.blendFuncSeparate(t.ZERO,t.ONE_MINUS_SRC_COLOR,t.ZERO,t.ONE);break;case Uo:t.blendFuncSeparate(t.DST_COLOR,t.ONE_MINUS_SRC_ALPHA,t.ZERO,t.ONE);break;default:Ve("WebGLState: Invalid blending: ",J);break}else switch(J){case js:t.blendFuncSeparate(t.SRC_ALPHA,t.ONE_MINUS_SRC_ALPHA,t.ONE,t.ONE_MINUS_SRC_ALPHA);break;case ar:t.blendFuncSeparate(t.SRC_ALPHA,t.ONE,t.ONE,t.ONE);break;case Do:Ve("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Uo:Ve("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:Ve("WebGLState: Invalid blending: ",J);break}D=null,I=null,W=null,E=null,N.set(0,0,0),Y=0,T=J,at=Oe}return}if(Xt=Xt||At,te=te||St,Le=Le||Gt,At!==O||Xt!==k)t.blendEquationSeparate(Dt[At],Dt[Xt]),O=At,k=Xt;if(St!==D||Gt!==I||te!==W||Le!==E)t.blendFuncSeparate(Wt[St],Wt[Gt],Wt[te],Wt[Le]),D=St,I=Gt,W=te,E=Le;if(Ie.equals(N)===!1||se!==Y)t.blendColor(Ie.r,Ie.g,Ie.b,se),N.copy(Ie),Y=se;T=J,at=!1}function fe(J,At){J.side===P?an(t.CULL_FACE):le(t.CULL_FACE);let St=J.side===Ze;if(At)St=!St;ue(St),J.blending===js&&J.transparent===!1?Yt(ts):Yt(J.blending,J.blendEquation,J.blendSrc,J.blendDst,J.blendEquationAlpha,J.blendSrcAlpha,J.blendDstAlpha,J.blendColor,J.blendAlpha,J.premultipliedAlpha),c.setFunc(J.depthFunc),c.setTest(J.depthTest),c.setMask(J.depthWrite),o.setMask(J.colorWrite);let Gt=J.stencilWrite;if(d.setTest(Gt),Gt)d.setMask(J.stencilWriteMask),d.setFunc(J.stencilFunc,J.stencilRef,J.stencilFuncMask),d.setOp(J.stencilFail,J.stencilZFail,J.stencilZPass);je(J.polygonOffset,J.polygonOffsetFactor,J.polygonOffsetUnits),J.alphaToCoverage===!0?le(t.SAMPLE_ALPHA_TO_COVERAGE):an(t.SAMPLE_ALPHA_TO_COVERAGE)}function ue(J){if(Q!==J){if(J)t.frontFace(t.CW);else t.frontFace(t.CCW);Q=J}}function ze(J){if(J!==Dh){if(le(t.CULL_FACE),J!==gt)if(J===No)t.cullFace(t.BACK);else if(J===Uh)t.cullFace(t.FRONT);else t.cullFace(t.FRONT_AND_BACK)}else an(t.CULL_FACE);gt=J}function Pe(J){if(J!==Nt){if(pt)t.lineWidth(J);Nt=J}}function je(J,At,St){if(J){if(le(t.POLYGON_OFFSET_FILL),q!==At||Mt!==St){if(q=At,Mt=St,c.getReversed())At=-At,St=-St;t.polygonOffset(At,St)}}else an(t.POLYGON_OFFSET_FILL)}function tn(J){if(J)le(t.SCISSOR_TEST);else an(t.SCISSOR_TEST)}function ln(J){if(J===void 0)J=t.TEXTURE0+Et-1;if(It!==J)t.activeTexture(J),It=J}function st(J,At,St){if(St===void 0)if(It===null)St=t.TEXTURE0+Et-1;else St=It;let Gt=Ot[St];if(Gt===void 0)Gt={type:void 0,texture:void 0},Ot[St]=Gt;if(Gt.type!==J||Gt.texture!==At){if(It!==St)t.activeTexture(St),It=St;t.bindTexture(J,At||Ue[J]),Gt.type=J,Gt.texture=At}}function En(){let J=Ot[It];if(J!==void 0&&J.type!==void 0)t.bindTexture(J.type,null),J.type=void 0,J.texture=void 0}function $e(){try{t.compressedTexImage2D(...arguments)}catch(J){Ve("WebGLState:",J)}}function Sn(){try{t.compressedTexImage3D(...arguments)}catch(J){Ve("WebGLState:",J)}}function ee(){try{t.texSubImage2D(...arguments)}catch(J){Ve("WebGLState:",J)}}function un(){try{t.texSubImage3D(...arguments)}catch(J){Ve("WebGLState:",J)}}function Ge(){try{t.compressedTexSubImage2D(...arguments)}catch(J){Ve("WebGLState:",J)}}function qe(){try{t.compressedTexSubImage3D(...arguments)}catch(J){Ve("WebGLState:",J)}}function An(){try{t.texStorage2D(...arguments)}catch(J){Ve("WebGLState:",J)}}function G(){try{t.texStorage3D(...arguments)}catch(J){Ve("WebGLState:",J)}}function R(){try{t.texImage2D(...arguments)}catch(J){Ve("WebGLState:",J)}}function lt(){try{t.texImage3D(...arguments)}catch(J){Ve("WebGLState:",J)}}function Ft(J){if(y[J]!==void 0)return y[J];else return t.getParameter(J)}function Ut(J,At){if(y[J]!==At)t.pixelStorei(J,At),y[J]=At}function qt(J){if(zt.equals(J)===!1)t.scissor(J.x,J.y,J.z,J.w),zt.copy(J)}function Qt(J){if(ge.equals(J)===!1)t.viewport(J.x,J.y,J.z,J.w),ge.copy(J)}function xt(J,At){let St=g.get(At);if(St===void 0)St=new WeakMap,g.set(At,St);let Gt=St.get(J);if(Gt===void 0)Gt=t.getUniformBlockIndex(At,J.name),t.uniformBlockBinding(At,Gt,Gt),St.set(J,Gt)}function Rt(J,At,St){let Xt=g.get(At).get(J);if(p[Xt]!==St)t.bindBufferBase(t.UNIFORM_BUFFER,Xt,St),p[Xt]=St}function Jt(){t.disable(t.BLEND),t.disable(t.CULL_FACE),t.disable(t.DEPTH_TEST),t.disable(t.POLYGON_OFFSET_FILL),t.disable(t.SCISSOR_TEST),t.disable(t.STENCIL_TEST),t.disable(t.SAMPLE_ALPHA_TO_COVERAGE),t.blendEquation(t.FUNC_ADD),t.blendFunc(t.ONE,t.ZERO),t.blendFuncSeparate(t.ONE,t.ZERO,t.ONE,t.ZERO),t.blendColor(0,0,0,0),t.colorMask(!0,!0,!0,!0),t.clearColor(0,0,0,0),t.depthMask(!0),t.depthFunc(t.LESS),c.setReversed(!1),t.clearDepth(1),t.stencilMask(4294967295),t.stencilFunc(t.ALWAYS,0,4294967295),t.stencilOp(t.KEEP,t.KEEP,t.KEEP),t.clearStencil(0),t.cullFace(t.BACK),t.frontFace(t.CCW),t.polygonOffset(0,0),t.activeTexture(t.TEXTURE0),t.bindFramebuffer(t.FRAMEBUFFER,null),t.bindFramebuffer(t.DRAW_FRAMEBUFFER,null),t.bindFramebuffer(t.READ_FRAMEBUFFER,null),t.useProgram(null),t.lineWidth(1),t.scissor(0,0,t.canvas.width,t.canvas.height),t.viewport(0,0,t.canvas.width,t.canvas.height),t.pixelStorei(t.PACK_ALIGNMENT,4),t.pixelStorei(t.UNPACK_ALIGNMENT,4),t.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,!1),t.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),t.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,t.BROWSER_DEFAULT_WEBGL),t.pixelStorei(t.PACK_ROW_LENGTH,0),t.pixelStorei(t.PACK_SKIP_PIXELS,0),t.pixelStorei(t.PACK_SKIP_ROWS,0),t.pixelStorei(t.UNPACK_ROW_LENGTH,0),t.pixelStorei(t.UNPACK_IMAGE_HEIGHT,0),t.pixelStorei(t.UNPACK_SKIP_PIXELS,0),t.pixelStorei(t.UNPACK_SKIP_ROWS,0),t.pixelStorei(t.UNPACK_SKIP_IMAGES,0),x={},y={},It=null,Ot={},v={},p={},S=new WeakMap,A=[],L=null,b=!1,T=null,O=null,D=null,I=null,k=null,W=null,E=null,N=new f(0,0,0),Y=0,at=!1,Q=null,gt=null,Nt=null,q=null,Mt=null,zt.set(0,0,t.canvas.width,t.canvas.height),ge.set(0,0,t.canvas.width,t.canvas.height),o.reset(),c.reset(),d.reset()}return{buffers:{color:o,depth:c,stencil:d},enable:le,disable:an,bindFramebuffer:Qe,drawBuffers:We,useProgram:rn,setBlending:Yt,setMaterial:fe,setFlipSided:ue,setCullFace:ze,setLineWidth:Pe,setPolygonOffset:je,setScissorTest:tn,activeTexture:ln,bindTexture:st,unbindTexture:En,compressedTexImage2D:$e,compressedTexImage3D:Sn,texImage2D:R,texImage3D:lt,pixelStorei:Ut,getParameter:Ft,updateUBOMapping:xt,uniformBlockBinding:Rt,texStorage2D:An,texStorage3D:G,texSubImage2D:ee,texSubImage3D:un,compressedTexSubImage2D:Ge,compressedTexSubImage3D:qe,scissor:qt,viewport:Qt,reset:Jt}}function V0(t,e,n,s,r,o,c){let d=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,p=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),g=new a,x=new WeakMap,y=new Set,v,S=new WeakMap,A=new Set,L=new FinalizationRegistry((G)=>A.delete(G)),b=!1;try{b=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch(G){}function T(G,R){return b?new OffscreenCanvas(G,R):ws("canvas")}function O(G,R,lt){let Ft=1,Ut=An(G);if(Ut.width>lt||Ut.height>lt)Ft=lt/Math.max(Ut.width,Ut.height);if(Ft<1)if(typeof HTMLImageElement<"u"&&G instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&G instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&G instanceof ImageBitmap||typeof VideoFrame<"u"&&G instanceof VideoFrame){let qt=Math.floor(Ft*Ut.width),Qt=Math.floor(Ft*Ut.height);if(v===void 0)v=T(qt,Qt);let xt=R?T(qt,Qt):v;return xt.width=qt,xt.height=Qt,xt.getContext("2d").drawImage(G,0,0,qt,Qt),Ce("WebGLRenderer: Texture has been resized from ("+Ut.width+"x"+Ut.height+") to ("+qt+"x"+Qt+")."),xt}else{if("data"in G)Ce("WebGLRenderer: Image in DataTexture is too big ("+Ut.width+"x"+Ut.height+").");return G}return G}function D(G){return G.generateMipmaps}function I(G){t.generateMipmap(G)}function k(G){if(G.isWebGLCubeRenderTarget)return t.TEXTURE_CUBE_MAP;if(G.isWebGL3DRenderTarget)return t.TEXTURE_3D;if(G.isWebGLArrayRenderTarget||G.isCompressedArrayTexture)return t.TEXTURE_2D_ARRAY;return t.TEXTURE_2D}function W(G,R,lt,Ft,Ut,qt=!1){if(G!==null){if(t[G]!==void 0)return t[G];Ce("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+G+"'")}let Qt;if(Ft){if(Qt=e.get("EXT_texture_norm16"),!Qt)Ce("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension")}let xt=R;if(R===t.RED){if(lt===t.FLOAT)xt=t.R32F;if(lt===t.HALF_FLOAT)xt=t.R16F;if(lt===t.UNSIGNED_BYTE)xt=t.R8;if(lt===t.UNSIGNED_SHORT&&Qt)xt=Qt.R16_EXT;if(lt===t.SHORT&&Qt)xt=Qt.R16_SNORM_EXT}if(R===t.RED_INTEGER){if(lt===t.UNSIGNED_BYTE)xt=t.R8UI;if(lt===t.UNSIGNED_SHORT)xt=t.R16UI;if(lt===t.UNSIGNED_INT)xt=t.R32UI;if(lt===t.BYTE)xt=t.R8I;if(lt===t.SHORT)xt=t.R16I;if(lt===t.INT)xt=t.R32I}if(R===t.RG){if(lt===t.FLOAT)xt=t.RG32F;if(lt===t.HALF_FLOAT)xt=t.RG16F;if(lt===t.UNSIGNED_BYTE)xt=t.RG8;if(lt===t.UNSIGNED_SHORT&&Qt)xt=Qt.RG16_EXT;if(lt===t.SHORT&&Qt)xt=Qt.RG16_SNORM_EXT}if(R===t.RG_INTEGER){if(lt===t.UNSIGNED_BYTE)xt=t.RG8UI;if(lt===t.UNSIGNED_SHORT)xt=t.RG16UI;if(lt===t.UNSIGNED_INT)xt=t.RG32UI;if(lt===t.BYTE)xt=t.RG8I;if(lt===t.SHORT)xt=t.RG16I;if(lt===t.INT)xt=t.RG32I}if(R===t.RGB_INTEGER){if(lt===t.UNSIGNED_BYTE)xt=t.RGB8UI;if(lt===t.UNSIGNED_SHORT)xt=t.RGB16UI;if(lt===t.UNSIGNED_INT)xt=t.RGB32UI;if(lt===t.BYTE)xt=t.RGB8I;if(lt===t.SHORT)xt=t.RGB16I;if(lt===t.INT)xt=t.RGB32I}if(R===t.RGBA_INTEGER){if(lt===t.UNSIGNED_BYTE)xt=t.RGBA8UI;if(lt===t.UNSIGNED_SHORT)xt=t.RGBA16UI;if(lt===t.UNSIGNED_INT)xt=t.RGBA32UI;if(lt===t.BYTE)xt=t.RGBA8I;if(lt===t.SHORT)xt=t.RGBA16I;if(lt===t.INT)xt=t.RGBA32I}if(R===t.RGB){if(lt===t.UNSIGNED_SHORT&&Qt)xt=Qt.RGB16_EXT;if(lt===t.SHORT&&Qt)xt=Qt.RGB16_SNORM_EXT;if(lt===t.UNSIGNED_INT_5_9_9_9_REV)xt=t.RGB9_E5;if(lt===t.UNSIGNED_INT_10F_11F_11F_REV)xt=t.R11F_G11F_B10F}if(R===t.RGBA){let Rt=qt?Sl:ne.getTransfer(Ut);if(lt===t.FLOAT)xt=t.RGBA32F;if(lt===t.HALF_FLOAT)xt=t.RGBA16F;if(lt===t.UNSIGNED_BYTE)xt=Rt===_n?t.SRGB8_ALPHA8:t.RGBA8;if(lt===t.UNSIGNED_SHORT&&Qt)xt=Qt.RGBA16_EXT;if(lt===t.SHORT&&Qt)xt=Qt.RGBA16_SNORM_EXT;if(lt===t.UNSIGNED_SHORT_4_4_4_4)xt=t.RGBA4;if(lt===t.UNSIGNED_SHORT_5_5_5_1)xt=t.RGB5_A1}if(xt===t.R16F||xt===t.R32F||xt===t.RG16F||xt===t.RG32F||xt===t.RGBA16F||xt===t.RGBA32F)e.get("EXT_color_buffer_float");return xt}function E(G,R){let lt;if(G){if(R===null||R===Di||R===es)lt=t.DEPTH24_STENCIL8;else if(R===Si)lt=t.DEPTH32F_STENCIL8;else if(R===er)lt=t.DEPTH24_STENCIL8,Ce("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")}else if(R===null||R===Di||R===es)lt=t.DEPTH_COMPONENT24;else if(R===Si)lt=t.DEPTH_COMPONENT32F;else if(R===er)lt=t.DEPTH_COMPONENT16;return lt}function N(G,R){if(D(G)===!0||G.isFramebufferTexture&&G.minFilter!==Zt&&G.minFilter!==ie)return Math.log2(Math.max(R.width,R.height))+1;else if(G.mipmaps.length>0)return G.mipmaps.length;else if(G.isCompressedTexture&&Array.isArray(G.image))return R.mipmaps.length;else return 1}function Y(G){let R=new WeakRef(G);s.get(G).__ref=R,A.add(R),L.register(G,R,R)}function at(G){let R=s.get(G).__ref;if(R===void 0)return;A.delete(R),L.unregister(R)}function Q(G){Nt(G.target)}function gt(G){q(G.target)}function Nt(G){if(G.removeEventListener("dispose",Q),at(G),Et(G),G.isVideoTexture)x.delete(G);if(G.isHTMLTexture)y.delete(G)}function q(G){G.removeEventListener("dispose",gt),at(G),kt(G)}function Mt(){for(let G of A){let R=G.deref();if(R===void 0)continue;if(R.isRenderTarget===!0)q(R);else Nt(R)}A.clear(),y.clear()}function Et(G){let R=s.get(G);if(R.__webglInit===void 0)return;let lt=G.source,Ft=S.get(lt);if(Ft){let Ut=Ft[R.__cacheKey];if(Ut.usedTimes--,Ut.usedTimes===0)pt(G);if(Object.keys(Ft).length===0)S.delete(lt)}s.remove(G)}function pt(G){let R=s.get(G);t.deleteTexture(R.__webglTexture);let lt=G.source,Ft=S.get(lt);delete Ft[R.__cacheKey],c.memory.textures--}function kt(G){let R=s.get(G);if(R.__depthDisposeCallback)R.__depthDisposeCallback();let lt=G.depthTexture;if(lt&&lt.renderTarget===G)Nt(lt);if(G.isWebGLCubeRenderTarget)for(let Ut=0;Ut<6;Ut++){if(Array.isArray(R.__webglFramebuffer[Ut]))for(let qt=0;qt<R.__webglFramebuffer[Ut].length;qt++)t.deleteFramebuffer(R.__webglFramebuffer[Ut][qt]);else t.deleteFramebuffer(R.__webglFramebuffer[Ut]);if(R.__webglDepthbuffer)t.deleteRenderbuffer(R.__webglDepthbuffer[Ut])}else{if(Array.isArray(R.__webglFramebuffer))for(let Ut=0;Ut<R.__webglFramebuffer.length;Ut++)t.deleteFramebuffer(R.__webglFramebuffer[Ut]);else t.deleteFramebuffer(R.__webglFramebuffer);if(R.__webglDepthbuffer)t.deleteRenderbuffer(R.__webglDepthbuffer);if(R.__webglMultisampledFramebuffer)t.deleteFramebuffer(R.__webglMultisampledFramebuffer);if(R.__webglColorRenderbuffer){for(let Ut=0;Ut<R.__webglColorRenderbuffer.length;Ut++)if(R.__webglColorRenderbuffer[Ut])t.deleteRenderbuffer(R.__webglColorRenderbuffer[Ut])}if(R.__webglDepthRenderbuffer)t.deleteRenderbuffer(R.__webglDepthRenderbuffer)}let Ft=G.textures;for(let Ut=0,qt=Ft.length;Ut<qt;Ut++){let Qt=s.get(Ft[Ut]);if(Qt.__webglTexture)t.deleteTexture(Qt.__webglTexture),c.memory.textures--;s.remove(Ft[Ut])}s.remove(G)}let vt=0;function It(){vt=0}function Ot(){return vt}function de(G){vt=G}function wt(){let G=vt;if(G>=r.maxTextures)Ce("WebGLTextures: Trying to use "+(G+1)+" texture units while this GPU supports only "+r.maxTextures);return vt+=1,G}function zt(G){let R=[];return R.push(G.wrapS),R.push(G.wrapT),R.push(G.wrapR||0),R.push(G.magFilter),R.push(G.minFilter),R.push(G.anisotropy),R.push(G.internalFormat),R.push(G.format),R.push(G.type),R.push(G.generateMipmaps),R.push(G.mipmapsAutoUpdate),R.push(G.premultiplyAlpha),R.push(G.flipY),R.push(G.unpackAlignment),R.push(G.colorSpace),R.join()}function ge(G,R){let lt=s.get(G);if(G.isVideoTexture)Ge(G);if(G.isRenderTargetTexture===!1&&G.isExternalTexture!==!0&&G.version>0&&lt.__version!==G.version){let Ft=G.image;if(Ft===null)Ce("WebGLRenderer: Texture marked for update but no image data found.");else if(Ft.complete===!1)Ce("WebGLRenderer: Texture marked for update but image is incomplete");else{fe(lt,G,R);return}}else if(G.isExternalTexture)lt.__webglTexture=G.sourceTexture?G.sourceTexture:null;n.bindTexture(t.TEXTURE_2D,lt.__webglTexture,t.TEXTURE0+R)}function De(G,R){let lt=s.get(G);if(G.isRenderTargetTexture===!1&&G.version>0&&lt.__version!==G.version){fe(lt,G,R);return}else if(G.isExternalTexture)lt.__webglTexture=G.sourceTexture?G.sourceTexture:null;n.bindTexture(t.TEXTURE_2D_ARRAY,lt.__webglTexture,t.TEXTURE0+R)}function Ue(G,R){let lt=s.get(G);if(G.isRenderTargetTexture===!1&&G.version>0&&lt.__version!==G.version){fe(lt,G,R);return}n.bindTexture(t.TEXTURE_3D,lt.__webglTexture,t.TEXTURE0+R)}function le(G,R){let lt=s.get(G);if(G.version>0&&lt.__version!==G.version){ue(lt,G,R);return}n.bindTexture(t.TEXTURE_CUBE_MAP,lt.__webglTexture,t.TEXTURE0+R)}let an={[Ee]:t.REPEAT,[mn]:t.CLAMP_TO_EDGE,[Jl]:t.MIRRORED_REPEAT},Qe={[Zt]:t.NEAREST,[ql]:t.NEAREST_MIPMAP_NEAREST,[$r]:t.NEAREST_MIPMAP_LINEAR,[ie]:t.LINEAR,[is]:t.LINEAR_MIPMAP_NEAREST,[Te]:t.LINEAR_MIPMAP_LINEAR},We={[fu]:t.NEVER,[Tl]:t.ALWAYS,[pu]:t.LESS,[Ml]:t.LEQUAL,[mu]:t.EQUAL,[bl]:t.GEQUAL,[gu]:t.GREATER,[_u]:t.NOTEQUAL};function rn(G,R){if(R.type===Si&&e.has("OES_texture_float_linear")===!1&&(R.magFilter===ie||R.magFilter===is||R.magFilter===$r||R.magFilter===Te||R.minFilter===ie||R.minFilter===is||R.minFilter===$r||R.minFilter===Te))Ce("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device.");if(t.texParameteri(G,t.TEXTURE_WRAP_S,an[R.wrapS]),t.texParameteri(G,t.TEXTURE_WRAP_T,an[R.wrapT]),G===t.TEXTURE_3D||G===t.TEXTURE_2D_ARRAY)t.texParameteri(G,t.TEXTURE_WRAP_R,an[R.wrapR]);if(t.texParameteri(G,t.TEXTURE_MAG_FILTER,Qe[R.magFilter]),t.texParameteri(G,t.TEXTURE_MIN_FILTER,Qe[R.minFilter]),R.compareFunction)t.texParameteri(G,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(G,t.TEXTURE_COMPARE_FUNC,We[R.compareFunction]);if(e.has("EXT_texture_filter_anisotropic")===!0){if(R.magFilter===Zt)return;if(R.minFilter!==$r&&R.minFilter!==Te)return;if(R.type===Si&&e.has("OES_texture_float_linear")===!1)return;if(R.anisotropy>1||s.get(R).__currentAnisotropy){let lt=e.get("EXT_texture_filter_anisotropic");t.texParameterf(G,lt.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(R.anisotropy,r.getMaxAnisotropy())),s.get(R).__currentAnisotropy=R.anisotropy}}}function Dt(G,R){let lt=!1;if(G.__webglInit===void 0)G.__webglInit=!0,R.addEventListener("dispose",Q),Y(R);let Ft=R.source,Ut=S.get(Ft);if(Ut===void 0)Ut={},S.set(Ft,Ut);let qt=zt(R);if(qt!==G.__cacheKey){if(Ut[qt]===void 0)Ut[qt]={texture:t.createTexture(),usedTimes:0},c.memory.textures++,lt=!0;Ut[qt].usedTimes++;let Qt=Ut[G.__cacheKey];if(Qt!==void 0){if(Ut[G.__cacheKey].usedTimes--,Qt.usedTimes===0)pt(R)}G.__cacheKey=qt,G.__webglTexture=Ut[qt].texture}return lt}function Wt(G,R,lt){return Math.floor(Math.floor(G/lt)/R)}function Yt(G,R,lt,Ft){let qt=G.updateRanges;if(qt.length===0)n.texSubImage2D(t.TEXTURE_2D,0,0,0,R.width,R.height,lt,Ft,R.data);else{qt.sort((J,At)=>J.start-At.start);let Qt=0;for(let J=1;J<qt.length;J++){let At=qt[Qt],St=qt[J],Gt=At.start+At.count,Xt=Wt(St.start,R.width,4),te=Wt(At.start,R.width,4);if(St.start<=Gt+1&&Xt===te&&Wt(St.start+St.count-1,R.width,4)===Xt)At.count=Math.max(At.count,St.start+St.count-At.start);else++Qt,qt[Qt]=St}qt.length=Qt+1;let xt=n.getParameter(t.UNPACK_ROW_LENGTH),Rt=n.getParameter(t.UNPACK_SKIP_PIXELS),Jt=n.getParameter(t.UNPACK_SKIP_ROWS);n.pixelStorei(t.UNPACK_ROW_LENGTH,R.width);for(let J=0,At=qt.length;J<At;J++){let St=qt[J],Gt=Math.floor(St.start/4),Xt=Math.ceil(St.count/4),te=Gt%R.width,Le=Math.floor(Gt/R.width),Ie=Xt,se=1;n.pixelStorei(t.UNPACK_SKIP_PIXELS,te),n.pixelStorei(t.UNPACK_SKIP_ROWS,Le),n.texSubImage2D(t.TEXTURE_2D,0,te,Le,Ie,1,lt,Ft,R.data)}G.clearUpdateRanges(),n.pixelStorei(t.UNPACK_ROW_LENGTH,xt),n.pixelStorei(t.UNPACK_SKIP_PIXELS,Rt),n.pixelStorei(t.UNPACK_SKIP_ROWS,Jt)}}function fe(G,R,lt){let Ft=t.TEXTURE_2D;if(R.isDataArrayTexture||R.isCompressedArrayTexture)Ft=t.TEXTURE_2D_ARRAY;if(R.isData3DTexture)Ft=t.TEXTURE_3D;let Ut=Dt(G,R),qt=R.source;n.bindTexture(Ft,G.__webglTexture,t.TEXTURE0+lt);let Qt=s.get(qt);if(qt.version!==Qt.__version||Ut===!0){if(n.activeTexture(t.TEXTURE0+lt),(typeof ImageBitmap<"u"&&R.image instanceof ImageBitmap)===!1){let se=ne.getPrimaries(ne.workingColorSpace),Oe=R.colorSpace===Ci?null:ne.getPrimaries(R.colorSpace),Ke=R.colorSpace===Ci||se===Oe?t.NONE:t.BROWSER_DEFAULT_WEBGL;n.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,R.flipY),n.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,R.premultiplyAlpha),n.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ke)}n.pixelStorei(t.UNPACK_ALIGNMENT,R.unpackAlignment);let Rt=O(R.image,!1,r.maxTextureSize);Rt=qe(R,Rt);let Jt=o.convert(R.format,R.colorSpace),J=o.convert(R.type),At=W(R.internalFormat,Jt,J,R.normalized,R.colorSpace,R.isVideoTexture);rn(Ft,R);let St,Gt=R.mipmaps,Xt=R.isVideoTexture!==!0,te=Qt.__version===void 0||Ut===!0,Le=qt.dataReady,Ie=N(R,Rt);if(R.isDepthTexture){if(At=E(R.format===Fi,R.type),te)if(Xt)n.texStorage2D(t.TEXTURE_2D,1,At,Rt.width,Rt.height);else n.texImage2D(t.TEXTURE_2D,0,At,Rt.width,Rt.height,0,Jt,J,null)}else if(R.isDataTexture)if(Gt.length>0){if(Xt&&te)n.texStorage2D(t.TEXTURE_2D,Ie,At,Gt[0].width,Gt[0].height);for(let se=0,Oe=Gt.length;se<Oe;se++)if(St=Gt[se],Xt){if(Le)n.texSubImage2D(t.TEXTURE_2D,se,0,0,St.width,St.height,Jt,J,St.data)}else n.texImage2D(t.TEXTURE_2D,se,At,St.width,St.height,0,Jt,J,St.data);R.generateMipmaps=!1}else if(Xt){if(te)n.texStorage2D(t.TEXTURE_2D,Ie,At,Rt.width,Rt.height);if(Le)Yt(R,Rt,Jt,J)}else n.texImage2D(t.TEXTURE_2D,0,At,Rt.width,Rt.height,0,Jt,J,Rt.data);else if(R.isCompressedTexture)if(R.isCompressedArrayTexture){if(Xt&&te)n.texStorage3D(t.TEXTURE_2D_ARRAY,Ie,At,Gt[0].width,Gt[0].height,Rt.depth);for(let se=0,Oe=Gt.length;se<Oe;se++)if(St=Gt[se],R.format!==ct)if(Jt!==null)if(Xt){if(Le)if(R.layerUpdates.size>0){let Ke=Sc(St.width,St.height,R.format,R.type);for(let ae of R.layerUpdates){let dn=St.data.subarray(ae*Ke/St.data.BYTES_PER_ELEMENT,(ae+1)*Ke/St.data.BYTES_PER_ELEMENT);n.compressedTexSubImage3D(t.TEXTURE_2D_ARRAY,se,0,0,ae,St.width,St.height,1,Jt,dn)}}else n.compressedTexSubImage3D(t.TEXTURE_2D_ARRAY,se,0,0,0,St.width,St.height,Rt.depth,Jt,St.data)}else n.compressedTexImage3D(t.TEXTURE_2D_ARRAY,se,At,St.width,St.height,Rt.depth,0,St.data,0,0);else Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else if(Xt){if(Le)n.texSubImage3D(t.TEXTURE_2D_ARRAY,se,0,0,0,St.width,St.height,Rt.depth,Jt,J,St.data)}else n.texImage3D(t.TEXTURE_2D_ARRAY,se,At,St.width,St.height,Rt.depth,0,Jt,J,St.data);if(R.layerUpdates.size>0)R.clearLayerUpdates()}else{if(Xt&&te)n.texStorage2D(t.TEXTURE_2D,Ie,At,Gt[0].width,Gt[0].height);for(let se=0,Oe=Gt.length;se<Oe;se++)if(St=Gt[se],R.format!==ct)if(Jt!==null)if(Xt){if(Le)n.compressedTexSubImage2D(t.TEXTURE_2D,se,0,0,St.width,St.height,Jt,St.data)}else n.compressedTexImage2D(t.TEXTURE_2D,se,At,St.width,St.height,0,St.data);else Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else if(Xt){if(Le)n.texSubImage2D(t.TEXTURE_2D,se,0,0,St.width,St.height,Jt,J,St.data)}else n.texImage2D(t.TEXTURE_2D,se,At,St.width,St.height,0,Jt,J,St.data)}else if(R.isDataArrayTexture)if(Xt){if(te)n.texStorage3D(t.TEXTURE_2D_ARRAY,Ie,At,Rt.width,Rt.height,Rt.depth);if(Le)if(R.layerUpdates.size>0){let se=Sc(Rt.width,Rt.height,R.format,R.type);for(let Oe of R.layerUpdates){let Ke=Rt.data.subarray(Oe*se/Rt.data.BYTES_PER_ELEMENT,(Oe+1)*se/Rt.data.BYTES_PER_ELEMENT);n.texSubImage3D(t.TEXTURE_2D_ARRAY,0,0,0,Oe,Rt.width,Rt.height,1,Jt,J,Ke)}R.clearLayerUpdates()}else n.texSubImage3D(t.TEXTURE_2D_ARRAY,0,0,0,0,Rt.width,Rt.height,Rt.depth,Jt,J,Rt.data)}else n.texImage3D(t.TEXTURE_2D_ARRAY,0,At,Rt.width,Rt.height,Rt.depth,0,Jt,J,Rt.data);else if(R.isData3DTexture)if(Xt){if(te)n.texStorage3D(t.TEXTURE_3D,Ie,At,Rt.width,Rt.height,Rt.depth);if(Le)n.texSubImage3D(t.TEXTURE_3D,0,0,0,0,Rt.width,Rt.height,Rt.depth,Jt,J,Rt.data)}else n.texImage3D(t.TEXTURE_3D,0,At,Rt.width,Rt.height,Rt.depth,0,Jt,J,Rt.data);else if(R.isFramebufferTexture){if(te)if(Xt)n.texStorage2D(t.TEXTURE_2D,Ie,At,Rt.width,Rt.height);else{let se=Rt.width,Oe=Rt.height;for(let Ke=0;Ke<Ie;Ke++)n.texImage2D(t.TEXTURE_2D,Ke,At,se,Oe,0,Jt,J,null),se>>=1,Oe>>=1}}else if(R.isHTMLTexture){if("texElementImage2D"in t){let se=t.canvas;if(!se.hasAttribute("layoutsubtree"))se.setAttribute("layoutsubtree","true");if(Rt.parentNode!==se){se.appendChild(Rt),y.add(R),se.onpaint=(Oe)=>{let Ke=Oe.changedElements;for(let ae of y)if(Ke.includes(ae.image))ae.needsUpdate=!0},se.requestPaint();return}if(t.texElementImage2D.length===3)t.texElementImage2D(t.TEXTURE_2D,t.RGBA8,Rt);else{let{RGBA:Ke,RGBA:ae,UNSIGNED_BYTE:dn}=t;t.texElementImage2D(t.TEXTURE_2D,0,Ke,ae,dn,Rt)}t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE)}}else if(Gt.length>0){if(Xt&&te){let se=An(Gt[0]);n.texStorage2D(t.TEXTURE_2D,Ie,At,se.width,se.height)}for(let se=0,Oe=Gt.length;se<Oe;se++)if(St=Gt[se],Xt){if(Le)n.texSubImage2D(t.TEXTURE_2D,se,0,0,Jt,J,St)}else n.texImage2D(t.TEXTURE_2D,se,At,Jt,J,St);R.generateMipmaps=!1}else if(Xt){if(te){let se=An(Rt);n.texStorage2D(t.TEXTURE_2D,Ie,At,se.width,se.height)}if(Le)n.texSubImage2D(t.TEXTURE_2D,0,0,0,Jt,J,Rt)}else n.texImage2D(t.TEXTURE_2D,0,At,Jt,J,Rt);if(D(R)&&R.mipmapsAutoUpdate===!0)I(Ft);if(Qt.__version=qt.version,R.onUpdate)R.onUpdate(R)}G.__version=R.version}function ue(G,R,lt){if(R.image.length!==6)return;let Ft=Dt(G,R),Ut=R.source;n.bindTexture(t.TEXTURE_CUBE_MAP,G.__webglTexture,t.TEXTURE0+lt);let qt=s.get(Ut);if(Ut.version!==qt.__version||Ft===!0){n.activeTexture(t.TEXTURE0+lt);let Qt=ne.getPrimaries(ne.workingColorSpace),xt=R.colorSpace===Ci?null:ne.getPrimaries(R.colorSpace),Rt=R.colorSpace===Ci||Qt===xt?t.NONE:t.BROWSER_DEFAULT_WEBGL;n.pixelStorei(t.UNPACK_FLIP_Y_WEBGL,R.flipY),n.pixelStorei(t.UNPACK_PREMULTIPLY_ALPHA_WEBGL,R.premultiplyAlpha),n.pixelStorei(t.UNPACK_ALIGNMENT,R.unpackAlignment),n.pixelStorei(t.UNPACK_COLORSPACE_CONVERSION_WEBGL,Rt);let Jt=R.isCompressedTexture||R.image[0].isCompressedTexture,J=R.image[0]&&R.image[0].isDataTexture,At=[];for(let ae=0;ae<6;ae++){if(!Jt&&!J)At[ae]=O(R.image[ae],!0,r.maxCubemapSize);else At[ae]=J?R.image[ae].image:R.image[ae];At[ae]=qe(R,At[ae])}let St=At[0],Gt=o.convert(R.format,R.colorSpace),Xt=o.convert(R.type),te=W(R.internalFormat,Gt,Xt,R.normalized,R.colorSpace),Le=R.isVideoTexture!==!0,Ie=qt.__version===void 0||Ft===!0,se=Ut.dataReady,Oe=N(R,St);rn(t.TEXTURE_CUBE_MAP,R);let Ke;if(R.isDepthTexture){if(te=E(R.format===Fi,R.type),Ie)if(Le)n.texStorage2D(t.TEXTURE_CUBE_MAP,1,te,St.width,St.height);else for(let ae=0;ae<6;ae++)n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,te,St.width,St.height,0,Gt,Xt,null)}else if(Jt){if(Le&&Ie)n.texStorage2D(t.TEXTURE_CUBE_MAP,Oe,te,St.width,St.height);for(let ae=0;ae<6;ae++){Ke=At[ae].mipmaps;for(let dn=0;dn<Ke.length;dn++){let Cn=Ke[dn];if(R.format!==ct)if(Gt!==null)if(Le){if(se)n.compressedTexSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn,0,0,Cn.width,Cn.height,Gt,Cn.data)}else n.compressedTexImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn,te,Cn.width,Cn.height,0,Cn.data);else Ce("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()");else if(Le){if(se)n.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn,0,0,Cn.width,Cn.height,Gt,Xt,Cn.data)}else n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn,te,Cn.width,Cn.height,0,Gt,Xt,Cn.data)}}}else{if(Ke=R.mipmaps,Le&&Ie){if(Ke.length>0)Oe++;let ae=An(At[0]);n.texStorage2D(t.TEXTURE_CUBE_MAP,Oe,te,ae.width,ae.height)}for(let ae=0;ae<6;ae++)if(J){if(Le){if(se)n.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,At[ae].width,At[ae].height,Gt,Xt,At[ae].data)}else n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,te,At[ae].width,At[ae].height,0,Gt,Xt,At[ae].data);for(let dn=0;dn<Ke.length;dn++){let di=Ke[dn].image[ae].image;if(Le){if(se)n.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn+1,0,0,di.width,di.height,Gt,Xt,di.data)}else n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn+1,te,di.width,di.height,0,Gt,Xt,di.data)}}else{if(Le){if(se)n.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,0,0,Gt,Xt,At[ae])}else n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,0,te,Gt,Xt,At[ae]);for(let dn=0;dn<Ke.length;dn++){let Cn=Ke[dn];if(Le){if(se)n.texSubImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn+1,0,0,Gt,Xt,Cn.image[ae])}else n.texImage2D(t.TEXTURE_CUBE_MAP_POSITIVE_X+ae,dn+1,te,Gt,Xt,Cn.image[ae])}}}if(D(R)&&R.mipmapsAutoUpdate===!0)I(t.TEXTURE_CUBE_MAP);if(qt.__version=Ut.version,R.onUpdate)R.onUpdate(R)}G.__version=R.version}function ze(G,R,lt,Ft,Ut,qt){let Qt=o.convert(lt.format,lt.colorSpace),xt=o.convert(lt.type),Rt=W(lt.internalFormat,Qt,xt,lt.normalized,lt.colorSpace),Jt=s.get(R),J=s.get(lt);if(J.__renderTarget=R,!Jt.__hasExternalTextures){let At=Math.max(1,R.width>>qt),St=Math.max(1,R.height>>qt);if(Ut===t.TEXTURE_3D||Ut===t.TEXTURE_2D_ARRAY)n.texImage3D(Ut,qt,Rt,At,St,R.depth,0,Qt,xt,null);else n.texImage2D(Ut,qt,Rt,At,St,0,Qt,xt,null)}if(n.bindFramebuffer(t.FRAMEBUFFER,G),un(R))d.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,Ft,Ut,J.__webglTexture,0,ee(R));else if(Ut===t.TEXTURE_2D||Ut>=t.TEXTURE_CUBE_MAP_POSITIVE_X&&Ut<=t.TEXTURE_CUBE_MAP_NEGATIVE_Z)t.framebufferTexture2D(t.FRAMEBUFFER,Ft,Ut,J.__webglTexture,qt);n.bindFramebuffer(t.FRAMEBUFFER,null)}function Pe(G,R,lt){if(t.bindRenderbuffer(t.RENDERBUFFER,G),R.depthBuffer){let Ft=R.depthTexture,Ut=Ft&&Ft.isDepthTexture?Ft.type:null,qt=E(R.stencilBuffer,Ut),Qt=R.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;if(un(R))d.renderbufferStorageMultisampleEXT(t.RENDERBUFFER,ee(R),qt,R.width,R.height);else if(lt)t.renderbufferStorageMultisample(t.RENDERBUFFER,ee(R),qt,R.width,R.height);else t.renderbufferStorage(t.RENDERBUFFER,qt,R.width,R.height);t.framebufferRenderbuffer(t.FRAMEBUFFER,Qt,t.RENDERBUFFER,G)}else{let Ft=R.textures;for(let Ut=0;Ut<Ft.length;Ut++){let qt=Ft[Ut],Qt=o.convert(qt.format,qt.colorSpace),xt=o.convert(qt.type),Rt=W(qt.internalFormat,Qt,xt,qt.normalized,qt.colorSpace);if(un(R))d.renderbufferStorageMultisampleEXT(t.RENDERBUFFER,ee(R),Rt,R.width,R.height);else if(lt)t.renderbufferStorageMultisample(t.RENDERBUFFER,ee(R),Rt,R.width,R.height);else t.renderbufferStorage(t.RENDERBUFFER,Rt,R.width,R.height)}}t.bindRenderbuffer(t.RENDERBUFFER,null)}function je(G,R,lt){let Ft=R.isWebGLCubeRenderTarget===!0;if(n.bindFramebuffer(t.FRAMEBUFFER,G),!(R.depthTexture&&R.depthTexture.isDepthTexture))throw Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let Ut=s.get(R.depthTexture);Ut.__renderTarget=R;let qt=Ft?R.depthTexture.image[0]:R.depthTexture.image;if(!Ut.__webglTexture||qt.width!==R.width||qt.height!==R.height)qt.width=R.width,qt.height=R.height,R.depthTexture.needsUpdate=!0;if(Ft)le(R.depthTexture,0);else ge(R.depthTexture,0);let Qt=Ut.__webglTexture,xt=ee(R),Rt=Ft?t.TEXTURE_CUBE_MAP_POSITIVE_X+lt:t.TEXTURE_2D,Jt=R.depthTexture.format===Fi?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;if(R.depthTexture.format===Ls)if(un(R))d.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,Jt,Rt,Qt,0,xt);else t.framebufferTexture2D(t.FRAMEBUFFER,Jt,Rt,Qt,0);else if(R.depthTexture.format===Fi)if(un(R))d.framebufferTexture2DMultisampleEXT(t.FRAMEBUFFER,Jt,Rt,Qt,0,xt);else t.framebufferTexture2D(t.FRAMEBUFFER,Jt,Rt,Qt,0);else throw Error("THREE.WebGLTextures: Unknown depthTexture format.")}function tn(G){let R=s.get(G),lt=G.isWebGLCubeRenderTarget===!0;if(R.__boundDepthTexture!==G.depthTexture){let Ft=G.depthTexture;if(R.__depthDisposeCallback)R.__depthDisposeCallback();if(Ft){let Ut=()=>{delete R.__boundDepthTexture,delete R.__depthDisposeCallback,Ft.removeEventListener("dispose",Ut)};Ft.addEventListener("dispose",Ut),R.__depthDisposeCallback=Ut}R.__boundDepthTexture=Ft}if(G.depthTexture&&!R.__autoAllocateDepthBuffer)if(lt)for(let Ft=0;Ft<6;Ft++)je(R.__webglFramebuffer[Ft],G,Ft);else if(G.texture.mipmaps.length>0)je(R.__webglFramebuffer[0],G,0);else je(R.__webglFramebuffer,G,0);else if(lt){R.__webglDepthbuffer=[];for(let Ft=0;Ft<6;Ft++)if(n.bindFramebuffer(t.FRAMEBUFFER,R.__webglFramebuffer[Ft]),R.__webglDepthbuffer[Ft]===void 0)R.__webglDepthbuffer[Ft]=t.createRenderbuffer(),Pe(R.__webglDepthbuffer[Ft],G,!1);else{let Ut=G.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,qt=R.__webglDepthbuffer[Ft];t.bindRenderbuffer(t.RENDERBUFFER,qt),t.framebufferRenderbuffer(t.FRAMEBUFFER,Ut,t.RENDERBUFFER,qt)}}else{if(G.texture.mipmaps.length>0)n.bindFramebuffer(t.FRAMEBUFFER,R.__webglFramebuffer[0]);else n.bindFramebuffer(t.FRAMEBUFFER,R.__webglFramebuffer);if(R.__webglDepthbuffer===void 0)R.__webglDepthbuffer=t.createRenderbuffer(),Pe(R.__webglDepthbuffer,G,!1);else{let Ut=G.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,qt=R.__webglDepthbuffer;t.bindRenderbuffer(t.RENDERBUFFER,qt),t.framebufferRenderbuffer(t.FRAMEBUFFER,Ut,t.RENDERBUFFER,qt)}}n.bindFramebuffer(t.FRAMEBUFFER,null)}function ln(G,R,lt){let Ft=s.get(G);if(R!==void 0)ze(Ft.__webglFramebuffer,G,G.texture,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,0);if(lt!==void 0)tn(G)}function st(G){let R=G.texture,lt=s.get(G),Ft=s.get(R);G.addEventListener("dispose",gt),Y(G);let Ut=G.textures,qt=G.isWebGLCubeRenderTarget===!0,Qt=Ut.length>1;if(!Qt){if(Ft.__webglTexture===void 0)Ft.__webglTexture=t.createTexture();Ft.__version=R.version,c.memory.textures++}if(qt){lt.__webglFramebuffer=[];for(let xt=0;xt<6;xt++)if(R.mipmaps.length>0){lt.__webglFramebuffer[xt]=[];for(let Rt=0;Rt<R.mipmaps.length;Rt++)lt.__webglFramebuffer[xt][Rt]=t.createFramebuffer()}else lt.__webglFramebuffer[xt]=t.createFramebuffer()}else{if(R.mipmaps.length>0){lt.__webglFramebuffer=[];for(let xt=0;xt<R.mipmaps.length;xt++)lt.__webglFramebuffer[xt]=t.createFramebuffer()}else lt.__webglFramebuffer=t.createFramebuffer();if(Qt)for(let xt=0,Rt=Ut.length;xt<Rt;xt++){let Jt=s.get(Ut[xt]);if(Jt.__webglTexture===void 0)Jt.__webglTexture=t.createTexture(),c.memory.textures++}if(G.samples>0&&un(G)===!1){lt.__webglMultisampledFramebuffer=t.createFramebuffer(),lt.__webglColorRenderbuffer=[],n.bindFramebuffer(t.FRAMEBUFFER,lt.__webglMultisampledFramebuffer);for(let xt=0;xt<Ut.length;xt++){let Rt=Ut[xt];lt.__webglColorRenderbuffer[xt]=t.createRenderbuffer(),t.bindRenderbuffer(t.RENDERBUFFER,lt.__webglColorRenderbuffer[xt]);let Jt=o.convert(Rt.format,Rt.colorSpace),J=o.convert(Rt.type),At=W(Rt.internalFormat,Jt,J,Rt.normalized,Rt.colorSpace,G.isXRRenderTarget===!0),St=ee(G);t.renderbufferStorageMultisample(t.RENDERBUFFER,St,At,G.width,G.height),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+xt,t.RENDERBUFFER,lt.__webglColorRenderbuffer[xt])}if(t.bindRenderbuffer(t.RENDERBUFFER,null),G.depthBuffer)lt.__webglDepthRenderbuffer=t.createRenderbuffer(),Pe(lt.__webglDepthRenderbuffer,G,!0);n.bindFramebuffer(t.FRAMEBUFFER,null)}}if(qt){n.bindTexture(t.TEXTURE_CUBE_MAP,Ft.__webglTexture),rn(t.TEXTURE_CUBE_MAP,R);for(let xt=0;xt<6;xt++)if(R.mipmaps.length>0)for(let Rt=0;Rt<R.mipmaps.length;Rt++)ze(lt.__webglFramebuffer[xt][Rt],G,R,t.COLOR_ATTACHMENT0,t.TEXTURE_CUBE_MAP_POSITIVE_X+xt,Rt);else ze(lt.__webglFramebuffer[xt],G,R,t.COLOR_ATTACHMENT0,t.TEXTURE_CUBE_MAP_POSITIVE_X+xt,0);if(D(R))I(t.TEXTURE_CUBE_MAP);else if(R.mipmaps.length>0)t.texParameteri(t.TEXTURE_CUBE_MAP,t.TEXTURE_MAX_LEVEL,R.mipmaps.length-1);n.unbindTexture()}else if(Qt){for(let xt=0,Rt=Ut.length;xt<Rt;xt++){let Jt=Ut[xt],J=s.get(Jt),At=t.TEXTURE_2D;if(G.isWebGL3DRenderTarget||G.isWebGLArrayRenderTarget)At=G.isWebGL3DRenderTarget?t.TEXTURE_3D:t.TEXTURE_2D_ARRAY;if(n.bindTexture(At,J.__webglTexture),rn(At,Jt),ze(lt.__webglFramebuffer,G,Jt,t.COLOR_ATTACHMENT0+xt,At,0),D(Jt))I(At)}n.unbindTexture()}else{let xt=t.TEXTURE_2D;if(G.isWebGL3DRenderTarget||G.isWebGLArrayRenderTarget)xt=G.isWebGL3DRenderTarget?t.TEXTURE_3D:t.TEXTURE_2D_ARRAY;if(n.bindTexture(xt,Ft.__webglTexture),rn(xt,R),R.mipmaps.length>0)for(let Rt=0;Rt<R.mipmaps.length;Rt++)ze(lt.__webglFramebuffer[Rt],G,R,t.COLOR_ATTACHMENT0,xt,Rt);else ze(lt.__webglFramebuffer,G,R,t.COLOR_ATTACHMENT0,xt,0);if(D(R))I(xt);else if(R.mipmaps.length>0)t.texParameteri(xt,t.TEXTURE_MAX_LEVEL,R.mipmaps.length-1);n.unbindTexture()}if(G.depthBuffer)tn(G)}function En(G){let R=G.textures;for(let lt=0,Ft=R.length;lt<Ft;lt++){let Ut=R[lt];if(D(Ut)&&Ut.mipmapsAutoUpdate===!0){let qt=k(G),Qt=s.get(Ut).__webglTexture;n.bindTexture(qt,Qt),I(qt),n.unbindTexture()}}}let $e=[];function Sn(G){if(G.samples>0){if(un(G)===!1){let{textures:R,width:lt,height:Ft}=G,Ut=t.COLOR_BUFFER_BIT,qt=G.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT,Qt=s.get(G),xt=R.length>1;if(xt)for(let Jt=0;Jt<R.length;Jt++)n.bindFramebuffer(t.FRAMEBUFFER,Qt.__webglMultisampledFramebuffer),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+Jt,t.RENDERBUFFER,null),n.bindFramebuffer(t.FRAMEBUFFER,Qt.__webglFramebuffer),t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0+Jt,t.TEXTURE_2D,null,0);if(n.bindFramebuffer(t.READ_FRAMEBUFFER,Qt.__webglMultisampledFramebuffer),G.texture.mipmaps.length>0)n.bindFramebuffer(t.DRAW_FRAMEBUFFER,Qt.__webglFramebuffer[0]);else n.bindFramebuffer(t.DRAW_FRAMEBUFFER,Qt.__webglFramebuffer);for(let Jt=0;Jt<R.length;Jt++){if(G.resolveDepthBuffer){if(G.depthBuffer)Ut|=t.DEPTH_BUFFER_BIT;if(G.stencilBuffer&&G.resolveStencilBuffer)Ut|=t.STENCIL_BUFFER_BIT}if(xt){t.framebufferRenderbuffer(t.READ_FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.RENDERBUFFER,Qt.__webglColorRenderbuffer[Jt]);let J=s.get(R[Jt]).__webglTexture;t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,J,0)}if(t.blitFramebuffer(0,0,lt,Ft,0,0,lt,Ft,Ut,t.NEAREST),p===!0){if($e.length=0,$e.push(t.COLOR_ATTACHMENT0+Jt),G.depthBuffer&&G.storeMultisampledDepthBuffer===!1)$e.push(qt);t.invalidateFramebuffer(t.READ_FRAMEBUFFER,$e)}}if(n.bindFramebuffer(t.READ_FRAMEBUFFER,null),n.bindFramebuffer(t.DRAW_FRAMEBUFFER,null),xt)for(let Jt=0;Jt<R.length;Jt++){n.bindFramebuffer(t.FRAMEBUFFER,Qt.__webglMultisampledFramebuffer),t.framebufferRenderbuffer(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0+Jt,t.RENDERBUFFER,Qt.__webglColorRenderbuffer[Jt]);let J=s.get(R[Jt]).__webglTexture;n.bindFramebuffer(t.FRAMEBUFFER,Qt.__webglFramebuffer),t.framebufferTexture2D(t.DRAW_FRAMEBUFFER,t.COLOR_ATTACHMENT0+Jt,t.TEXTURE_2D,J,0)}n.bindFramebuffer(t.DRAW_FRAMEBUFFER,Qt.__webglMultisampledFramebuffer)}else if(G.depthBuffer&&G.storeMultisampledDepthBuffer===!1&&p){let R=G.stencilBuffer?t.DEPTH_STENCIL_ATTACHMENT:t.DEPTH_ATTACHMENT;t.invalidateFramebuffer(t.DRAW_FRAMEBUFFER,[R])}}}function ee(G){return Math.min(r.maxSamples,G.samples)}function un(G){let R=s.get(G);return G.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&R.__useRenderToTexture!==!1}function Ge(G){let R=c.render.frame;if(x.get(G)!==R)x.set(G,R),G.update()}function qe(G,R){let{colorSpace:lt,format:Ft,type:Ut}=G;if(G.isCompressedTexture===!0||G.isVideoTexture===!0)return R;if(lt!==ut&&lt!==Ci)if(ne.getTransfer(lt)===_n){if(Ft!==ct||Ut!==Ct)Ce("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.")}else Ve("WebGLTextures: Unsupported texture color space:",lt);return R}function An(G){if(typeof HTMLImageElement<"u"&&G instanceof HTMLImageElement)g.width=G.naturalWidth||G.width,g.height=G.naturalHeight||G.height;else if(typeof VideoFrame<"u"&&G instanceof VideoFrame)g.width=G.displayWidth,g.height=G.displayHeight;else g.width=G.width,g.height=G.height;return g}this.allocateTextureUnit=wt,this.resetTextureUnits=It,this.getTextureUnits=Ot,this.setTextureUnits=de,this.setTexture2D=ge,this.setTexture2DArray=De,this.setTexture3D=Ue,this.setTextureCube=le,this.rebindTextures=ln,this.setupRenderTarget=st,this.updateRenderTargetMipmap=En,this.updateMultisampleRenderTarget=Sn,this.setupDepthRenderbuffer=tn,this.setupFrameBufferTexture=ze,this.useMultisampledRTT=un,this.dispose=Mt}function X0(t,e){function n(s,r=Ci){let o,c=ne.getTransfer(r);if(s===Ct)return t.UNSIGNED_BYTE;if(s===Wo)return t.UNSIGNED_SHORT_4_4_4_4;if(s===Vo)return t.UNSIGNED_SHORT_5_5_5_1;if(s===cu)return t.UNSIGNED_INT_5_9_9_9_REV;if(s===hu)return t.UNSIGNED_INT_10F_11F_11F_REV;if(s===ou)return t.BYTE;if(s===lu)return t.SHORT;if(s===er)return t.UNSIGNED_SHORT;if(s===Ho)return t.INT;if(s===Di)return t.UNSIGNED_INT;if(s===Si)return t.FLOAT;if(s===Pt)return t.HALF_FLOAT;if(s===uu)return t.ALPHA;if(s===Ql)return t.RGB;if(s===ct)return t.RGBA;if(s===Ls)return t.DEPTH_COMPONENT;if(s===Fi)return t.DEPTH_STENCIL;if(s===Ln)return t.RED;if(s===Xo)return t.RED_INTEGER;if(s===ls)return t.RG;if(s===qo)return t.RG_INTEGER;if(s===Yo)return t.RGBA_INTEGER;if(s===rs||s===Aa||s===Ai||s===Ui)if(c===_n)if(o=e.get("WEBGL_compressed_texture_s3tc_srgb"),o!==null){if(s===rs)return o.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(s===Aa)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(s===Ai)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(s===Ui)return o.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(o=e.get("WEBGL_compressed_texture_s3tc"),o!==null){if(s===rs)return o.COMPRESSED_RGB_S3TC_DXT1_EXT;if(s===Aa)return o.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(s===Ai)return o.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(s===Ui)return o.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(s===Zo||s===Jo||s===$o||s===Ko)if(o=e.get("WEBGL_compressed_texture_pvrtc"),o!==null){if(s===Zo)return o.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(s===Jo)return o.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(s===$o)return o.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(s===Ko)return o.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(s===fa||s===Qo||s===jo||s===tl||s===el||s===Ra||s===nl)if(o=e.get("WEBGL_compressed_texture_etc"),o!==null){if(s===fa||s===Qo)return c===_n?o.COMPRESSED_SRGB8_ETC2:o.COMPRESSED_RGB8_ETC2;if(s===jo)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:o.COMPRESSED_RGBA8_ETC2_EAC;if(s===tl)return o.COMPRESSED_R11_EAC;if(s===el)return o.COMPRESSED_SIGNED_R11_EAC;if(s===Ra)return o.COMPRESSED_RG11_EAC;if(s===nl)return o.COMPRESSED_SIGNED_RG11_EAC}else return null;if(s===il||s===sl||s===rl||s===al||s===ol||s===ll||s===cl||s===hl||s===ul||s===dl||s===fl||s===pl||s===ml||s===gl)if(o=e.get("WEBGL_compressed_texture_astc"),o!==null){if(s===il)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:o.COMPRESSED_RGBA_ASTC_4x4_KHR;if(s===sl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:o.COMPRESSED_RGBA_ASTC_5x4_KHR;if(s===rl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:o.COMPRESSED_RGBA_ASTC_5x5_KHR;if(s===al)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:o.COMPRESSED_RGBA_ASTC_6x5_KHR;if(s===ol)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:o.COMPRESSED_RGBA_ASTC_6x6_KHR;if(s===ll)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:o.COMPRESSED_RGBA_ASTC_8x5_KHR;if(s===cl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:o.COMPRESSED_RGBA_ASTC_8x6_KHR;if(s===hl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:o.COMPRESSED_RGBA_ASTC_8x8_KHR;if(s===ul)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:o.COMPRESSED_RGBA_ASTC_10x5_KHR;if(s===dl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:o.COMPRESSED_RGBA_ASTC_10x6_KHR;if(s===fl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:o.COMPRESSED_RGBA_ASTC_10x8_KHR;if(s===pl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:o.COMPRESSED_RGBA_ASTC_10x10_KHR;if(s===ml)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:o.COMPRESSED_RGBA_ASTC_12x10_KHR;if(s===gl)return c===_n?o.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:o.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(s===ha||s===ma||s===pa)if(o=e.get("EXT_texture_compression_bptc"),o!==null){if(s===ha)return c===_n?o.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:o.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(s===ma)return o.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(s===pa)return o.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(s===_l||s===xl||s===Ca||s===vl)if(o=e.get("EXT_texture_compression_rgtc"),o!==null){if(s===_l)return o.COMPRESSED_RED_RGTC1_EXT;if(s===xl)return o.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(s===Ca)return o.COMPRESSED_RED_GREEN_RGTC2_EXT;if(s===vl)return o.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;if(s===es)return t.UNSIGNED_INT_24_8;return t[s]!==void 0?t[s]:null}return{convert:n}}var q0=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,Y0=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class Md{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e){if(this.texture===null){let n=new Ua(t.texture);if(t.depthNear!==e.depthNear||t.depthFar!==e.depthFar)this.depthNear=t.depthNear,this.depthFar=t.depthFar;this.texture=n}}getMesh(t){if(this.texture!==null){if(this.mesh===null){let e=t.cameras[0].viewport,n=new me({vertexShader:q0,fragmentShader:Y0,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new l(new Vt(20,20),n)}}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class bd extends hi{constructor(t,e){super();let n=this,s=null,r=1,o=null,c="local-floor",d=1,p=null,g=null,x=null,y=null,v=null,S=null,A=typeof XRWebGLBinding<"u",L=new Md,b={},T=e.getContextAttributes(),O=null,D=null,I=[],k=[],W=new a,E=null,N=null,Y=new re;Y.viewport=new B;let at=new re;at.viewport=new B;let Q=[Y,at],gt=new xc,Nt=null,q=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(wt){let zt=I[wt];if(zt===void 0)zt=new gr,I[wt]=zt;return zt.getTargetRaySpace()},this.getControllerGrip=function(wt){let zt=I[wt];if(zt===void 0)zt=new gr,I[wt]=zt;return zt.getGripSpace()},this.getHand=function(wt){let zt=I[wt];if(zt===void 0)zt=new gr,I[wt]=zt;return zt.getHandSpace()};function Mt(wt){let zt=k.indexOf(wt.inputSource);if(zt===-1)return;let ge=I[zt];if(ge!==void 0)ge.update(wt.inputSource,wt.frame,p||o),ge.dispatchEvent({type:wt.type,data:wt.inputSource})}function Et(){s.removeEventListener("select",Mt),s.removeEventListener("selectstart",Mt),s.removeEventListener("selectend",Mt),s.removeEventListener("squeeze",Mt),s.removeEventListener("squeezestart",Mt),s.removeEventListener("squeezeend",Mt),s.removeEventListener("end",Et),s.removeEventListener("inputsourceschange",pt);for(let wt=0;wt<I.length;wt++){let zt=k[wt];if(zt===null)continue;k[wt]=null,I[wt].disconnect(zt)}Nt=null,q=null,L.reset();for(let wt in b)delete b[wt];if(t.setRenderTarget(O),v=null,y=null,x=null,s=null,D=null,de.stop(),n.isPresenting=!1,t.setPixelRatio(E),t.setSize(W.width,W.height,!1),N!==null){let wt=N.camera;wt.fov=N.fov,wt.zoom=N.zoom,wt.updateProjectionMatrix(),N=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(wt){if(r=wt,n.isPresenting===!0)Ce("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(wt){if(c=wt,n.isPresenting===!0)Ce("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return p||o},this.setReferenceSpace=function(wt){p=wt},this.getBaseLayer=function(){return y!==null?y:v},this.getBinding=function(){if(x===null&&A)x=new XRWebGLBinding(s,e);return x},this.getFrame=function(){return S},this.getSession=function(){return s},this.setSession=async function(wt){if(s=wt,s!==null){if(O=t.getRenderTarget(),s.addEventListener("select",Mt),s.addEventListener("selectstart",Mt),s.addEventListener("selectend",Mt),s.addEventListener("squeeze",Mt),s.addEventListener("squeezestart",Mt),s.addEventListener("squeezeend",Mt),s.addEventListener("end",Et),s.addEventListener("inputsourceschange",pt),T.xrCompatible!==!0)await e.makeXRCompatible();if(E=t.getPixelRatio(),t.getSize(W),!(A&&("createProjectionLayer"in XRWebGLBinding.prototype))){let ge={antialias:T.antialias,alpha:!0,depth:T.depth,stencil:T.stencil,framebufferScaleFactor:r};v=new XRWebGLLayer(s,e,ge),s.updateRenderState({baseLayer:v}),t.setPixelRatio(1),t.setSize(v.framebufferWidth,v.framebufferHeight,!1),D=new et(v.framebufferWidth,v.framebufferHeight,{format:ct,type:Ct,colorSpace:t.outputColorSpace,stencilBuffer:T.stencil,resolveDepthBuffer:v.ignoreDepthValues===!1,resolveStencilBuffer:v.ignoreDepthValues===!1,storeMultisampledDepthBuffer:v.ignoreDepthValues===!1,storeMultisampledStencilBuffer:v.ignoreDepthValues===!1})}else{let ge=null,De=null,Ue=null;if(T.depth)Ue=T.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,ge=T.stencil?Fi:Ls,De=T.stencil?es:Di;let le={colorFormat:e.RGBA8,depthFormat:Ue,scaleFactor:r};x=this.getBinding(),y=x.createProjectionLayer(le),s.updateRenderState({layers:[y]}),t.setPixelRatio(1),t.setSize(y.textureWidth,y.textureHeight,!1),D=new et(y.textureWidth,y.textureHeight,{format:ct,type:Ct,depthTexture:new Oi(y.textureWidth,y.textureHeight,De,void 0,void 0,void 0,void 0,void 0,void 0,ge),stencilBuffer:T.stencil,colorSpace:t.outputColorSpace,samples:T.antialias?4:0,resolveDepthBuffer:y.ignoreDepthValues===!1,resolveStencilBuffer:y.ignoreDepthValues===!1,storeMultisampledDepthBuffer:y.ignoreDepthValues===!1,storeMultisampledStencilBuffer:y.ignoreDepthValues===!1})}D.isXRRenderTarget=!0,this.setFoveation(d),p=null,o=await s.requestReferenceSpace(c),de.setContext(s),de.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return L.getDepthTexture()};function pt(wt){for(let zt=0;zt<wt.removed.length;zt++){let ge=wt.removed[zt],De=k.indexOf(ge);if(De>=0)k[De]=null,I[De].disconnect(ge)}for(let zt=0;zt<wt.added.length;zt++){let ge=wt.added[zt],De=k.indexOf(ge);if(De===-1){for(let le=0;le<I.length;le++)if(le>=k.length){k.push(ge),De=le;break}else if(k[le]===null){k[le]=ge,De=le;break}if(De===-1)break}let Ue=I[De];if(Ue)Ue.connect(ge)}}function kt(wt,zt){if(zt===null)wt.matrixWorld.copy(wt.matrix);else wt.matrixWorld.multiplyMatrices(zt.matrixWorld,wt.matrix);wt.matrixWorldInverse.copy(wt.matrixWorld).invert()}this.updateCamera=function(wt){if(s===null)return;let{near:zt,far:ge}=wt;if(L.texture!==null){if(L.depthNear>0)zt=L.depthNear;if(L.depthFar>0)ge=L.depthFar}if(gt.near=at.near=Y.near=zt,gt.far=at.far=Y.far=ge,Nt!==gt.near||q!==gt.far)s.updateRenderState({depthNear:gt.near,depthFar:gt.far}),Nt=gt.near,q=gt.far;gt.layers.mask=wt.layers.mask|6,Y.layers.mask=gt.layers.mask&-5,at.layers.mask=gt.layers.mask&-3;let De=wt.parent,Ue=gt.cameras;kt(gt,De);for(let le=0;le<Ue.length;le++)kt(Ue[le],De);if(gt.projectionMatrix.copy(Y.projectionMatrix),gt.projectionMatrixInverse.copy(Y.projectionMatrixInverse),N===null&&wt.isPerspectiveCamera)N={camera:wt,fov:wt.fov,zoom:wt.zoom};vt(wt,gt,De)};function vt(wt,zt,ge){if(ge===null)wt.matrix.copy(zt.matrixWorld);else wt.matrix.copy(ge.matrixWorld),wt.matrix.invert(),wt.matrix.multiply(zt.matrixWorld);if(wt.matrix.decompose(wt.position,wt.quaternion,wt.scale),wt.updateMatrixWorld(!0),wt.projectionMatrix.copy(zt.projectionMatrix),wt.projectionMatrixInverse.copy(zt.projectionMatrixInverse),wt.isPerspectiveCamera)wt.fov=Qi*2*Math.atan(1/wt.projectionMatrix.elements[5]),wt.zoom=1}this.getCamera=function(){return gt},this.getFoveation=function(){if(y===null&&v===null)return;return d},this.setFoveation=function(wt){if(d=wt,y!==null)y.fixedFoveation=wt;if(v!==null&&v.fixedFoveation!==void 0)v.fixedFoveation=wt},this.hasDepthSensing=function(){return L.texture!==null},this.getDepthSensingMesh=function(){return L.getMesh(gt)},this.getCameraTexture=function(wt){return b[wt]};let It=null;function Ot(wt,zt){if(g=zt.getViewerPose(p||o),S=zt,g!==null){let ge=g.views;if(v!==null)t.setRenderTargetFramebuffer(D,v.framebuffer),t.setRenderTarget(D);let De=!1;if(ge.length!==gt.cameras.length)gt.cameras.length=0,De=!0;for(let Qe=0;Qe<ge.length;Qe++){let We=ge[Qe],rn=null;if(v!==null)rn=v.getViewport(We);else{let Wt=x.getViewSubImage(y,We);if(rn=Wt.viewport,Qe===0)t.setRenderTargetTextures(D,Wt.colorTexture,Wt.depthStencilTexture),t.setRenderTarget(D)}let Dt=Q[Qe];if(Dt===void 0)Dt=new re,Dt.layers.enable(Qe),Dt.viewport=new B,Q[Qe]=Dt;if(Dt.matrix.fromArray(We.transform.matrix),Dt.matrix.decompose(Dt.position,Dt.quaternion,Dt.scale),Dt.projectionMatrix.fromArray(We.projectionMatrix),Dt.projectionMatrixInverse.copy(Dt.projectionMatrix).invert(),Dt.viewport.set(rn.x,rn.y,rn.width,rn.height),Qe===0)gt.matrix.copy(Dt.matrix),gt.matrix.decompose(gt.position,gt.quaternion,gt.scale);if(De===!0)gt.cameras.push(Dt)}let Ue=s.enabledFeatures;if(Ue&&Ue.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&A){x=n.getBinding();let Qe=x.getDepthInformation(ge[0]);if(Qe&&Qe.isValid&&Qe.texture)L.init(Qe,s.renderState)}if(Ue&&Ue.includes("camera-access")&&A){t.state.unbindTexture(),x=n.getBinding();for(let Qe=0;Qe<ge.length;Qe++){let We=ge[Qe].camera;if(We){let rn=b[We];if(!rn)rn=new Ua,b[We]=rn;let Dt=x.getCameraImage(We);rn.sourceTexture=Dt}}}}for(let ge=0;ge<I.length;ge++){let De=k[ge],Ue=I[ge];if(De!==null&&Ue!==void 0)Ue.update(De,zt,p||o)}if(It)It(wt,zt);if(zt.detectedPlanes)n.dispatchEvent({type:"planesdetected",data:zt});S=null}let de=new od;de.setAnimationLoop(Ot),this.setAnimationLoop=function(wt){It=wt},this.dispose=function(){}}}var Z0=new u,Td=new F;Td.set(-1,0,0,0,1,0,0,0,1);function J0(t,e){function n(b,T){if(b.matrixAutoUpdate===!0)b.updateMatrix();T.value.copy(b.matrix)}function s(b,T){if(T.color.getRGB(b.fogColor.value,kl(t)),T.isFog)b.fogNear.value=T.near,b.fogFar.value=T.far;else if(T.isFogExp2)b.fogDensity.value=T.density}function r(b,T,O,D,I){if(T.isNodeMaterial)T.uniformsNeedUpdate=!1;else if(T.isMeshBasicMaterial)o(b,T);else if(T.isMeshLambertMaterial){if(o(b,T),T.envMap)b.envMapIntensity.value=T.envMapIntensity}else if(T.isMeshToonMaterial)o(b,T),y(b,T);else if(T.isMeshPhongMaterial){if(o(b,T),x(b,T),T.envMap)b.envMapIntensity.value=T.envMapIntensity}else if(T.isMeshStandardMaterial){if(o(b,T),v(b,T),T.isMeshPhysicalMaterial)S(b,T,I)}else if(T.isMeshMatcapMaterial)o(b,T),A(b,T);else if(T.isMeshDepthMaterial)o(b,T);else if(T.isMeshDistanceMaterial)o(b,T),L(b,T);else if(T.isMeshNormalMaterial)o(b,T);else if(T.isLineBasicMaterial){if(c(b,T),T.isLineDashedMaterial)d(b,T)}else if(T.isPointsMaterial)p(b,T,O,D);else if(T.isSpriteMaterial)g(b,T);else if(T.isShadowMaterial)b.color.value.copy(T.color),b.opacity.value=T.opacity;else if(T.isShaderMaterial)T.uniformsNeedUpdate=!1}function o(b,T){if(b.opacity.value=T.opacity,T.color)b.diffuse.value.copy(T.color);if(T.emissive)b.emissive.value.copy(T.emissive).multiplyScalar(T.emissiveIntensity);if(T.map)b.map.value=T.map,n(T.map,b.mapTransform);if(T.alphaMap)b.alphaMap.value=T.alphaMap,n(T.alphaMap,b.alphaMapTransform);if(T.bumpMap){if(b.bumpMap.value=T.bumpMap,n(T.bumpMap,b.bumpMapTransform),b.bumpScale.value=T.bumpScale,T.side===Ze)b.bumpScale.value*=-1}if(T.normalMap){if(b.normalMap.value=T.normalMap,n(T.normalMap,b.normalMapTransform),b.normalScale.value.copy(T.normalScale),T.side===Ze)b.normalScale.value.negate()}if(T.displacementMap)b.displacementMap.value=T.displacementMap,n(T.displacementMap,b.displacementMapTransform),b.displacementScale.value=T.displacementScale,b.displacementBias.value=T.displacementBias;if(T.emissiveMap)b.emissiveMap.value=T.emissiveMap,n(T.emissiveMap,b.emissiveMapTransform);if(T.specularMap)b.specularMap.value=T.specularMap,n(T.specularMap,b.specularMapTransform);if(T.alphaTest>0)b.alphaTest.value=T.alphaTest;let O=e.get(T),{envMap:D,envMapRotation:I}=O;if(D){if(b.envMap.value=D,b.envMapRotation.value.setFromMatrix4(Z0.makeRotationFromEuler(I)).transpose(),D.isCubeTexture&&D.isRenderTargetTexture===!1)b.envMapRotation.value.premultiply(Td);b.reflectivity.value=T.reflectivity,b.ior.value=T.ior,b.refractionRatio.value=T.refractionRatio}if(T.lightMap)b.lightMap.value=T.lightMap,b.lightMapIntensity.value=T.lightMapIntensity,n(T.lightMap,b.lightMapTransform);if(T.aoMap)b.aoMap.value=T.aoMap,b.aoMapIntensity.value=T.aoMapIntensity,n(T.aoMap,b.aoMapTransform)}function c(b,T){if(b.diffuse.value.copy(T.color),b.opacity.value=T.opacity,T.map)b.map.value=T.map,n(T.map,b.mapTransform)}function d(b,T){b.dashSize.value=T.dashSize,b.totalSize.value=T.dashSize+T.gapSize,b.scale.value=T.scale}function p(b,T,O,D){if(b.diffuse.value.copy(T.color),b.opacity.value=T.opacity,b.size.value=T.size*O,b.scale.value=D*.5,T.map)b.map.value=T.map,n(T.map,b.uvTransform);if(T.alphaMap)b.alphaMap.value=T.alphaMap,n(T.alphaMap,b.alphaMapTransform);if(T.alphaTest>0)b.alphaTest.value=T.alphaTest}function g(b,T){if(b.diffuse.value.copy(T.color),b.opacity.value=T.opacity,b.rotation.value=T.rotation,T.map)b.map.value=T.map,n(T.map,b.mapTransform);if(T.alphaMap)b.alphaMap.value=T.alphaMap,n(T.alphaMap,b.alphaMapTransform);if(T.alphaTest>0)b.alphaTest.value=T.alphaTest}function x(b,T){b.specular.value.copy(T.specular),b.shininess.value=Math.max(T.shininess,1e-4)}function y(b,T){if(T.gradientMap)b.gradientMap.value=T.gradientMap}function v(b,T){if(b.metalness.value=T.metalness,T.metalnessMap)b.metalnessMap.value=T.metalnessMap,n(T.metalnessMap,b.metalnessMapTransform);if(b.roughness.value=T.roughness,T.roughnessMap)b.roughnessMap.value=T.roughnessMap,n(T.roughnessMap,b.roughnessMapTransform);if(T.envMap)b.envMapIntensity.value=T.envMapIntensity}function S(b,T,O){if(b.ior.value=T.ior,T.diffuseRoughness>0){if(b.diffuseRoughness.value=T.diffuseRoughness,T.diffuseRoughnessMap)b.diffuseRoughnessMap.value=T.diffuseRoughnessMap,n(T.diffuseRoughnessMap,b.diffuseRoughnessMapTransform)}if(T.sheen>0){if(b.sheenColor.value.copy(T.sheenColor).multiplyScalar(T.sheen),b.sheenRoughness.value=T.sheenRoughness,T.sheenColorMap)b.sheenColorMap.value=T.sheenColorMap,n(T.sheenColorMap,b.sheenColorMapTransform);if(T.sheenRoughnessMap)b.sheenRoughnessMap.value=T.sheenRoughnessMap,n(T.sheenRoughnessMap,b.sheenRoughnessMapTransform)}if(T.clearcoat>0){if(b.clearcoat.value=T.clearcoat,b.clearcoatRoughness.value=T.clearcoatRoughness,T.clearcoatMap)b.clearcoatMap.value=T.clearcoatMap,n(T.clearcoatMap,b.clearcoatMapTransform);if(T.clearcoatRoughnessMap)b.clearcoatRoughnessMap.value=T.clearcoatRoughnessMap,n(T.clearcoatRoughnessMap,b.clearcoatRoughnessMapTransform);if(T.clearcoatNormalMap){if(b.clearcoatNormalMap.value=T.clearcoatNormalMap,n(T.clearcoatNormalMap,b.clearcoatNormalMapTransform),b.clearcoatNormalScale.value.copy(T.clearcoatNormalScale),T.side===Ze)b.clearcoatNormalScale.value.negate()}}if(T.dispersion>0)b.dispersion.value=T.dispersion;if(T.retroreflectivity>0)b.retroreflectivity.value=T.retroreflectivity;if(T.iridescence>0){if(b.iridescence.value=T.iridescence,b.iridescenceIOR.value=T.iridescenceIOR,b.iridescenceThicknessMinimum.value=T.iridescenceThicknessMinimum,b.iridescenceThicknessMaximum.value=T.iridescenceThicknessMaximum,T.iridescenceMap)b.iridescenceMap.value=T.iridescenceMap,n(T.iridescenceMap,b.iridescenceMapTransform);if(T.iridescenceThicknessMap)b.iridescenceThicknessMap.value=T.iridescenceThicknessMap,n(T.iridescenceThicknessMap,b.iridescenceThicknessMapTransform)}if(T.transmission>0){if(b.transmission.value=T.transmission,b.transmissionSamplerMap.value=O.texture,b.transmissionSamplerSize.value.set(O.width,O.height),T.transmissionMap)b.transmissionMap.value=T.transmissionMap,n(T.transmissionMap,b.transmissionMapTransform);if(b.thickness.value=T.thickness,T.thicknessMap)b.thicknessMap.value=T.thicknessMap,n(T.thicknessMap,b.thicknessMapTransform);b.attenuationDistance.value=T.attenuationDistance,b.attenuationColor.value.copy(T.attenuationColor)}if(T.anisotropy>0){if(b.anisotropyVector.value.set(T.anisotropy*Math.cos(T.anisotropyRotation),T.anisotropy*Math.sin(T.anisotropyRotation)),T.anisotropyMap)b.anisotropyMap.value=T.anisotropyMap,n(T.anisotropyMap,b.anisotropyMapTransform)}if(b.specularIntensity.value=T.specularIntensity,b.specularColor.value.copy(T.specularColor),T.specularColorMap)b.specularColorMap.value=T.specularColorMap,n(T.specularColorMap,b.specularColorMapTransform);if(T.specularIntensityMap)b.specularIntensityMap.value=T.specularIntensityMap,n(T.specularIntensityMap,b.specularIntensityMapTransform)}function A(b,T){if(T.matcap)b.matcap.value=T.matcap}function L(b,T){let O=e.get(T).light;b.referencePosition.value.setFromMatrixPosition(O.matrixWorld),b.nearDistance.value=O.shadow.camera.near,b.farDistance.value=O.shadow.camera.far}return{refreshFogUniforms:s,refreshMaterialUniforms:r}}function $0(t,e,n,s){let r={},o={};function c(O,D){let I=D.program;s.uniformBlockBinding(O,I,r[O.id])}function d(O,D){let I=r[O.id];if(I===void 0)A(O),I=p(O),r[O.id]=I,O.addEventListener("dispose",b);let k=D.program;s.updateUBOMapping(O,k);let W=e.render.frame;if(o[O.id]!==W)g(O),o[O.id]=W}function p(O){let D=t.createBuffer(),{__size:I,usage:k}=O;return t.bindBuffer(t.UNIFORM_BUFFER,D),t.bufferData(t.UNIFORM_BUFFER,I,k),t.bindBuffer(t.UNIFORM_BUFFER,null),D}function g(O){let D=r[O.id],{uniforms:I,__cache:k}=O;t.bindBuffer(t.UNIFORM_BUFFER,D);for(let W=0,E=I.length;W<E;W++){let N=I[W];if(Array.isArray(N))for(let Y=0,at=N.length;Y<at;Y++)x(N[Y],W,Y,k);else x(N,W,0,k)}t.bindBuffer(t.UNIFORM_BUFFER,null)}function x(O,D,I,k){if(v(O,D,I,k)===!0){let{__offset:W,value:E}=O;if(Array.isArray(E)){let N=0;for(let Y=0;Y<E.length;Y++){let at=E[Y],Q=L(at,!0);y(at,O.__data,N),N+=Q.storage/Float32Array.BYTES_PER_ELEMENT}}else y(E,O.__data,0);t.bufferSubData(t.UNIFORM_BUFFER,W,O.__data)}}function y(O,D,I){if(typeof O==="number"||typeof O==="boolean")D[I]=O;else if(O.isMatrix3)D[I]=O.elements[0],D[I+1]=O.elements[1],D[I+2]=O.elements[2],D[I+3]=0,D[I+4]=O.elements[3],D[I+5]=O.elements[4],D[I+6]=O.elements[5],D[I+7]=0,D[I+8]=O.elements[6],D[I+9]=O.elements[7],D[I+10]=O.elements[8],D[I+11]=0;else if(ArrayBuffer.isView(O))D.set(O.subarray(0,D.length-I),I);else O.toArray(D,I)}function v(O,D,I,k){let W=O.value,E=D+"_"+I;if(Array.isArray(W)){if(k[E]===void 0)k[E]=[];let N=k[E],Y=!1;for(let at=0;at<W.length;at++)if(S(W[at],N,at)===!0)Y=!0;return Y}return S(W,k,E)}function S(O,D,I){if(D[I]===void 0){if(typeof O==="number"||typeof O==="boolean")D[I]=O;else if(ArrayBuffer.isView(O))D[I]=O.slice();else D[I]=O.clone();return!0}else{let k=D[I];if(typeof O==="number"||typeof O==="boolean"){if(k!==O)return D[I]=O,!0}else if(ArrayBuffer.isView(O))return!0;else if(k.equals(O)===!1)return k.copy(O),!0}return!1}function A(O){let D=O.uniforms,I=0,k=16;for(let E=0,N=D.length;E<N;E++){let Y=Array.isArray(D[E])?D[E]:[D[E]];for(let at=0,Q=Y.length;at<Q;at++){let gt=Y[at],Nt=Array.isArray(gt.value)?gt.value:[gt.value],q=Array.isArray(D[E])||Array.isArray(gt.value),Mt=I;for(let pt=0,kt=Nt.length;pt<kt;pt++){let vt=Nt[pt],It=L(vt,q),Ot=I%k,de=Ot%It.boundary,wt=Ot+de;if(I+=de,wt!==0&&k-wt<It.storage)I+=k-wt;if(pt===0)Mt=I;I+=It.storage}let Et=gt.type==="int"?Int32Array:gt.type==="uint"?Uint32Array:Float32Array;gt.__data=new Et((I-Mt)/Float32Array.BYTES_PER_ELEMENT),gt.__offset=Mt}}let W=I%k;if(W>0)I+=k-W;return O.__size=I,O.__cache={},this}function L(O,D){let I={boundary:0,storage:0};if(typeof O==="number"||typeof O==="boolean")I.boundary=4,I.storage=4;else if(O.isVector2)I.boundary=8,I.storage=8;else if(O.isVector3||O.isColor)I.boundary=16,I.storage=12;else if(O.isVector4)I.boundary=16,I.storage=16;else if(O.isMatrix3)I.boundary=16,I.storage=48;else if(O.isMatrix4)I.boundary=16,I.storage=64;else if(O.isTexture)Ce("WebGLRenderer: Texture samplers can not be part of an uniforms group.");else if(ArrayBuffer.isView(O))I.boundary=16,I.storage=O.byteLength;else Ce("WebGLRenderer: Unsupported uniform value type.",O);if(D===!0)I.boundary=16,I.storage=Math.ceil(I.storage/16)*16;return I}function b(O){let D=O.target;D.removeEventListener("dispose",b),t.deleteBuffer(r[D.id]),delete r[D.id],delete o[D.id]}function T(){for(let O in r)t.deleteBuffer(r[O]);r={},o={}}return{bind:c,update:d,dispose:T}}var K0=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),ui=null;function Q0(){if(ui===null)ui=new ve(K0,16,16,ls,Pt),ui.name="DFG_LUT",ui.minFilter=ie,ui.magFilter=ie,ui.wrapS=mn,ui.wrapT=mn,ui.generateMipmaps=!1,ui.needsUpdate=!0;return ui}class ft{constructor(t={}){let{canvas:e=xu(),context:n=null,depth:s=!0,stencil:r=!1,alpha:o=!1,antialias:c=!1,premultipliedAlpha:d=!0,preserveDrawingBuffer:p=!1,powerPreference:g="default",failIfMajorPerformanceCaveat:x=!1,reversedDepthBuffer:y=!1,outputBufferType:v=Ct}=t;this.isWebGLRenderer=!0;let S;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");S=n.getContextAttributes().alpha}else S=o;let A=v,L=new Set([Yo,qo,Xo]),b=new Set([Ct,Di,er,es,Wo,Vo]),T=new Uint32Array(4),O=new Int32Array(4),D={textures:[],min:[],max:[],resolution:[]},I=null,k=null,W=[],E=[],N=null;this.domElement=e,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=ci,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let Y=this,at=!1,Q=null,gt=null,Nt=null,q=null;this._outputColorSpace=ce;let Mt=0,Et=0,pt=null,kt=-1,vt=null,It=new B,Ot=new B,de=null,wt=new f(0),zt=0,{width:ge,height:De}=e,Ue=1,le=null,an=null,Qe=new B(0,0,ge,De),We=new B(0,0,ge,De),rn=!1,Dt=new dt,Wt=new _r,Yt=!1,fe=!1,ue=new u,ze=new i,Pe=new B,je={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},tn=!1;function ln(){return pt===null?Ue:1}let st=n;function En(C,j){return e.getContext(C,j)}let $e,Sn,ee,un,Ge,qe,An,G,R,lt,Ft,Ut,qt,Qt,xt,Rt,Jt,J,At,St,Gt,Xt,te;try{let C={alpha:!0,depth:s,stencil:r,antialias:c,premultipliedAlpha:d,preserveDrawingBuffer:p,powerPreference:g,failIfMajorPerformanceCaveat:x};if("setAttribute"in e)e.setAttribute("data-engine",`three.js r${rr}`);if(e.addEventListener("webglcontextlost",se,!1),e.addEventListener("webglcontextrestored",Oe,!1),e.addEventListener("webglcontextcreationerror",Ke,!1),st===null){if(st=En("webgl2",C),st===null)if(En("webgl2"))throw Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.");else throw Error("THREE.WebGLRenderer: Error creating WebGL context.")}Le()}catch(C){throw e.removeEventListener("webglcontextlost",se,!1),e.removeEventListener("webglcontextrestored",Oe,!1),e.removeEventListener("webglcontextcreationerror",Ke,!1),Ve("WebGLRenderer: "+C.message),C}function Le(){if($e=new c_(st),$e.init(),Gt=new X0(st,$e),Sn=new Qg(st,$e,t,Gt),ee=new W0(st,$e),Sn.reversedDepthBuffer&&y)ee.buffers.depth.setReversed(!0);gt=st.createFramebuffer(),Nt=st.createFramebuffer(),q=st.createFramebuffer(),un=new d_(st),Ge=new C0,qe=new V0(st,$e,ee,Ge,Sn,Gt,un),An=new l_(Y),G=new pp(st),Xt=new $g(st,G),R=new h_(st,G,un,Xt),lt=new p_(st,R,G,Xt,un),J=new f_(st,Sn,qe),xt=new jg(Ge),Ft=new R0(Y,An,$e,Sn,Xt,xt),Ut=new J0(Y,Ge),qt=new P0,Qt=new O0($e),Jt=new Jg(Y,An,ee,lt,S,d),Rt=new H0(Y,lt,Sn),te=new $0(st,un,Sn,ee),At=new Kg(st,$e,un),St=new u_(st,$e,un),un.programs=Ft.programs,Y.capabilities=Sn,Y.extensions=$e,Y.properties=Ge,Y.renderLists=qt,Y.shadowMap=Rt,Y.state=ee,Y.info=un}if(A!==Ct)N=new g_(A,e.width,e.height,c,s,r);let Ie=new bd(Y,st);this.xr=Ie,this.getContext=function(){return st},this.getContextAttributes=function(){return st.getContextAttributes()},this.forceContextLoss=function(){let C=$e.get("WEBGL_lose_context");if(C)C.loseContext()},this.forceContextRestore=function(){let C=$e.get("WEBGL_lose_context");if(C)C.restoreContext()},this.getPixelRatio=function(){return Ue},this.setPixelRatio=function(C){if(C===void 0)return;Ue=C,this.setSize(ge,De,!1)},this.getSize=function(C){return C.set(ge,De)},this.setSize=function(C,j,_t=!0){if(Ie.isPresenting){Ce("WebGLRenderer: Can't change size while VR device is presenting.");return}if(ge=C,De=j,e.width=Math.floor(C*Ue),e.height=Math.floor(j*Ue),_t===!0)e.style.width=C+"px",e.style.height=j+"px";if(N!==null)N.setSize(e.width,e.height);this.setViewport(0,0,C,j)},this.getDrawingBufferSize=function(C){return C.set(ge*Ue,De*Ue).floor()},this.setDrawingBufferSize=function(C,j,_t){ge=C,De=j,Ue=_t,e.width=Math.floor(C*_t),e.height=Math.floor(j*_t),this.setViewport(0,0,C,j)},this.setEffects=function(C){if(A===Ct){Ve("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(C){for(let j=0;j<C.length;j++)if(C[j].isOutputPass===!0){Ce("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}N.setEffects(C||[])},this.getCurrentViewport=function(C){return C.copy(It)},this.getViewport=function(C){return C.copy(Qe)},this.setViewport=function(C,j,_t,ht){if(C.isVector4)Qe.set(C.x,C.y,C.z,C.w);else Qe.set(C,j,_t,ht);ee.viewport(It.copy(Qe).multiplyScalar(ln()).round())},this.getScissor=function(C){return C.copy(We)},this.setScissor=function(C,j,_t,ht){if(C.isVector4)We.set(C.x,C.y,C.z,C.w);else We.set(C,j,_t,ht);ee.scissor(Ot.copy(We).multiplyScalar(ln()).round())},this.getScissorTest=function(){return rn},this.setScissorTest=function(C){ee.setScissorTest(rn=C)},this.setOpaqueSort=function(C){le=C},this.setTransparentSort=function(C){an=C},this.getClearColor=function(C){return C.copy(Jt.getClearColor())},this.setClearColor=function(){Jt.setClearColor(...arguments)},this.getClearAlpha=function(){return Jt.getClearAlpha()},this.setClearAlpha=function(){Jt.setClearAlpha(...arguments)},this.clear=function(C=!0,j=!0,_t=!0){let ht=0;if(C){let mt=!1;if(pt!==null){let jt=pt.texture.format;mt=L.has(jt)}if(mt){let jt=pt.texture.type,_e=b.has(jt),Kt=Jt.getClearColor(),oe=Jt.getClearAlpha(),{r:Re,g:Je,b:nn}=Kt;if(_e)T[0]=Re,T[1]=Je,T[2]=nn,T[3]=oe,st.clearBufferuiv(st.COLOR,0,T);else O[0]=Re,O[1]=Je,O[2]=nn,O[3]=oe,st.clearBufferiv(st.COLOR,0,O)}else ht|=st.COLOR_BUFFER_BIT}if(j)ht|=st.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0);if(_t)ht|=st.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295);if(ht!==0)st.clear(ht)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(C){C.setRenderer(this),Q=C},this.dispose=function(){e.removeEventListener("webglcontextlost",se,!1),e.removeEventListener("webglcontextrestored",Oe,!1),e.removeEventListener("webglcontextcreationerror",Ke,!1),Jt.dispose(),qt.dispose(),Qt.dispose(),qe.dispose(),Ge.dispose(),An.dispose(),lt.dispose(),R.dispose(),Xt.dispose(),te.dispose(),Ft.dispose(),Ie.dispose(),Ie.removeEventListener("sessionstart",Ec),Ie.removeEventListener("sessionend",Ac),Gi.stop()};function se(C){C.preventDefault(),Js("WebGLRenderer: Context Lost."),at=!0}function Oe(){Js("WebGLRenderer: Context Restored."),at=!1;let C=un.autoReset,j=Rt.enabled,_t=Rt.autoUpdate,ht=Rt.needsUpdate,mt=Rt.type;Le(),un.autoReset=C,Rt.enabled=j,Rt.autoUpdate=_t,Rt.needsUpdate=ht,Rt.type=mt}function Ke(C){Ve("WebGLRenderer: A WebGL context could not be created. Reason: ",C.statusMessage)}function ae(C){let j=C.target;j.removeEventListener("dispose",ae),dn(j)}function dn(C){Cn(C),Ge.remove(C)}function Cn(C){let j=Ge.get(C).programs;if(j!==void 0){if(j.forEach(function(_t){Ft.releaseProgram(_t)}),C.isShaderMaterial)Ft.releaseShaderCache(C)}}this.renderBufferDirect=function(C,j,_t,ht,mt,jt){if(j===null)j=je;let _e=mt.isMesh&&mt.matrixWorld.determinantAffine()<0,Kt=wd(C,j,_t,ht,mt);ee.setMaterial(ht,_e);let oe=_t.index,Re=1;if(ht.wireframe===!0){if(oe=R.getWireframeAttribute(_t),oe===void 0)return;Re=2}let Je=_t.drawRange,nn=_t.attributes.position,xe=Je.start*Re,sn=(Je.start+Je.count)*Re;if(jt!==null)xe=Math.max(xe,jt.start*Re),sn=Math.min(sn,(jt.start+jt.count)*Re);if(oe!==null)xe=Math.max(xe,0),sn=Math.min(sn,oe.count);else if(nn!==void 0&&nn!==null)xe=Math.max(xe,0),sn=Math.min(sn,nn.count);let Mn=sn-xe;if(Mn<0||Mn===1/0)return;Xt.setup(mt,ht,Kt,_t,oe);let xn,fn=At;if(oe!==null)xn=G.get(oe),fn=St,fn.setIndex(xn);if(mt.isMesh)if(ht.wireframe===!0)ee.setLineWidth(ht.wireframeLinewidth*ln()),fn.setMode(st.LINES);else fn.setMode(st.TRIANGLES);else if(mt.isLine){let On=ht.linewidth;if(On===void 0)On=1;if(ee.setLineWidth(On*ln()),mt.isLineSegments)fn.setMode(st.LINES);else if(mt.isLineLoop)fn.setMode(st.LINE_LOOP);else fn.setMode(st.LINE_STRIP)}else if(mt.isPoints)fn.setMode(st.POINTS);else if(mt.isSprite)fn.setMode(st.TRIANGLES);if(mt.isBatchedMesh)if(!$e.get("WEBGL_multi_draw")){let{_multiDrawStarts:On,_multiDrawCounts:ye,_multiDrawCount:Wn}=mt,cn=oe?G.get(oe).bytesPerElement:1,Hi=Ge.get(ht).currentProgram.getUniforms();for(let Bn=0;Bn<Wn;Bn++)Hi.setValue(st,"_gl_DrawID",Bn),fn.render(On[Bn]/cn,ye[Bn])}else fn.renderMultiDraw(mt._multiDrawStarts,mt._multiDrawCounts,mt._multiDrawCount);else if(mt.isInstancedMesh)fn.renderInstances(xe,Mn,mt.count);else if(_t.isInstancedBufferGeometry){let On=_t._maxInstanceCount!==void 0?_t._maxInstanceCount:1/0,ye=Math.min(_t.instanceCount,On);fn.renderInstances(xe,Mn,ye)}else fn.render(xe,Mn)};function di(C,j,_t,ht){if(Q!==null&&C.isNodeMaterial)Q.setObject(ht,C);if(Yt===!0)xt.setState(C,_t,!1);if(C.transparent===!0&&C.side===P&&C.forceSinglePass===!1)C.side=Ze,C.needsUpdate=!0,Ds(C,j,ht),C.side=hn,C.needsUpdate=!0,Ds(C,j,ht),C.side=P;else Ds(C,j,ht)}this.compile=function(C,j,_t=null){if(_t===null)_t=C;if(Q!==null)Q.renderStart(C,j,_t);if(k=Qt.get(_t),k.init(j),E.push(k),_t.traverseVisible(function(mt){if(mt.isLight&&mt.layers.test(j.layers)){if(k.pushLight(mt),mt.castShadow)k.pushShadow(mt)}}),C!==_t)C.traverseVisible(function(mt){if(mt.isLight&&mt.layers.test(j.layers)){if(k.pushLight(mt),mt.castShadow)k.pushShadow(mt)}});if(k.setupLights(),Q!==null)Q.updateLights(k.state.lightsArray);if(fe=this.localClippingEnabled,Yt=xt.init(this.clippingPlanes,fe),Yt===!0)xt.setGlobalState(this.clippingPlanes,j);if(Q!==null)Rt.render(k.state.shadowsArray,_t,j);let ht=new Set;if(C.traverse(function(mt){if(!(mt.isMesh||mt.isPoints||mt.isLine||mt.isSprite))return;let jt=mt.material;if(jt)if(Array.isArray(jt))for(let _e=0;_e<jt.length;_e++){let Kt=jt[_e];di(Kt,_t,j,mt),ht.add(Kt)}else di(jt,_t,j,mt),ht.add(jt)}),k=E.pop(),Q!==null)Q.renderEnd();return ht},this.compileAsync=function(C,j,_t=null){let ht=this.compile(C,j,_t);return new Promise((mt)=>{function jt(){if(ht.forEach(function(_e){let oe=Ge.get(_e).currentProgram;if(oe===void 0||oe.isReady())ht.delete(_e)}),ht.size===0){mt(C);return}setTimeout(jt,10)}if($e.get("KHR_parallel_shader_compile")!==null)jt();else setTimeout(jt,10)})};let Ya=null;function Ed(C){if(Ya)Ya(C)}function Ec(){Gi.stop()}function Ac(){Gi.start()}let Gi=new od;if(Gi.setAnimationLoop(Ed),typeof self<"u")Gi.setContext(self);this.setAnimationLoop=function(C){Ya=C,Ie.setAnimationLoop(C),C===null?Gi.stop():Gi.start()},Ie.addEventListener("sessionstart",Ec),Ie.addEventListener("sessionend",Ac),this.render=function(C,j){if(j!==void 0&&j.isCamera!==!0){Ve("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(at===!0)return;if(Q!==null)Q.renderStart(C,j);let _t=Ie.enabled===!0&&Ie.isPresenting===!0,ht=N!==null&&(pt===null||_t)&&N.begin(Y,pt);if(C.matrixWorldAutoUpdate===!0)C.updateMatrixWorld();if(j.parent===null&&j.matrixWorldAutoUpdate===!0)j.updateMatrixWorld();if(Ie.enabled===!0&&Ie.isPresenting===!0&&(N===null||N.isCompositing()===!1)){if(Ie.cameraAutoUpdate===!0)Ie.updateCamera(j);j=Ie.getCamera()}if(C.isScene===!0)C.onBeforeRender(Y,C,j,pt);if(k=Qt.get(C,E.length),k.init(j),k.state.textureUnits=qe.getTextureUnits(),E.push(k),ue.multiplyMatrices(j.projectionMatrix,j.matrixWorldInverse),j.isArrayCamera)Wt.setFromArrayCamera(j);else Dt.setFromProjectionMatrix(ue,Al,j.reversedDepth);if(fe=this.localClippingEnabled,Yt=xt.init(this.clippingPlanes,fe),I=qt.get(C,W.length),I.init(),W.push(I),this.info.render.frame++,Ie.enabled===!0&&Ie.isPresenting===!0){let _e=Y.xr.getDepthSensingMesh();if(_e!==null)Za(_e,j,-1/0,Y.sortObjects)}if(Za(C,j,0,Y.sortObjects),I.finish(),Q!==null)Q.updateLights(k.state.lightsArray);if(Y.sortObjects===!0)I.sort(le,an);if(tn=Ie.enabled===!1||Ie.isPresenting===!1||Ie.hasDepthSensing()===!1,tn)Jt.addToRenderList(I,C);if(this.info.autoReset===!0)this.info.reset();if(Yt===!0)xt.beginShadows();let mt=k.state.shadowsArray;if(Rt.render(mt,C,j),Yt===!0)xt.endShadows();if((ht&&N.hasRenderPass())===!1){let _e=I.opaque,Kt=I.transmissive;if(k.setupLights(),j.isArrayCamera){let oe=j.cameras;if(Kt.length>0)for(let Re=0,Je=oe.length;Re<Je;Re++){let nn=oe[Re];Rc(_e,Kt,C,nn)}if(tn)Jt.render(C);for(let Re=0,Je=oe.length;Re<Je;Re++){let nn=oe[Re];wc(I,C,nn,nn.viewport)}}else{if(Kt.length>0)Rc(_e,Kt,C,j);if(tn)Jt.render(C);wc(I,C,j)}}if(pt!==null&&Et===0)qe.updateMultisampleRenderTarget(pt),qe.updateRenderTargetMipmap(pt);if(ht)N.end(Y);if(C.isScene===!0)C.onAfterRender(Y,C,j);if(Xt.resetDefaultState(),kt=-1,vt=null,E.pop(),E.length>0){if(k=E[E.length-1],qe.setTextureUnits(k.state.textureUnits),Yt===!0)xt.setGlobalState(Y.clippingPlanes,k.state.camera)}else k=null;if(W.pop(),W.length>0)I=W[W.length-1];else I=null;if(Q!==null)Q.renderEnd()};function Za(C,j,_t,ht){if(C.visible===!1)return;if(C.layers.test(j.layers)){if(C.isGroup)_t=C.renderOrder;else if(C.isLOD){if(C.autoUpdate===!0)C.update(j)}else if(C.isLight){if(k.pushLight(C),C.castShadow)k.pushShadow(C)}else if(C.isSprite){let _e=j.isArrayCamera?Wt:Dt;if(!C.frustumCulled||C.intersectsFrustum(_e)){if(ht)Pe.setFromMatrixPosition(C.matrixWorld).applyMatrix4(ue);let Kt=lt.update(C),oe=C.material;if(oe.visible)I.push(C,Kt,oe,_t,Pe.z,null,j)}}else if(C.isMesh||C.isLine||C.isPoints){let _e=j.isArrayCamera?Wt:Dt;if(!C.frustumCulled||C.intersectsFrustum(_e)){let Kt=lt.update(C),oe=C.material;if(ht){if(C.boundingSphere!==void 0){if(C.boundingSphere===null)C.computeBoundingSphere();Pe.copy(C.boundingSphere.center)}else{if(Kt.boundingSphere===null)Kt.computeBoundingSphere();Pe.copy(Kt.boundingSphere.center)}Pe.applyMatrix4(C.matrixWorld).applyMatrix4(ue)}if(Array.isArray(oe)){let Re=Kt.groups;for(let Je=0,nn=Re.length;Je<nn;Je++){let xe=Re[Je],sn=oe[xe.materialIndex];if(sn&&sn.visible)I.push(C,Kt,sn,_t,Pe.z,xe,j)}}else if(oe.visible)I.push(C,Kt,oe,_t,Pe.z,null,j)}}}let jt=C.children;for(let _e=0,Kt=jt.length;_e<Kt;_e++)Za(jt[_e],j,_t,ht)}function wc(C,j,_t,ht){let{opaque:mt,transmissive:jt,transparent:_e}=C;if(k.setupLightsView(_t),Yt===!0)xt.setGlobalState(Y.clippingPlanes,_t);if(ht)ee.viewport(It.copy(ht));if(mt.length>0)Tr(mt,j,_t);if(jt.length>0)Tr(jt,j,_t);if(_e.length>0)Tr(_e,j,_t);ee.buffers.depth.setTest(!0),ee.buffers.depth.setMask(!0),ee.buffers.color.setMask(!0),ee.setPolygonOffset(!1)}function Rc(C,j,_t,ht){if((_t.isScene===!0?_t.overrideMaterial:null)!==null)return;if(k.state.transmissionRenderTarget[ht.id]===void 0){let xe=$e.has("EXT_color_buffer_half_float")||$e.has("EXT_color_buffer_float");k.state.transmissionRenderTarget[ht.id]=new et(1,1,{generateMipmaps:!0,type:xe?Pt:Ct,minFilter:Te,samples:Math.max(4,Sn.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:ne.workingColorSpace})}let jt=k.state.transmissionRenderTarget[ht.id],_e=ht.viewport||It;jt.setSize(_e.z*Y.transmissionResolutionScale,_e.w*Y.transmissionResolutionScale);let Kt=Y.getRenderTarget(),oe=Y.getActiveCubeFace(),Re=Y.getActiveMipmapLevel();if(Y.setRenderTarget(jt),Y.getClearColor(wt),zt=Y.getClearAlpha(),zt<1)Y.setClearColor(16777215,.5);if(Y.clear(),tn)Jt.render(_t);let Je=Y.toneMapping;Y.toneMapping=ci;let nn=ht.viewport;if(ht.viewport!==void 0)ht.viewport=void 0;if(k.setupLightsView(ht),Yt===!0)xt.setGlobalState(Y.clippingPlanes,ht);if(Tr(C,_t,ht),qe.updateMultisampleRenderTarget(jt),qe.updateRenderTargetMipmap(jt),$e.has("WEBGL_multisampled_render_to_texture")===!1){let xe=!1;for(let sn=0,Mn=j.length;sn<Mn;sn++){let xn=j[sn],{object:fn,geometry:On,material:ye,group:Wn}=xn;if(ye.side===P&&fn.layers.test(ht.layers)){let cn=ye.side;ye.side=Ze,ye.needsUpdate=!0,Cc(fn,_t,ht,On,ye,Wn),ye.side=cn,ye.needsUpdate=!0,xe=!0}}if(xe===!0)qe.updateMultisampleRenderTarget(jt),qe.updateRenderTargetMipmap(jt)}if(Y.setRenderTarget(Kt,oe,Re),Y.setClearColor(wt,zt),nn!==void 0)ht.viewport=nn;Y.toneMapping=Je}function Tr(C,j,_t){let ht=j.isScene===!0?j.overrideMaterial:null;for(let mt=0,jt=C.length;mt<jt;mt++){let _e=C[mt],{object:Kt,geometry:oe,group:Re}=_e,Je=_e.material;if(Je.allowOverride===!0&&ht!==null)Je=ht;if(Kt.layers.test(_t.layers))Cc(Kt,j,_t,oe,Je,Re)}}function Cc(C,j,_t,ht,mt,jt){if(Q!==null&&mt.isNodeMaterial)Q.setObject(C,mt);if(C.onBeforeRender(Y,j,_t,ht,mt,jt),C.modelViewMatrix.multiplyMatrices(_t.matrixWorldInverse,C.matrixWorld),C.normalMatrix.getNormalMatrix(C.modelViewMatrix),mt.onBeforeRender(Y,j,_t,ht,C,jt),mt.transparent===!0&&mt.side===P&&mt.forceSinglePass===!1)mt.side=Ze,mt.needsUpdate=!0,Y.renderBufferDirect(_t,j,ht,mt,C,jt),mt.side=hn,mt.needsUpdate=!0,Y.renderBufferDirect(_t,j,ht,mt,C,jt),mt.side=P;else Y.renderBufferDirect(_t,j,ht,mt,C,jt);C.onAfterRender(Y,j,_t,ht,mt,jt)}function Ic(C){let j=0;for(let _t of C)if(_t.texture!==null)j++;return j}function Ds(C,j,_t){if(j.isScene!==!0)j=je;let ht=Ge.get(C),mt=k.state.lights,jt=k.state.shadowsArray,_e=mt.state.version,Kt=Ft.getParameters(C,mt.state,jt,j,_t,k.state.lightProbeGridArray),oe=Ft.getProgramCacheKey(Kt),Re=ht.programs;ht.environment=C.isMeshStandardMaterial||C.isMeshLambertMaterial||C.isMeshPhongMaterial?j.environment:null,ht.fog=j.fog;let Je=C.isMeshStandardMaterial||C.isMeshLambertMaterial&&!C.envMap||C.isMeshPhongMaterial&&!C.envMap;if(ht.envMap=An.get(C.envMap||ht.environment,Je),ht.envMapRotation=ht.environment!==null&&C.envMap===null?j.environmentRotation:C.envMapRotation,Re===void 0)C.addEventListener("dispose",ae),Re=new Map,ht.programs=Re,ht.programVariants=new Map;let nn=Re.get(oe);if(nn!==void 0){if(ht.currentProgram===nn&&ht.lightsStateVersion===_e)return Lc(C,Kt),nn}else{if(Kt.uniforms=Ft.getUniforms(C),Q!==null&&C.isNodeMaterial)Q.build(C,_t,Kt);C.onBeforeCompile(Kt,Y),nn=Ft.acquireProgram(Kt,oe),Re.set(oe,nn),ht.uniforms=Kt.uniforms}let xe=ht.uniforms;if(!C.isShaderMaterial&&!C.isRawShaderMaterial||C.clipping===!0)xe.clippingPlanes=xt.uniform;if(Lc(C,Kt),ht.needsLights=Cd(C),ht.lightsStateVersion=_e,ht.needsLights)xe.ambientLightColor.value=mt.state.ambient,xe.lightProbe.value=mt.state.probe,xe.sunLights.value=mt.state.sun,xe.sunLightShadows.value=mt.state.sunShadow,xe.directionalLights.value=mt.state.directional,xe.directionalLightShadows.value=mt.state.directionalShadow,xe.spotLights.value=mt.state.spot,xe.spotLightShadows.value=mt.state.spotShadow,xe.rectAreaLights.value=mt.state.rectArea,xe.ltc_1.value=mt.state.rectAreaLTC1,xe.ltc_2.value=mt.state.rectAreaLTC2,xe.pointLights.value=mt.state.point,xe.pointLightShadows.value=mt.state.pointShadow,xe.hemisphereLights.value=mt.state.hemi,xe.sunShadowMatrix.value=mt.state.sunShadowMatrix,xe.sunShadowCascade.value=mt.state.sunShadowCascade,xe.directionalShadowMatrix.value=mt.state.directionalShadowMatrix,xe.spotLightMatrix.value=mt.state.spotLightMatrix,xe.spotLightMap.value=mt.state.spotLightMap,xe.pointShadowMatrix.value=mt.state.pointShadowMatrix;return ht.numLightProbeGrids=Ic(k.state.lightProbeGridArray),ht.currentProgram=nn,ht.uniformsList=null,nn}function Ad(C,j,_t,ht,mt){let jt=Ge.get(C),_e=jt.currentProgram.id+","+ht+","+mt,Kt=jt.programVariants.get(_e);if(Kt===void 0)Kt=Ds(C,j,_t),jt.programVariants.set(_e,Kt);else jt.currentProgram=Kt,jt.uniformsList=null,jt.outputColorSpace=ht,jt.toneMapping=mt;return Kt}function Pc(C){if(C.uniformsList===null){let j=C.currentProgram.getUniforms();C.uniformsList=Mr.seqWithValue(j.seq,C.uniforms)}return C.uniformsList}function Lc(C,j){let _t=Ge.get(C);_t.outputColorSpace=j.outputColorSpace,_t.batching=j.batching,_t.batchingColor=j.batchingColor,_t.instancing=j.instancing,_t.instancingColor=j.instancingColor,_t.instancingMorph=j.instancingMorph,_t.skinning=j.skinning,_t.morphTargets=j.morphTargets,_t.morphNormals=j.morphNormals,_t.morphColors=j.morphColors,_t.morphTargetsCount=j.morphTargetsCount,_t.numClippingPlanes=j.numClippingPlanes,_t.numIntersection=j.numClipIntersection,_t.vertexAlphas=j.vertexAlphas,_t.vertexTangents=j.vertexTangents,_t.toneMapping=j.toneMapping}function wd(C,j,_t,ht,mt){if(j.isScene!==!0)j=je;qe.resetTextureUnits();let jt=j.fog,_e=ht.isMeshStandardMaterial||ht.isMeshLambertMaterial||ht.isMeshPhongMaterial?j.environment:null,Kt=pt===null?Y.outputColorSpace:pt.isXRRenderTarget===!0?pt.texture.colorSpace:ne.workingColorSpace,oe=ht.isMeshStandardMaterial||ht.isMeshLambertMaterial&&!ht.envMap||ht.isMeshPhongMaterial&&!ht.envMap,Re=An.get(ht.envMap||_e,oe),Je=ht.vertexColors===!0&&!!_t.attributes.color&&_t.attributes.color.itemSize===4,nn=!!_t.attributes.tangent&&(!!ht.normalMap||ht.anisotropy>0),xe=!!_t.morphAttributes.position,sn=!!_t.morphAttributes.normal,Mn=!!_t.morphAttributes.color,xn=ci;if(ht.toneMapped){if(pt===null||pt.isXRRenderTarget===!0)xn=Y.toneMapping}let fn=_t.morphAttributes.position||_t.morphAttributes.normal||_t.morphAttributes.color,On=fn!==void 0?fn.length:0,ye=Ge.get(ht),Wn=k.state.lights;if(Yt===!0){if(fe===!0||C!==vt){let vn=C===vt&&ht.id===kt;xt.setState(ht,C,vn)}}let cn=!1,Hi=!1;if(ht.version===ye.__version){if(ye.needsLights&&ye.lightsStateVersion!==Wn.state.version)cn=!0;else if(mt.isBatchedMesh&&ye.batching===!1)cn=!0;else if(!mt.isBatchedMesh&&ye.batching===!0)cn=!0;else if(mt.isBatchedMesh&&ye.batchingColor===!0&&mt._colorsTexture===null)cn=!0;else if(mt.isBatchedMesh&&ye.batchingColor===!1&&mt._colorsTexture!==null)cn=!0;else if(mt.isInstancedMesh&&ye.instancing===!1)cn=!0;else if(!mt.isInstancedMesh&&ye.instancing===!0)cn=!0;else if(mt.isSkinnedMesh&&ye.skinning===!1)cn=!0;else if(!mt.isSkinnedMesh&&ye.skinning===!0)cn=!0;else if(mt.isInstancedMesh&&ye.instancingColor===!0&&mt.instanceColor===null)cn=!0;else if(mt.isInstancedMesh&&ye.instancingColor===!1&&mt.instanceColor!==null)cn=!0;else if(mt.isInstancedMesh&&ye.instancingMorph===!0&&mt.morphTexture===null)cn=!0;else if(mt.isInstancedMesh&&ye.instancingMorph===!1&&mt.morphTexture!==null)cn=!0;else if(ye.envMap!==Re)cn=!0;else if(ht.fog===!0&&ye.fog!==jt)cn=!0;else if(ye.numClippingPlanes!==void 0&&(ye.numClippingPlanes!==xt.numPlanes||ye.numIntersection!==xt.numIntersection))cn=!0;else if(ye.vertexAlphas!==Je)cn=!0;else if(ye.vertexTangents!==nn)cn=!0;else if(ye.morphTargets!==xe)cn=!0;else if(ye.morphNormals!==sn)cn=!0;else if(ye.morphColors!==Mn)cn=!0;else if(ye.morphTargetsCount!==On)cn=!0;else if(ye.numLightProbeGrids!==Ic(k.state.lightProbeGridArray))cn=!0;else if(ye.outputColorSpace!==Kt||ye.toneMapping!==xn)Hi=!0}else cn=!0,ye.__version=ht.version;let Bn=ye.currentProgram;if(cn===!0||Hi===!0){if(Bn=Hi===!0?Ad(ht,j,mt,Kt,xn):Ds(ht,j,mt),Q&&ht.isNodeMaterial)Q.onUpdateProgram(ht,Bn,ye)}let Er=!1,Mi=!1,Wi=!1,on=Bn.getUniforms(),Fn=ye.uniforms;if(ee.useProgram(Bn.program))Er=!0,Mi=!0,Wi=!0;if(ht.id!==kt)kt=ht.id,Mi=!0;if(Er||vt!==C){if(ee.buffers.depth.getReversed()&&C.reversedDepth!==!0)C._reversedDepth=!0,C.updateProjectionMatrix();on.setValue(st,"projectionMatrix",C.projectionMatrix),on.setValue(st,"viewMatrix",C.matrixWorldInverse);let Dn=on.map.cameraPosition;if(Dn!==void 0)Dn.setValue(st,ze.setFromMatrixPosition(C.matrixWorld));if(Sn.logarithmicDepthBuffer)on.setValue(st,"logDepthBufFC",2/(Math.log(C.far+1)/Math.LN2));if(ht.isMeshPhongMaterial||ht.isMeshToonMaterial||ht.isMeshLambertMaterial||ht.isMeshBasicMaterial||ht.isMeshStandardMaterial||ht.isShaderMaterial)on.setValue(st,"isOrthographic",C.isOrthographicCamera===!0);if(vt!==C)vt=C,Mi=!0,Wi=!0}if(ye.needsLights){if(Wn.state.sunShadowMap.length>0)on.setValue(st,"sunShadowMap",Wn.state.sunShadowMap,qe);if(Wn.state.directionalShadowMap.length>0)on.setValue(st,"directionalShadowMap",Wn.state.directionalShadowMap,qe);if(Wn.state.spotShadowMap.length>0)on.setValue(st,"spotShadowMap",Wn.state.spotShadowMap,qe);if(Wn.state.pointShadowMap.length>0)on.setValue(st,"pointShadowMap",Wn.state.pointShadowMap,qe)}if(mt.isSkinnedMesh){on.setOptional(st,mt,"bindMatrix"),on.setOptional(st,mt,"bindMatrixInverse");let vn=mt.skeleton;if(vn){if(vn.boneTexture===null)vn.computeBoneTexture();on.setValue(st,"boneTexture",vn.boneTexture,qe)}}if(mt.isBatchedMesh){if(on.setOptional(st,mt,"batchingTexture"),on.setValue(st,"batchingTexture",mt._matricesTexture,qe),on.setOptional(st,mt,"batchingIdTexture"),on.setValue(st,"batchingIdTexture",mt._indirectTexture,qe),on.setOptional(st,mt,"batchingColorTexture"),mt._colorsTexture!==null)on.setValue(st,"batchingColorTexture",mt._colorsTexture,qe)}let Qn=_t.morphAttributes;if(Qn.position!==void 0||Qn.normal!==void 0||Qn.color!==void 0)J.update(mt,_t,Bn);if(Mi||ye.receiveShadow!==mt.receiveShadow)ye.receiveShadow=mt.receiveShadow,on.setValue(st,"receiveShadow",mt.receiveShadow);if((ht.isMeshStandardMaterial||ht.isMeshLambertMaterial||ht.isMeshPhongMaterial)&&ht.envMap===null&&j.environment!==null)Fn.envMapIntensity.value=j.environmentIntensity;if(Fn.dfgLUT!==void 0)Fn.dfgLUT.value=Q0();if(Mi){if(on.setValue(st,"toneMappingExposure",Y.toneMappingExposure),ye.needsLights)Rd(Fn,Wi);if(jt&&ht.fog===!0)Ut.refreshFogUniforms(Fn,jt);if(Ut.refreshMaterialUniforms(Fn,ht,Ue,De,k.state.transmissionRenderTarget[C.id]),ye.needsLights&&ye.numLightProbeGrids>0){let vn=D,Dn=0;for(let fi of k.state.lightProbeGridArray){if(fi.texture===null)continue;vn.textures[Dn]=fi.texture,vn.min[Dn]=fi.boundingBox.min,vn.max[Dn]=fi.boundingBox.max,vn.resolution[Dn]=fi.resolution,Dn++}for(let fi in vn)vn[fi].length=Dn;Fn.probesSH.value=vn.textures,Fn.probesMin.value=vn.min,Fn.probesMax.value=vn.max,Fn.probesResolution.value=vn.resolution}Mr.upload(st,Pc(ye),Fn,qe)}if(ht.isShaderMaterial&&ht.uniformsNeedUpdate===!0)Mr.upload(st,Pc(ye),Fn,qe),ht.uniformsNeedUpdate=!1;if(ht.isSpriteMaterial)on.setValue(st,"center",mt.center);if(on.setValue(st,"modelViewMatrix",mt.modelViewMatrix),on.setValue(st,"normalMatrix",mt.normalMatrix),on.setValue(st,"modelMatrix",mt.matrixWorld),ht.uniformsGroups!==void 0){let vn=ht.uniformsGroups;for(let Dn=0,fi=vn.length;Dn<fi;Dn++){let Dc=vn[Dn];te.update(Dc,Bn),te.bind(Dc,Bn)}}return Bn}function Rd(C,j){C.ambientLightColor.needsUpdate=j,C.lightProbe.needsUpdate=j,C.sunLights.needsUpdate=j,C.sunLightShadows.needsUpdate=j,C.directionalLights.needsUpdate=j,C.directionalLightShadows.needsUpdate=j,C.pointLights.needsUpdate=j,C.pointLightShadows.needsUpdate=j,C.spotLights.needsUpdate=j,C.spotLightShadows.needsUpdate=j,C.rectAreaLights.needsUpdate=j,C.hemisphereLights.needsUpdate=j}function Cd(C){return C.isMeshLambertMaterial||C.isMeshToonMaterial||C.isMeshPhongMaterial||C.isMeshStandardMaterial||C.isShadowMaterial||C.isShaderMaterial&&C.lights===!0}this.getActiveCubeFace=function(){return Mt},this.getActiveMipmapLevel=function(){return Et},this.getRenderTarget=function(){return pt},this.setRenderTargetTextures=function(C,j,_t){let ht=Ge.get(C);if(ht.__autoAllocateDepthBuffer=C.resolveDepthBuffer===!1,ht.__autoAllocateDepthBuffer===!1)ht.__useRenderToTexture=!1;Ge.get(C.texture).__webglTexture=j,Ge.get(C.depthTexture).__webglTexture=ht.__autoAllocateDepthBuffer?void 0:_t,ht.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(C,j){let _t=Ge.get(C);_t.__webglFramebuffer=j,_t.__useDefaultFramebuffer=j===void 0},this.setRenderTarget=function(C,j=0,_t=0){pt=C,Mt=j,Et=_t;let ht=null,mt=!1,jt=!1;if(C){let Kt=Ge.get(C);if(Kt.__useDefaultFramebuffer!==void 0){ee.bindFramebuffer(st.FRAMEBUFFER,Kt.__webglFramebuffer),It.copy(C.viewport),Ot.copy(C.scissor),de=C.scissorTest,ee.viewport(It),ee.scissor(Ot),ee.setScissorTest(de),kt=-1;return}else if(Kt.__webglFramebuffer===void 0)qe.setupRenderTarget(C);else if(Kt.__hasExternalTextures)qe.rebindTextures(C,Ge.get(C.texture).__webglTexture,Ge.get(C.depthTexture).__webglTexture);else if(C.depthBuffer){let Je=C.depthTexture;if(Kt.__boundDepthTexture!==Je){if(Je!==null&&Ge.has(Je)&&(C.width!==Je.image.width||C.height!==Je.image.height))throw Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");qe.setupDepthRenderbuffer(C)}}let oe=C.texture;if(oe.isData3DTexture||oe.isDataArrayTexture||oe.isCompressedArrayTexture)jt=!0;let Re=Ge.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget){if(Array.isArray(Re[j]))ht=Re[j][_t];else ht=Re[j];mt=!0}else if(C.samples>0&&qe.useMultisampledRTT(C)===!1)ht=Ge.get(C).__webglMultisampledFramebuffer;else if(Array.isArray(Re))ht=Re[_t];else ht=Re;It.copy(C.viewport),Ot.copy(C.scissor),de=C.scissorTest}else It.copy(Qe).multiplyScalar(Ue).floor(),Ot.copy(We).multiplyScalar(Ue).floor(),de=rn;if(_t!==0)ht=gt;if(ee.bindFramebuffer(st.FRAMEBUFFER,ht))ee.drawBuffers(C,ht);if(ee.viewport(It),ee.scissor(Ot),ee.setScissorTest(de),mt){let Kt=Ge.get(C.texture);st.framebufferTexture2D(st.FRAMEBUFFER,st.COLOR_ATTACHMENT0,st.TEXTURE_CUBE_MAP_POSITIVE_X+j,Kt.__webglTexture,_t)}else if(jt){let Kt=j;for(let oe=0;oe<C.textures.length;oe++){let Re=Ge.get(C.textures[oe]);st.framebufferTextureLayer(st.FRAMEBUFFER,st.COLOR_ATTACHMENT0+oe,Re.__webglTexture,_t,Kt)}}else if(C!==null&&_t!==0){let Kt=Ge.get(C.texture);st.framebufferTexture2D(st.FRAMEBUFFER,st.COLOR_ATTACHMENT0,st.TEXTURE_2D,Kt.__webglTexture,_t)}kt=-1};function Nc(C){let j=Ge.get(C);if(j.__readFormat!==C.format||j.__readType!==C.type)j.__readFormat=C.format,j.__readType=C.type,j.__formatReadable=Sn.textureFormatReadable(C.format),j.__typeReadable=Sn.textureTypeReadable(C.type);return j}if(this.readRenderTargetPixels=function(C,j,_t,ht,mt,jt,_e,Kt=0){if(!(C&&C.isWebGLRenderTarget)){Ve("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let oe=Ge.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&_e!==void 0){if(oe=oe[_e],Array.isArray(oe))oe=oe[0]}if(oe){ee.bindFramebuffer(st.FRAMEBUFFER,oe);try{let Re=C.textures[Kt],{format:Je,type:nn}=Re;if(C.textures.length>1)st.readBuffer(st.COLOR_ATTACHMENT0+Kt);let xe=Nc(Re);if(xe.__formatReadable===!1){Ve("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(xe.__typeReadable===!1){Ve("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}if(j>=0&&j<=C.width-ht&&(_t>=0&&_t<=C.height-mt))st.readPixels(j,_t,ht,mt,Gt.convert(Je),Gt.convert(nn),jt)}finally{let Re=pt!==null?Ge.get(pt).__webglFramebuffer:null;ee.bindFramebuffer(st.FRAMEBUFFER,Re)}}},this.readRenderTargetPixelsAsync=async function(C,j,_t,ht,mt,jt,_e,Kt=0){if(!(C&&C.isWebGLRenderTarget))throw Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let oe=Ge.get(C).__webglFramebuffer;if(C.isWebGLCubeRenderTarget&&_e!==void 0){if(oe=oe[_e],Array.isArray(oe))oe=oe[0]}if(oe)if(j>=0&&j<=C.width-ht&&(_t>=0&&_t<=C.height-mt)){ee.bindFramebuffer(st.FRAMEBUFFER,oe);let Re=C.textures[Kt],{format:Je,type:nn}=Re;if(C.textures.length>1)st.readBuffer(st.COLOR_ATTACHMENT0+Kt);let xe=Nc(Re);if(xe.__formatReadable===!1)throw Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(xe.__typeReadable===!1)throw Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let sn=st.createBuffer();st.bindBuffer(st.PIXEL_PACK_BUFFER,sn),st.bufferData(st.PIXEL_PACK_BUFFER,jt.byteLength,st.STREAM_READ),st.readPixels(j,_t,ht,mt,Gt.convert(Je),Gt.convert(nn),0),st.bindBuffer(st.PIXEL_PACK_BUFFER,null);let Mn=pt!==null?Ge.get(pt).__webglFramebuffer:null;ee.bindFramebuffer(st.FRAMEBUFFER,Mn);let xn=st.fenceSync(st.SYNC_GPU_COMMANDS_COMPLETE,0);return st.flush(),await yu(st,xn,4),st.bindBuffer(st.PIXEL_PACK_BUFFER,sn),st.getBufferSubData(st.PIXEL_PACK_BUFFER,0,jt),st.bindBuffer(st.PIXEL_PACK_BUFFER,null),st.deleteBuffer(sn),st.deleteSync(xn),jt}else throw Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(C,j=null,_t=0){let ht=Math.pow(2,-_t),mt=Math.floor(C.image.width*ht),jt=Math.floor(C.image.height*ht),_e=j!==null?j.x:0,Kt=j!==null?j.y:0;qe.setTexture2D(C,0),st.copyTexSubImage2D(st.TEXTURE_2D,_t,0,0,_e,Kt,mt,jt),ee.unbindTexture()},this.copyTextureToTexture=function(C,j,_t=null,ht=null,mt=0,jt=0){let _e,Kt,oe,Re,Je,nn,xe,sn,Mn,xn=C.isCompressedTexture?C.mipmaps[jt]:C.image;if(_t!==null)_e=_t.max.x-_t.min.x,Kt=_t.max.y-_t.min.y,oe=_t.isBox3?_t.max.z-_t.min.z:1,Re=_t.min.x,Je=_t.min.y,nn=_t.isBox3?_t.min.z:0;else{let on=Math.pow(2,-mt);if(_e=Math.floor(xn.width*on),Kt=Math.floor(xn.height*on),C.isDataArrayTexture)oe=xn.depth;else if(C.isData3DTexture)oe=Math.floor(xn.depth*on);else oe=1;Re=0,Je=0,nn=0}if(ht!==null)xe=ht.x,sn=ht.y,Mn=ht.z;else xe=0,sn=0,Mn=0;let fn=Gt.convert(j.format),On=Gt.convert(j.type),ye;if(j.isData3DTexture)qe.setTexture3D(j,0),ye=st.TEXTURE_3D;else if(j.isDataArrayTexture||j.isCompressedArrayTexture)qe.setTexture2DArray(j,0),ye=st.TEXTURE_2D_ARRAY;else qe.setTexture2D(j,0),ye=st.TEXTURE_2D;ee.activeTexture(st.TEXTURE0),ee.pixelStorei(st.UNPACK_FLIP_Y_WEBGL,j.flipY),ee.pixelStorei(st.UNPACK_PREMULTIPLY_ALPHA_WEBGL,j.premultiplyAlpha),ee.pixelStorei(st.UNPACK_ALIGNMENT,j.unpackAlignment);let Wn=ee.getParameter(st.UNPACK_ROW_LENGTH),cn=ee.getParameter(st.UNPACK_IMAGE_HEIGHT),Hi=ee.getParameter(st.UNPACK_SKIP_PIXELS),Bn=ee.getParameter(st.UNPACK_SKIP_ROWS),Er=ee.getParameter(st.UNPACK_SKIP_IMAGES);ee.pixelStorei(st.UNPACK_ROW_LENGTH,xn.width),ee.pixelStorei(st.UNPACK_IMAGE_HEIGHT,xn.height),ee.pixelStorei(st.UNPACK_SKIP_PIXELS,Re),ee.pixelStorei(st.UNPACK_SKIP_ROWS,Je),ee.pixelStorei(st.UNPACK_SKIP_IMAGES,nn);let Mi=C.isDataArrayTexture||C.isData3DTexture,Wi=j.isDataArrayTexture||j.isData3DTexture;if(C.isDepthTexture){let on=Ge.get(C),Fn=Ge.get(j),Qn=Ge.get(on.__renderTarget),vn=Ge.get(Fn.__renderTarget);ee.bindFramebuffer(st.READ_FRAMEBUFFER,Qn.__webglFramebuffer),ee.bindFramebuffer(st.DRAW_FRAMEBUFFER,vn.__webglFramebuffer);for(let Dn=0;Dn<oe;Dn++){if(Mi)st.framebufferTextureLayer(st.READ_FRAMEBUFFER,st.COLOR_ATTACHMENT0,Ge.get(C).__webglTexture,mt,nn+Dn),st.framebufferTextureLayer(st.DRAW_FRAMEBUFFER,st.COLOR_ATTACHMENT0,Ge.get(j).__webglTexture,jt,Mn+Dn);st.blitFramebuffer(Re,Je,Re+_e,Je+Kt,xe,sn,xe+_e,sn+Kt,st.DEPTH_BUFFER_BIT,st.NEAREST)}ee.bindFramebuffer(st.READ_FRAMEBUFFER,null),ee.bindFramebuffer(st.DRAW_FRAMEBUFFER,null)}else if(mt!==0||C.isRenderTargetTexture||Ge.has(C)){let on=Ge.get(C),Fn=Ge.get(j);ee.bindFramebuffer(st.READ_FRAMEBUFFER,Nt),ee.bindFramebuffer(st.DRAW_FRAMEBUFFER,q);for(let Qn=0;Qn<oe;Qn++){if(Mi)st.framebufferTextureLayer(st.READ_FRAMEBUFFER,st.COLOR_ATTACHMENT0,on.__webglTexture,mt,nn+Qn);else st.framebufferTexture2D(st.READ_FRAMEBUFFER,st.COLOR_ATTACHMENT0,st.TEXTURE_2D,on.__webglTexture,mt);if(Wi)st.framebufferTextureLayer(st.DRAW_FRAMEBUFFER,st.COLOR_ATTACHMENT0,Fn.__webglTexture,jt,Mn+Qn);else st.framebufferTexture2D(st.DRAW_FRAMEBUFFER,st.COLOR_ATTACHMENT0,st.TEXTURE_2D,Fn.__webglTexture,jt);if(mt!==0)st.blitFramebuffer(Re,Je,Re+_e,Je+Kt,xe,sn,xe+_e,sn+Kt,st.COLOR_BUFFER_BIT,st.NEAREST);else if(Wi)st.copyTexSubImage3D(ye,jt,xe,sn,Mn+Qn,Re,Je,_e,Kt);else st.copyTexSubImage2D(ye,jt,xe,sn,Re,Je,_e,Kt)}ee.bindFramebuffer(st.READ_FRAMEBUFFER,null),ee.bindFramebuffer(st.DRAW_FRAMEBUFFER,null)}else if(Wi)if(C.isDataTexture||C.isData3DTexture)st.texSubImage3D(ye,jt,xe,sn,Mn,_e,Kt,oe,fn,On,xn.data);else if(j.isCompressedArrayTexture)st.compressedTexSubImage3D(ye,jt,xe,sn,Mn,_e,Kt,oe,fn,xn.data);else st.texSubImage3D(ye,jt,xe,sn,Mn,_e,Kt,oe,fn,On,xn);else if(C.isDataTexture)st.texSubImage2D(st.TEXTURE_2D,jt,xe,sn,_e,Kt,fn,On,xn.data);else if(C.isCompressedTexture)st.compressedTexSubImage2D(st.TEXTURE_2D,jt,xe,sn,xn.width,xn.height,fn,xn.data);else st.texSubImage2D(st.TEXTURE_2D,jt,xe,sn,_e,Kt,fn,On,xn);if(ee.pixelStorei(st.UNPACK_ROW_LENGTH,Wn),ee.pixelStorei(st.UNPACK_IMAGE_HEIGHT,cn),ee.pixelStorei(st.UNPACK_SKIP_PIXELS,Hi),ee.pixelStorei(st.UNPACK_SKIP_ROWS,Bn),ee.pixelStorei(st.UNPACK_SKIP_IMAGES,Er),jt===0&&j.generateMipmaps===!0&&j.mipmapsAutoUpdate===!0)st.generateMipmap(ye);ee.unbindTexture()},this.initRenderTarget=function(C){if(Ge.get(C).__webglFramebuffer===void 0)qe.setupRenderTarget(C)},this.initTexture=function(C){if(C.isCubeTexture)qe.setTextureCube(C,0);else if(C.isData3DTexture)qe.setTexture3D(C,0);else if(C.isDataArrayTexture||C.isCompressedArrayTexture)qe.setTexture2DArray(C,0);else qe.setTexture2D(C,0);ee.unbindTexture()},this.resetState=function(){Mt=0,Et=0,pt=null,ee.reset(),Xt.reset()},typeof __THREE_DEVTOOLS__<"u")__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Al}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;let e=this.getContext();e.drawingBufferColorSpace=ne._getDrawingBufferColorSpace(t),e.unpackColorSpace=ne._getUnpackColorSpace()}}
export{rr,or,sr,jr,$l,hn,Ze,P,ar,ki,lr,Gr,Zr,cr,da,Kl,Pn,ns,Ee,mn,Jl,Zt,ql,$r,ie,is,Te,Ct,Pt,Ql,ct,Ln,rs,Ai,Ui,fa,ha,ma,pa,Iu,ec,Wu,ga,os,Ci,ce,ut,ss,Ou,H,a,we,i,F,ne,Z,B,et,ii,u,Bt,he,M,f,ba,Ye,tt,w,m,U,K,h,pn,Me,Se,nt,it,V,l,tc,ya,ve,va,Yn,ke,dt,Kr,Ae,bt,Ne,Nn,gn,He,bn,en,Lt,ur,Pi,xa,wa,Sa,Vt,dr,Li,nc,ic,Ea,me,z,Be,Tt,yt,rc,Yi,fr,hr,Jr,oc,ri,as,sc,qr,In,$t,Qr,re,ac,oi,rt,ot,lc,mr,cc,uc,be,eo,dc,pe,pr,fc,Fe,hc,mc,X,_,Ht,Ni,ft};
