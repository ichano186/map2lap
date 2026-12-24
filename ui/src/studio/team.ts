import type {HelperTask} from "./helper.worker";

/** start: a fresh helper.worker.ts. cores: how many of them may work at once. */
export interface Team {start: () => Worker; cores: number}
interface Work<R> {
  /** What a helper gets for each task, and what moves to it instead of being copied. */
  task: (i: number) => {message: HelperTask; transfer: Transferable[]};
  /** What all tasks of a helper need. */
  first?: HelperTask;
  /** The same task without a helper. */
  alone: (i: number) => R;
  /** Hears each result, in any order. */
  done: (i: number, result: R) => void;
}

/** Do count tasks, with a team where there is one. What a helper that fails leaves behind is done here. least: tasks per helper that are worth
 * its start. */
export async function share<R>(count: number, {task, first, alone, done}: Work<R>, team?: Team, least = 4) {
  const returned: number[] = [], size = team ? Math.min(team.cores, Math.floor(count/least)) : 0;
  let next = 0;
  const take = () => returned.pop() ?? (next < count ? next++ : undefined);
  const work = (helper: Worker) => new Promise<void>((resolve, reject) => {
    let now: number | undefined;
    const end = () => { helper.terminate(); resolve(); };
    const go = () => {
      now = take();
      if (now === undefined) return end();
      const {message, transfer} = task(now);
      helper.postMessage(message, transfer);
    };
    helper.onmessage = ({data}: MessageEvent<R>) => {
      try { done(now!, data); go(); } catch (error) { helper.terminate(); reject(error); }
    };
    helper.onerror = event => { event.preventDefault(); if (now !== undefined) returned.push(now); end(); };
    if (first) helper.postMessage(first);
    go();
  });
  if (team && size > 1) {
    const helpers: Worker[] = [];
    try { while (helpers.length < size) helpers.push(team.start()); } catch { /* (those that started do the work, or this one) */ }
    await Promise.all(helpers.map(work));
  }
  for (let i = take(); i !== undefined; i = take()) done(i, alone(i));
}
