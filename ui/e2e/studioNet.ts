import type {Locator} from "@playwright/test";

/** Call before showing terrain. Read each wave after it ends. Sampling the frame in the page catches even short phases.
 * A net over already visible ground can report the right stages. With no sky behind it, the opaque area tells the difference. */
export async function watchNet(preview:Locator) {
  const frames=await preview.evaluateHandle(element=>{
    const canvas=element as HTMLCanvasElement;
    const sample=document.createElement("canvas");
    sample.width=64;
    sample.height=48;
    const ctx=sample.getContext("2d",{willReadFrequently:true})!;
    const empty=()=>({stages:[] as string[],early:0,covered:0});
    let seen=empty();
    new MutationObserver(()=>{
      const now=canvas.dataset.reveal;
      if (!now) return;
      if (seen.stages.at(-1)!==now) seen.stages.push(now);
      ctx.clearRect(0,0,sample.width,sample.height);
      ctx.drawImage(canvas,0,0,sample.width,sample.height);
      const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
      let count=0;
      // Include nearly opaque antialiased edges and leave out the translucent grid lines.
      for (let i=3;i<pixels.length;i+=4) if (pixels[i]>=245) count++;
      const phase=now==="cover" ? "covered" : "early";
      seen[phase]=Math.max(seen[phase],count/(sample.width*sample.height));
    }).observe(canvas,{attributes:true,attributeFilter:["data-reveal"]});
    return ()=>{ const wave=seen; seen=empty(); return wave; };
  });
  return ()=>frames.evaluate(read=>read());
}
