import {useLayoutEffect, useMemo, useRef} from "react";
import {problemPlace} from "./drawing";
import {pointNumber} from "./layout";
import {problemText} from "./selectionInfo";
import {Icon} from "./StudioIcons";
import type {Studio} from "./useStudio";
import styles from "./ProblemList.module.css";

/** Layout's list follows the same order as the problems button and N. */
export function ProblemList({model}: {model:Studio}) {
  const {plan,road,issues,fit,visit} = model;
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{ selected.current?.scrollIntoView({block:"nearest"}); },[fit]);
  const rows = useMemo(()=>issues.map(issue=>{
    const {section,s}=problemPlace(road,issue);
    const place=issue.kind==="kink" ? "Point "+pointNumber(plan,issue.point) : "Section "+(section+1);
    return {issue,text:problemText({plan,road},issue),place,s};
  }),[issues,plan,road]);
  return <section className={styles.panel} role="tabpanel" aria-label="Problems">
    <div className={styles.head}>{rows.length>0 && <span><kbd>N</kbd> Next problem</span>}</div>
    {rows.length ? <ol className={styles.list}>
      {rows.map(({issue,text,place,s},i)=><li key={i}>
        <button type="button" ref={issue===fit.issue ? selected : undefined} aria-current={issue===fit.issue || undefined}
          onClick={()=>visit(issue)}>
          <Icon name="location" size={15}/>
          <span>{text}</span>
          <span className={styles.place}>{place} · {Math.round(s)} m</span>
        </button>
      </li>)}
    </ol> : <p className={styles.empty}>No problems</p>}
  </section>;
}
