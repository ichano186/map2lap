interface Request<J, A> {job: J; keep: boolean; done: (answer: A | null) => void}

/** Questions to a worker about what the pointer does. One is on its way at most, and a newer one replaces a preview that waits. One to `keep`
 * is always answered. After it the line rests until release(), so that nothing is asked before its result is on the track. */
export function requests<J, A>(send: (job: J, turn: number) => void) {
  let flying: Request<J, A> | null = null, waiting: Request<J, A>[] = [], turn = 0, resting = false, busy = false;
  const next = () => {
    if (busy || resting || !waiting.length) return;
    flying = waiting.shift()!;
    busy = true;
    send(flying.job, ++turn);
  };
  return {
    /** Null once a newer question or drop() made it pointless. */
    ask: (job: J, keep = false) => new Promise<A | null>(done => {
      const last = waiting.at(-1);
      if (last && !last.keep) { waiting.pop(); last.done(null); }
      waiting.push({job, keep, done});
      next();
    }),
    answer(to: number, answer: A) {
      if (to !== turn) return;
      busy = false;
      if (flying) { resting = flying.keep; flying.done(answer); flying = null; }
      next();
    },
    /** Whether somebody still waits for this answer. */
    expects: (to: number) => to === turn && !!flying,
    release() { resting = false; next(); },
    /** Forget the previews, or finished strokes as well. */
    drop(all = false) {
      const gone = (r: Request<J, A>) => all || !r.keep;
      for (const r of waiting) if (gone(r)) r.done(null);
      waiting = waiting.filter(r => !gone(r));
      if (flying && gone(flying)) { flying.done(null); flying = null; }
    },
    /** Whether a finished stroke still waits for its answer. */
    get unfinished() { return !!flying?.keep || waiting.some(r => r.keep); },
    get resting() { return resting; },
  };
}
