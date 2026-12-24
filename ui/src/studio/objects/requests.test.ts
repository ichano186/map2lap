import {expect, test} from "bun:test";
import {requests} from "./requests";

const settled = async (p: Promise<unknown>) => { let done: unknown = "open"; void p.then(v => { done = v; }); await Promise.resolve(); await Promise.resolve(); return () => done; };

test("only one request is on its way, and a newer preview replaces the one that waits", async () => {
  const sent: string[] = [], line = requests<string, string>((job, turn) => sent.push(job+turn));
  const a = await settled(line.ask("a")), b = await settled(line.ask("b")), c = await settled(line.ask("c"));
  expect(sent).toEqual(["a1"]);
  expect(a()).toBe("open");
  expect(b()).toBeNull();
  line.answer(1, "A");
  await Promise.resolve();
  expect(a()).toBe("A");
  expect(sent).toEqual(["a1", "c2"]);
  expect(c()).toBe("open");
});

test("the end of a stroke is never replaced, and everything after it waits until it is on the track", async () => {
  const sent: string[] = [], line = requests<string, string>(job => sent.push(job));
  void line.ask("hover");
  const stroke = await settled(line.ask("stroke", true)), next = await settled(line.ask("next"));
  line.answer(1, "");
  line.answer(2, "planted");
  await Promise.resolve();
  expect(stroke()).toBe("planted");
  expect(sent).toEqual(["hover", "stroke"]);
  line.release();
  expect(sent).toEqual(["hover", "stroke", "next"]);
  expect(next()).toBe("open");
});

test("dropping previews keeps a finished stroke, and dropping all answers nobody any more", async () => {
  const sent: string[] = [], line = requests<string, string>(job => sent.push(job));
  const hover = await settled(line.ask("hover")), stroke = await settled(line.ask("stroke", true));
  line.drop();
  await Promise.resolve();
  expect(hover()).toBeNull();
  expect(line.unfinished).toBe(true);
  line.answer(1, "late");
  expect(sent).toEqual(["hover", "stroke"]);
  line.drop(true);
  await Promise.resolve();
  expect(stroke()).toBeNull();
  expect(line.unfinished).toBe(false);
  // The answer on its way still frees the line.
  void line.ask("again");
  expect(sent).toHaveLength(2);
  line.answer(2, "late");
  expect(sent).toEqual(["hover", "stroke", "again"]);
});
