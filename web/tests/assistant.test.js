import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDemo } from "../src/lib/demo.js";
import { answerOffline, contextSummary } from "../src/lib/assistant.js";

const TODAY = "2026-12-10";
const NOW = `${TODAY}T13:20:00`;
const ws = makeDemo(TODAY);
const ask = (q) => answerOffline(q, ws, TODAY, NOW);

test("greets and lists what it can do", () => assert.match(ask("hello"), /Ask CafeNest/));
test("what should I do today lists calls and stock", () => { const a = ask("What should I do today?"); assert.match(a, /bill|calling|left|waited/); });
test("sales today", () => assert.match(ask("Sales today"), /Today so far.*\$/));
test("sales last week", () => assert.match(ask("sales this week"), /Last 7 days/));
test("best sellers", () => assert.match(ask("Best sellers"), /1\. .+ sold/));
test("stock", () => assert.match(ask("What's low in stock?"), /Fudge Brownie/));
test("busy hours", () => assert.match(ask("busy hours"), /busiest hours/));
test("how-to answers", () => { assert.match(ask("How do QR codes work?"), /Print QR codes/); assert.match(ask("how do I mark something sold out"), /switch/); assert.match(ask("Where is my data stored?"), /this device/); });
test("item lookup", () => assert.match(ask("tell me about the cold brew"), /Cold Brew.*sold/));
test("unknown question falls back politely", () => assert.match(ask("what's the meaning of life"), /not sure/));
test("AI context has totals but no customer names or phones", () => {
  const ctx = contextSummary(ws, TODAY, NOW);
  assert.match(ctx, /Today:/);
  for (const c of ws.customers) { assert.ok(!ctx.includes(c.name)); assert.ok(!ctx.includes(c.phone)); }
});
