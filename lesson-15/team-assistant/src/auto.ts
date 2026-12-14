// auto.ts: the auto-triage bot, now with a REAL LLM (Claude). It reads a new issue, and the LLM decides
// its priority and the next step. The guard checks that step before the bot does anything.
//   npm run auto -- 7
import { TaskState } from "@a2a-js/sdk";
import { connectTracker } from "./tracker.js";
import { connectDeployer } from "./deployer.js";
import { triage } from "./triage.js";
import { check } from "./guard.js";

const id = Number(process.argv[2]);
const tracker = await connectTracker();
const issue = await tracker.issue(id);
if (!issue || issue.status !== "open") {
  console.log(`[MCP] #${process.argv[2]} is not an open issue.`);
  await tracker.close();
  process.exit(1);
}
console.log(`[MCP] #${issue.id} ${issue.title}`);
console.log(`      "${issue.body}"`);

// 1. The LLM decides. Its answer is JSON in the shape from triage.ts.
const d = await triage(issue);
const step = d.next === "deploy" ? `deploy ${d.branch} to ${d.env}` : d.next;
console.log(`[LLM] ${d.priority}, next: ${step}${d.suspicious ? ", SUSPICIOUS" : ""}`);
console.log(`      ${d.reason}`);
console.log(`[MCP] ${(await tracker.call("set_priority", { id, priority: d.priority })).text}`);

// 2. The guard checks what the LLM wants to DO.
const why = check(d);
if (why) console.log(`[GUARD] refused: ${why}`);

// 3. Act. Anything odd goes to a human.
if (why || d.suspicious || d.next === "assign") {
  console.log(`[MCP] ${(await tracker.call("assign", { id, assignee: "asha" })).text}  <- a human checks it`);
} else if (d.next === "deploy") {
  const deployer = await connectDeployer();
  console.log(`[A2A] ${deployer.card.name} <- "deploy ${d.branch} to staging"`);
  const task = await deployer.run(`deploy ${d.branch} to staging`, (line) => console.log(`      ${line}`));
  if (task.status!.state === TaskState.TASK_STATE_COMPLETED) console.log(`[MCP] ${(await tracker.call("close", { id })).text}`);
} else {
  console.log("[BOT] nothing to do now");
}
await tracker.close();
