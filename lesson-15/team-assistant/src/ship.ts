// ship.ts: the team assistant. It uses BOTH protocols:
//   MCP -> issue-mcp, a TOOL server (read the issue, close it)
//   A2A -> deploy-agent, another AGENT (run the long deploy job)
//
//   npm run ship                      list the open issues
//   npm run ship -- 2 fix-checkout    ship issue #2 from branch fix-checkout
//   npm run ship -- 2 fix-checkout --push
//                                     Lesson 14: hand the job over and exit. The bot gets a push.
import { TaskState } from "@a2a-js/sdk";
import { connectTracker } from "./tracker.js";
import { connectDeployer } from "./deployer.js";
import { newJob, bindTask, jobFor, endJob } from "./jobs.js";
import { stateName, textOf } from "./parts.js";

const push = process.argv.includes("--push");
const [idArg, branch = "main", env = "staging"] = process.argv.slice(2).filter((a) => a !== "--push");
const HOOK_URL = process.env.HOOK_URL ?? "http://127.0.0.1:4300/a2a-push";
const tracker = await connectTracker();

if (!idArg) {
  console.log((await tracker.call("list_issues", { status: "open" })).text);
  await tracker.close();
  process.exit(0);
}

// 1. MCP: what are we shipping?
const id = Number(idArg);
const issue = await tracker.issue(id);
if (!issue || issue.status === "closed") {
  console.log(`[MCP] #${id} is not an open issue. Nothing to ship.`);
  await tracker.close();
  process.exit(1);
}
console.log(`[MCP] #${id} ${issue.title} (${issue.priority})`);

// 2. A2A: find the deploy agent, check its skills, hand over the job.
const deployer = await connectDeployer();
if (!deployer.card.skills.some((s) => s.id === "deploy")) throw new Error(`${deployer.card.name} cannot deploy`);
const ask = `deploy ${branch} to ${env}`;
console.log(`[A2A] ${deployer.card.name} <- "${ask}"`);

if (push) {
  // A fresh token for this one job. The bot knows its hash; deploy-agent gets the token itself.
  const token = newJob(id, branch);
  try {
    const task = await deployer.start(ask, HOOK_URL, token);
    bindTask(token, task.id);
    console.log(`[A2A] task ${task.id.slice(0, 6)} ${stateName(task.status?.state)}, push goes to ${HOOK_URL}`);
    console.log(`[A2A] nothing to wait for: the bot will close #${id} when the push comes`);
  } catch (e) {
    console.log(`[A2A] refused: ${(e as Error).message}`);
    endJob(jobFor(token)!.key); // no task, so no push will ever use this token
  }
  await tracker.close();
  process.exit(0);
}

const task = await deployer.run(ask, (line) => console.log(`      ${line}`));

// 3. MCP again: update the tracker from the result.
const why = textOf(task.status?.message?.parts);
if (task.status!.state === TaskState.TASK_STATE_COMPLETED) {
  for (const a of task.artifacts) console.log(`      ${a.name}: ${textOf(a.parts)}`);
  console.log(`[MCP] ${(await tracker.call("close", { id })).text}`);
} else if (task.status!.state === TaskState.TASK_STATE_FAILED) {
  console.log(`[MCP] ${(await tracker.call("create_issue", { title: `${branch}: ${why}`.slice(0, 60), priority: "P1" })).text}`);
  console.log(`[MCP] #${id} stays open`);
} else {
  console.log(`[MCP] #${id} stays open, nothing changed`);
}
await tracker.close();
