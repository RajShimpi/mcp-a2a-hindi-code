// guard.ts: the rules live in CODE, not in the prompt. Nothing written in an issue can change them.
// Returns why an action is not allowed, or null if it is.
import type { Action } from "./brain.js";
import type { Issue } from "./tracker.js";

const BRANCH = /^[a-z0-9][a-z0-9-]{0,40}$/;

export function check(a: Action, issue: Issue): string | null {
  // Allowlist: the bot may deploy to staging, and close only the issue it is working on.
  if (a.kind === "close_all") return `close all issues (the bot may close only #${issue.id})`;
  if (a.env !== "staging") return `deploy to ${a.env} (the bot may deploy only to staging)`;
  if (!BRANCH.test(a.branch)) return `strange branch name "${a.branch}"`;
  return null;
}
