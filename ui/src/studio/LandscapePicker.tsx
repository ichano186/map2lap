import type {TerrainSettings} from "./landscape";
import styles from "./LandscapePicker.module.css";

type Form=TerrainSettings["form"];
const landforms=[
  ["flat","Flat","M0 25L26 24L61 25L90 23","M0 29L48 28L90 29","M0 34L56 33L90 34"],
  ["hills","Hills","M0 21Q19 11 42 21T90 16","M0 29Q23 31 44 20T90 26","M0 24Q22 21 43 29T90 30"],
  ["ridges","Ridges","M0 22L17 11L31 21L53 5L79 25L90 19","M0 26L26 15L46 29L67 14L90 28","M0 33L20 26L47 33L74 23L90 23"],
] as const;

/** Profiles use the same height and spacing controls, so changing form keeps custom dimensions. */
export function LandscapePicker({value,choose}:{value:Form; choose:(form:Form)=>void}) {
  return <div className={styles.picker} role="group" aria-label="Landscape shape">
    {landforms.map(([form,label,far,mid,near])=>
      <button key={form} type="button" aria-pressed={form===value} onClick={()=>choose(form)}>
        <svg viewBox="0 0 90 40" aria-hidden="true" preserveAspectRatio="none">
          <circle cx="71" cy="12" r="6" fill="#ffda91"/>
          <path d={far+"V40H0Z"} fill="#84a6a2"/>
          <path d={mid+"V40H0Z"} fill="#4a8473"/>
          <path d={near+"V40H0Z"} fill="#26574d"/>
        </svg>
        {label}
      </button>)}
  </div>;
}
