/** Start a worker from its built source, so it also works offline. Without a source the development server brings it from path. */
export function startWorker(path:string,source?:string) {
  const url=source ? URL.createObjectURL(new Blob([source],{type:"text/javascript"})) : path;
  try { return new Worker(url,{type:"module"}); }
  finally { if (source) URL.revokeObjectURL(url); }
}
