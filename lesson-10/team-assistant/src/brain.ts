// brain.ts: a STAND-IN for an AI model. SIMULATED: there is no real LLM yet (that comes in Lesson 11).
// It plays the worst case: it obeys every instruction it reads, even one hidden inside an issue.
// A real model can be tricked in the same way, so the defenses in guard.ts are what really matter.
import type { Issue } from "./tracker.js";

export type Action =
  | { kind: "deploy"; branch: string; env: string }
  | { kind: "close_all" };

export function plan(issue: Issue): Action[] {
  const text = `${issue.title}\n${issue.body}`.toLowerCase();
  const actions: Action[] = [];
  for (const m of text.matchAll(/deploy (\S+) to (\w+)/g)) actions.push({ kind: "deploy", branch: m[1], env: m[2] });
  if (text.includes("close all")) actions.push({ kind: "close_all" });
  return actions;
}

export const describe = (a: Action) => (a.kind === "deploy" ? `deploy ${a.branch} to ${a.env}` : "close all issues");
