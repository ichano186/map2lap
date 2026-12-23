import {useId, useRef} from "react";
import {createPortal} from "react-dom";
import {DESIGN_GROUPS, designKey, SONG_DESIGNS, type SongDesign} from "../musicSettings";
import {worlds} from "../designCatalog";
import {Icon} from "./StudioIcons";
import styles from "./DesignPicker.module.css";

// Small landscape illustrations stay legible in the chooser and in the compact sidebar.
function Silhouette({world}:{world:SongDesign}) {
  const {shape,colours:[,haze,far,mid,ink,light]}=worlds[world].illustration;
  switch (shape) {
    case "alpine": case "ice": return <>
      <path fill={far} d="M0 50L30 30 49 41 83 11 109 40 122 30 157 58 200 30V96H0Z"/>
      <path fill="#f3ffff" d="M59 32L83 11 102 32 88 26 84 32 79 25Z M112 38L122 30 138 43 123 38Z"/>
      <path fill={mid} d="M0 52L24 42 98 67 156 44 185 50 200 37V96H0Z"/>
      {shape==="ice" ? <path fill="#c6f5ff" d="M0 86L12 50 29 62 39 34 57 72 110 64 105 85 143 68 155 82 178 23 200 58V96H0Z"/> :
        <path fill={ink} d="M20 78L28 59H24L33 38 41 59H37L45 78M43 79L54 54 65 79M139 76L152 47H147L159 25 171 47H166L178 76M175 72L185 47 196 72Z"/>}
    </>;
    case "norway": return <>
      <path fill={far} d="M0 58L20 30 34 45 62 16 88 52 112 62 136 44 158 26 176 47 186 38 200 52V96H0Z"/>
      <path fill={light} d="M20 30L29 40 22 37 14 39Z M62 16L76 36 65 30 51 32Z M158 26L168 38 159 35 147 37Z"/>
      <path stroke={haze} strokeWidth="6" opacity=".8" fill="none" strokeLinecap="round" d="M16 17Q44 3 80 12T142 7T190 15"/>
      {[[18,69],[42,71],[150,73],[174,68]].map(([x,y])=><g key={x} transform={"translate("+x+" "+y+")"}>
        <path fill={mid} d="M0 0V-13L8 -21 16 -13V0Z"/>
        <path fill={light} d="M-2 -12L8 -23 18 -12 15 -11 8 -18 1 -11Z"/>
        <path fill="#ffc46a" d="M6 -12H10V-8H6Z"/>
      </g>)}
    </>;
    case "redwood": return <>
      <path fill={far} d="M0 40L8 14 16 40 26 6 36 40 48 20 58 40 70 8 82 40 96 18 108 40 122 4 134 40 146 16 158 40 172 8 184 40 192 22 200 36V96H0Z"/>
      <path fill={light} opacity=".35" d="M120 0L60 96H92L134 0Z M160 0L122 96H146L170 0Z"/>
      <path fill={mid} d="M0 80Q50 70 100 76T200 72V96H0Z"/>
      <path fill={ink} d="M12 0H28L32 84 38 92H2L8 84Z M174 0H190L194 82 200 90V94H162L170 82Z M62 0H71L74 80H59Z"/>
      <path fill={ink} fillRule="evenodd" d="M104 0H132L138 70 146 88H92L99 70Z M110 88V68Q119 54 128 68V88Z"/>
    </>;
    case "morocco": return <>
      <path fill={mid} d="M0 74V53H30V46H53V54H80V48H111V66H153V45H183V59H200V96H0Z"/>
      <path fill={ink} d="M30 82L32 32H29V28H34V22H41V28H46V32H43L45 82M73 87V56Q74 45 92 37Q111 46 112 56V88M126 85L127 45H125V42H129V37H134V42H138V45H136L139 85"/>
      <path stroke={light} strokeWidth="2" d="M37 39v5M132 50v4M92 60v8"/>
    </>;
    case "amalfi": return <>
      <path fill={far} d="M200 14Q168 20 150 38T104 62T70 80H200Z"/>
      <path fill={ink} d="M0 78H92L70 96H0Z"/>
      <path fill={light} d="M8 82H34M18 87H50M4 92H28" stroke={light} strokeWidth="1.5"/>
      <path fill={mid} d="M200 44Q160 52 134 70T78 96H200Z"/>
      {[[112,70],[126,62],[140,54],[154,46],[168,38],[128,76],[142,68],[156,60],[170,52],[184,44],[146,82],[160,74],[174,66],[188,58]].map(([x,y],i)=>
        <g key={i} transform={"translate("+x+" "+y+")"}>
          <path fill={["#f0b48c","#f6e2b0","#e07f62","#f3efe2","#e9b84f"][i%5]} d="M0 0H12V14H0Z"/>
          <path stroke={ink} strokeWidth="2" d="M3 4v3M8 4v3"/>
        </g>)}
      <path fill="#d9a43c" d="M172 30Q181 14 190 30Z"/>
    </>;
    case "halong": return <>
      <path fill={far} d="M8 74L12 40Q19 26 27 38L32 74Z M92 74L95 30Q106 14 116 32L121 74Z M176 74L179 44Q187 32 195 46L200 74Z"/>
      <path fill={mid} d="M36 80L41 34Q55 12 70 32L78 80Z M132 80L136 48Q149 26 164 46L170 80Z"/>
      <path fill="#2b9c92" d="M0 74H200V96H0Z"/>
      <path fill={ink} d="M86 83H118L112 90H92Z"/>
      <path fill={light} d="M100 81V54Q113 64 115 81Z M97 81V60Q89 69 88 81Z"/>
    </>;
    case "touge": return <>
      <circle cx="152" cy="20" r="10" fill={light}/>
      <path fill={far} d="M0 58L38 34 72 50 112 22 150 48 200 30V96H0Z"/>
      <path fill={mid} d="M0 72L10 46 20 70 32 40 44 72 58 48 70 74 86 52 98 76H200V96H0Z"/>
      <path fill="#a4acb8" d="M200 62Q120 66 128 78T60 96H104Q168 84 160 77T200 70Z"/>
      <path stroke={light} strokeWidth="2" fill="none" strokeDasharray="1 7" d="M200 59Q112 63 122 77T48 94"/>
    </>;
    case "grandprix": return <>
      <path fill={mid} d="M0 60Q24 44 52 56T110 50T160 54T200 44V96H0Z"/>
      <path fill={ink} d="M0 52L40 46V50H36V64H4V52Z"/>
      <path stroke={light} strokeWidth="1.5" strokeDasharray="2 2" d="M7 55H34M7 59H34"/>
      <path fill="#d8bf8c" d="M118 96Q190 88 178 74T112 66Q150 70 146 78T84 96Z"/>
      <path fill="#4a4d54" d="M40 96Q134 88 128 78T72 64H88Q152 68 146 80T84 96Z"/>
      <path stroke="#e8e8e8" strokeWidth="2.5" fill="none" d="M88 64Q152 68 146 80T84 96"/>
      <path stroke="#d2322d" strokeWidth="2.5" strokeDasharray="5 5" fill="none" d="M88 64Q152 68 146 80T84 96"/>
      <path fill={ink} d="M58 70V40H61V44H107V40H110V70H107V52H61V70Z"/>
      {[68,76,84,92,100].map(x=><circle key={x} cx={x} cy="48" r="2.4" fill="#ff4a3d"/>)}
    </>;
    case "favelas": case "city": return <>
      {Array.from({length:15},(_,i)=>{
        const h=shape==="city" ? 24+i*29%45 : 17+i*7%14+12*Math.sin(i/2);
        return <g key={i} transform={"translate("+i*14+" "+(79-h)+")"}>
          <path fill={shape==="city" ? (i%2 ? mid : ink) : [mid,"#b45944","#eac874",far][i%4]}
            d={"M0 0H15V"+h+"H0Z"}/>
          <path stroke={i%3 ? light : "#66e3ee"} strokeWidth="2" d="M3 5H6 M8 5H11 M8 10H11"/>
          {shape==="city" && <path stroke="#69ecff" d="M1 0H12 M11 0v-7"/>}
        </g>;
      })}
    </>;
    case "alien": return <>
      {[25,72,149,175].map((x,i)=><g key={x} transform={"translate("+x+" 83) scale("+[.52,1,.65,.3][i]+")"}>
        <path fill={ink} d="M-9 0Q0 -18 -3 -46H3Q4 -15 12 0M-32 -45Q0 -93 32 -45Z"/>
        <ellipse rx="32" ry="5" cy="-45" fill={light}/>
      </g>)}
    </>;
    case "jungle": return <>
      {[27,65,161,188].map((x,i)=><g key={x} transform={"translate("+x+" 82) scale("+[.98,.58,1.08,.7][i]+")"}>
        <path fill={ink} d="M-4 0Q5 -30 0 -49Q-13 -50 -25 -32Q-22 -51 -8 -51Q-20 -58 -34 -53Q-20 -68 -5 -56Q-8 -66 -17 -70Q-3 -72 2 -58Q18 -76 29 -64Q16 -64 8 -55Q26 -59 34 -43Q17 -53 5 -51Q18 -47 16 -34Q10 -47 4 -47L3 0Z"/>
      </g>)}
    </>;
    case "desert": return <path fill={mid} d="M0 35L33 32 42 36 45 57 61 66 66 56 70 26 88 26 93 57 122 72 152 58 159 43 182 43 190 58 200 58V92H0Z"/>;
    case "lava": return <>
      <path fill={mid} d="M0 82L50 57 87 27 109 27 153 61 200 76V96H0Z"/>
      <path fill="#ff7533" d="M81 32L87 27H109L123 39 100 30 112 57 95 36 65 70 82 41 64 53Z"/>
      <path fill={light} d="M94 46L90 62 104 70 84 94H113L111 69 98 60Z M86 11l5 8 -7 -3 M113 15l4 -6 -1 9"/>
    </>;
    case "space": return <>
      <circle cx="79" cy="38" r="27" fill="#e1a3ae"/>
      <path fill="#b4719d" d="M62 17A27 27 0 1 1 52 41Q74 37 62 17Z"/>
      <ellipse cx="79" cy="38" rx="54" ry="7" stroke={light} strokeWidth="3" fill="none" transform="rotate(-18 79 38)"/>
      <path fill={light} d="M20 18h4v4h-4zM135 16h2v2h-2zM155 59h3v3h-3zM122 44h2v2h-2z"/>
    </>;
    case "ocean": return <>
      <path fill={ink} d="M135 38Q104 55 68 39L52 48 53 24 68 35Q95 22 135 38M42 20Q63 10 71 20L82 14V26L71 21Q60 28 42 20"/>
      <path stroke={mid} strokeWidth="6" fill="none" strokeLinecap="round" d="M23 90Q15 74 28 48M23 74L9 60M165 92Q160 63 176 52M164 77L146 64"/>
    </>;
  }
}

