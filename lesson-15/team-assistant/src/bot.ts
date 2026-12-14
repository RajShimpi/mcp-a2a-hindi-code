// bot.ts: Lesson 14. The team bot. It listens on a webhook and deploy-agent CALLS IT.
// Lesson 6 polled (ask again and again). Lesson 9 streamed (keep a line open).
// Here nobody waits: `npm run ship -- 2 fix-checkout --push` exits at once,
// and when the deploy ends, this bot closes the issue.
//
//   npm run bot                 listen for pushes on 127.0.0.1:4300
//   npm run bot -- catch-up     the bot was down? look once at every waiting job
import { createServer } from "node:http";
import { StreamResponse, TaskState } from "@a2a-js/sdk";
import type { Task } from "@a2a-js/sdk";
import { connectTracker } from "./tracker.js";
import { connectDeployer } from "./deployer.js";
import { endJob, jobFor, openJobs, type Job } from "./jobs.js";
import { stateName, textOf } from "./parts.js";

const PORT = Number(process.env.HOOK_PORT ?? 4300);
const ENDS = [TaskState.TASK_STATE_COMPLETED, TaskState.TASK_STATE_FAILED, TaskState.TASK_STATE_REJECTED, TaskState.TASK_STATE_CANCELED];
const say = (line: string) => console.log(`[bot] ${line}`);

// The job is over: update the tracker over MCP, then kill the token.
async function finish(job: Job & { key: string }, state: TaskState, why: string, report: string) {
  endJob(job.key);
  const tracker = await connectTracker();
  if (state === TaskState.TASK_STATE_COMPLETED) {
    if (report) say(`report: ${report}`);
    say(`[MCP] ${(await tracker.call("close", { id: job.issue })).text}`);
  } else if (state === TaskState.TASK_STATE_FAILED) {
    say(`[MCP] ${(await tracker.call("create_issue", { title: `${job.branch}: ${why}`.slice(0, 60), priority: "P1" })).text}`);
  } else {
    say(`#${job.issue} stays open: ${stateName(state)} ${why}`);
  }
  await tracker.close();
}

if (process.argv[2] === "catch-up") {
  // A push is sent once. If we were down, it is gone. So: one GetTask per waiting job.
  const deployer = await connectDeployer();
  for (const job of openJobs()) {
    if (!job.task) continue;
    const task: Task = await deployer.get(job.task);
    const state = task.status!.state;
    say(`catch-up #${job.issue} task ${job.task.slice(0, 6)}: ${stateName(state)}`);
    if (ENDS.includes(state)) await finish(job, state, textOf(task.status?.message?.parts), textOf(task.artifacts.find((a) => a.artifactId === "report")?.parts));
  }
  process.exit(0);
}

const reports = new Map<string, string>(); // task id -> build report text
const logLines = new Map<string, number>(); // task id -> log pushes seen

createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/a2a-push") { res.writeHead(404).end(); return; }

  // 1. WHO is ringing? Anyone can POST to this port. Only a token we handed out counts.
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  const job = token ? jobFor(token) : undefined;
  if (!job) {
    say(`401  push with ${token ? "an unknown" : "no"} token, ignored`);
    res.writeHead(401).end();
    return;
  }

  // 2. WHAT happened? The body is one A2A event, the same shape as a stream event (Lesson 9).
  let body = "";
  for await (const chunk of req) body += chunk;
  const event = StreamResponse.fromJSON(JSON.parse(body)).payload;
  if (!event) { res.writeHead(400).end(); return; }
  const taskId = event.$case === "task" ? event.value.id : event.value.taskId;

  // The token belongs to ONE task. A real token on another task is still a fake.
  if (job.task && job.task !== taskId) {
    say(`403  token of task ${job.task.slice(0, 6)} used for task ${taskId.slice(0, 6)}, ignored`);
    res.writeHead(403).end();
    return;
  }
  res.writeHead(200).end(); // answer fast: deploy-agent waits at most 3 seconds

  // 3. React. Most pushes are just news; the last one makes us act.
  const tag = `#${job.issue} ${taskId.slice(0, 6)}`;
  if (event.$case === "task") {
    say(`push  ${tag}  ${stateName(event.value.status?.state)}`);
  } else if (event.$case === "artifactUpdate") {
    const a = event.value.artifact!;
    if (a.artifactId === "report") reports.set(taskId, textOf(a.parts));
    else logLines.set(taskId, (logLines.get(taskId) ?? 0) + 1);
  } else if (event.$case === "statusUpdate") {
    const state = event.value.status!.state;
    const why = textOf(event.value.status?.message?.parts);
    say(`push  ${tag}  ${stateName(state)}  ${why}`.trimEnd());
    if (ENDS.includes(state)) {
      say(`(${logLines.get(taskId) ?? 0} log lines came as pushes too)`);
      await finish(job, state, why, reports.get(taskId) ?? "");
    }
  }
}).listen(PORT, "127.0.0.1", () => say(`webhook on http://127.0.0.1:${PORT}/a2a-push`));
