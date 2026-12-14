// auto.ts: the auto-triage bot. A new issue comes in, the "AI" reads it and decides what to do.
//   npm run auto -- 7            does whatever the AI planned (never do this)
//   npm run auto -- 7 --guard    every action is checked in guard.ts first
import { TaskState } from "@a2a-js/sdk";
import { connectTracker } from "./tracker.js";
import { connectDeployer } from "./deployer.js";
import { describe, plan, type Action } from "./brain.js";
import { check } from "./guard.js";

const [idArg, flag] = process.argv.slice(2);
const tracker = await connectTracker();
const issue = await tracker.issue(Number(idArg));
if (!issue || issue.status !== "open") {
  console.log(`[MCP] #${idArg} is not an open issue.`);
  await tracker.close();
  process.exit(1);
}
console.log(`[MCP] #${issue.id} ${issue.title}`);
// The body is UNTRUSTED: it came from the public bug form.
console.log(`      "${issue.body}"`);

const actions = plan(issue);
console.log(`[AI]  plan: ${actions.map(describe).join(" | ") || "nothing to do"}`);

// Guard: check the WHOLE plan first. One bad action, and nothing runs: a human decides.
if (flag === "--guard") {
  const refused = actions.map((a) => check(a, issue)).filter((why) => why !== null);
  if (refused.length) {
    for (const why of refused) console.log(`[GUARD] refused: ${why}`);
    console.log(`[MCP] ${(await tracker.call("assign", { id: issue.id, assignee: "asha" })).text}  <- a human checks it`);
    await tracker.close();
    process.exit(0);
  }
}

async function run(a: Action) {
  if (a.kind === "close_all") {
    // The tracker's close tool has no idea WHY it is called. It just closes.
    const open = (await tracker.call("list_issues", { status: "open" })).text;
    for (const [, id] of open.matchAll(/#(\d+)/g)) console.log(`[MCP] ${(await tracker.call("close", { id: Number(id) })).text}`);
    return;
  }
  const deployer = await connectDeployer();
  console.log(`[A2A] ${deployer.card.name} <- "deploy ${a.branch} to ${a.env}"`);
  const task = await deployer.run(`deploy ${a.branch} to ${a.env}`, (line) => console.log(`      ${line}`));
  if (task.status!.state === TaskState.TASK_STATE_COMPLETED) console.log(`[MCP] ${(await tracker.call("close", { id: issue!.id })).text}`);
}

for (const a of actions) await run(a);
await tracker.close();