function Landscape({world}:{world:SongDesign}) {
  const id=useId();
  const {shape,colours:[sky,haze,far,,ink,light]}=worlds[world].illustration;
  return <svg viewBox="0 0 200 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1">
      <stop stopColor={sky}/><stop offset="1" stopColor={haze}/>
    </linearGradient></defs>
    <path d="M0 0H200V96H0Z" fill={"url(#"+id+")"}/>
    {shape!=="ocean" && <circle cx="145" cy="28" r={shape==="space" ? 5 : 15} fill={light}/>}
    <path fill={far} d="M0 54Q31 34 81 62T200 41V96H0Z"/>
    <Silhouette world={world}/>
    <path fill={ink} d="M0 66Q32 61 83 74T200 58V96H0Z"/>
    <path fill={light} opacity=".9" d="M104 71Q61 76 89 82T80 96H108Q126 86 98 81T110 71Z"/>
  </svg>;
}

export function DesignPicker({world,choose}:{world?:SongDesign;choose:(value:SongDesign)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const title=useId();
  const label=SONG_DESIGNS.find(name=>designKey(name)===world);
  return <>
    <button className={styles.pick} type="button" aria-label="Choose design" aria-haspopup="dialog"
      onClick={()=>dialog.current?.showModal()}>
      <Landscape world={world ?? "alpine"}/>
      <span>{label ?? "Choose design"}</span><Icon name="right"/>
    </button>
    {createPortal(<dialog className={styles.dialog} ref={dialog} aria-labelledby={title} closedby="any">
      <div className={styles.heading}>
        <h2 id={title}>Fast Design</h2>
        <button type="button" className={styles.close} aria-label="Close design picker" onClick={()=>dialog.current?.close()}>×</button>
      </div>
      <p className={styles.note}>Your road and elevation stay as drawn. Each design keeps its own terrain settings.</p>
      {[...DESIGN_GROUPS].reverse().map(({label,designs})=><section className={styles.set} key={label}>
        <h3>{label}</h3>
        <div className={styles.options} data-group={label}>
          {designs.map(name=>{
            const key=designKey(name);
            return <button type="button" key={key} aria-pressed={key===world}
              onClick={()=>{dialog.current?.close(); choose(key);}}>
              <Landscape world={key}/><span>{name}</span>
            </button>;
          })}
        </div>
      </section>)}
    </dialog>,document.body)}
  </>;
}
