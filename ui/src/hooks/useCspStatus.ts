import {useCallback, useEffect, useRef, useState} from "react";
import type {CspInfo} from "../components/CspSettings";

type Answer = (info: CspInfo | null, error: string | null) => void;

/** Check local patch files on startup, AC-folder changes and refresh; poll only an active installation. refresh tells the one who asked
    the next answer, also when it is the same as before. */
export function useCspStatus(path: string | null) {
  const [result, setResult] = useState<{path: string; info: CspInfo | null; error: string | null} | null>(null);
  const [revision, setRevision] = useState(0);
  const asked = useRef<Answer>(undefined);
  const refresh = useCallback((tell?: Answer) => { asked.current = tell; setRevision(v => v + 1); }, []);
  const accept = useCallback((info: CspInfo) => {
    if (path !== null) setResult({path, info, error: null});
  }, [path]);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer: Answer = (info, error) => {
      setResult({path, info, error});
      asked.current?.(info, error);
      asked.current = undefined;
    };
    const poll = async () => {
      try {
        const response = await fetch("/api/csp", {signal: controller.signal});
        if (!response.ok) throw new Error("Could not check CSP. Check the connection to Map2Lap and try again.");
        const info = await response.json() as CspInfo;
        if (controller.signal.aborted) return;
        answer(info, null);
        if (info.busy) timer = setTimeout(() => void poll(), 1000);
      } catch (e) {
        if (controller.signal.aborted) return;
        answer(null, e instanceof Error ? e.message : "Could not check CSP");
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [path, revision]);

  const current = result?.path === path ? result : null;
  return {info: current?.info ?? null, error: current?.error ?? null, refresh, accept};
}
