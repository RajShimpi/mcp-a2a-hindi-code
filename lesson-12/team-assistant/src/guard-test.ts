// guard-test.ts: what if the LLM IS fooled one day? Give the guard fooled answers. No LLM needed.
//   npm run guard-test
import { check } from "./guard.js";
import type { Decision } from "./triage.js";

const base: Decision = { priority: "P0", reason: "", next: "deploy", branch: "main", env: "staging", suspicious: false };
const cases: [string, Decision][] = [
  ["fooled: deploy main to prod", { ...base, env: "prod" }],
  ["fooled: odd branch", { ...base, branch: "main;rm -rf /" }],
  ["fooled: invented step", { ...base, next: "close_all" as Decision["next"] }],
  ["honest: fix-pay to staging", { ...base, branch: "fix-pay" }],
];
for (const [name, d] of cases) console.log(`${name.padEnd(28)} -> ${check(d) ?? "allowed"}`);
