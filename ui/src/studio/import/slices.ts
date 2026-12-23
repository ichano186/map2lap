/** Work that can pause at each yield, so that a view stays fluent meanwhile. */
export type Slices<T>=Generator<void,T,void>;

/** Do all of it at once. */
export function finish<T>(work:Slices<T>):T {
  for (;;) { const step=work.next(); if (step.done) return step.value; }
}

/** Go on for about so many milliseconds. Returns the result once there is one. */
export function proceed<T>(work:Slices<T>,ms:number):{value:T}|null {
  const until=performance.now()+ms;
  do { const step=work.next(); if (step.done) return {value:step.value}; } while (performance.now()<until);
  return null;
}
