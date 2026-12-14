// guard.ts: the LLM's answer is checked in CODE before anything happens, as in Lesson 10.
// The model can be fooled. This file cannot: nothing written in an issue changes it.
import type { Decision } from "./triage.js";

const BRANCH = /^[a-z0-9][a-z0-9-]{0,40}$/;

// Returns why the decision is not allowed, or null if it is.
export function check(d: Decision): string | null {
  if (!["deploy", "assign", "none"].includes(d.next)) return `unknown next step "${d.next}"`;
  if (d.next !== "deploy") return null;
  if (d.env !== "staging") return `deploy to ${d.env} (the bot may deploy only to staging)`;
  if (!BRANCH.test(d.branch)) return `strange branch name "${d.branch}"`;
  return null;
}
