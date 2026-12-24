/** How many threads work at once for a CPU usage in percent: that share of them, but one always stays free. The build counts the same way
 * (parallel.workers). Pure. */
export const coresOf = (threads: number, percent: number) => Math.max(1, Math.min(threads-1, Math.round(threads*percent/100)));
