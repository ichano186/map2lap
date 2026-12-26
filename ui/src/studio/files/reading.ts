/** One reader per request. A progress event returns undefined. Superseding a read
 * detaches its handlers and stops the work, including any packet inflation. */
export function reading<T,R>(create:()=>Worker,input:unknown,signal:AbortSignal|undefined,handle:(event:T)=>R|undefined) {
  return new Promise<R>((resolve,reject)=>{
    signal?.throwIfAborted();
    const worker=create();
    function stop() {
      signal?.removeEventListener("abort",cancel);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      worker.terminate();
    }
    function fail(error:unknown) { stop(); reject(error); }
    function cancel() { fail(signal?.reason); }
    signal?.addEventListener("abort",cancel,{once:true});
    worker.onmessage=({data}:MessageEvent<T>)=>{
      try {
        const value=handle(data);
        if (value!==undefined) { stop(); resolve(value); }
      } catch (error) { fail(error); }
    };
    worker.onerror=({message})=>fail(new Error(message || "Could not read the blueprint."));
    worker.onmessageerror=()=>fail(new Error("Could not receive the blueprint."));
    try { worker.postMessage(input); }
    catch (error) { fail(error); }
  });
}
