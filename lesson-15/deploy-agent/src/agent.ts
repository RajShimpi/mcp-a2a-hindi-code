// agent.ts: deploy-agent, an A2A agent that runs builds and staging deploys as long jobs.
// Lesson 8: the card stays public, but every job needs a teammate's API key (X-API-Key).
// Lesson 9: streaming. The deploy log is sent line by line while the job runs.
// Lesson 14: push notifications. Give us a webhook and we call YOU when the job changes.
// Lesson 15: tasks and webhooks live in SQLite, so a restart loses nothing (STORE=memory for the old way).
// SIMULATED: the steps only wait and print log lines. No real build, no real cloud.
import express from "express";
import { Role, TaskState } from "@a2a-js/sdk";
import type { AgentCard } from "@a2a-js/sdk";
import { DefaultPushNotificationSender, DefaultRequestHandler, type AgentExecutor, type ExecutionEventBus, type RequestContext } from "@a2a-js/sdk/server";
import type { User } from "@a2a-js/sdk/server";
import { agentCardHandler, jsonRpcHandler, type UserBuilder } from "@a2a-js/sdk/server/express";
import { message, status, textOf, textPart } from "./parts.js";
import { whoHas, type Member } from "./keys.js";
import { AllowListPushStore } from "./push.js";
import { openStores } from "./db.js";
import { recover } from "./recover.js";

const PORT = Number(process.env.PORT ?? 4100);

// 1. AGENT CARD: what other agents read before they talk to us.
const skill = (id: string, name: string, description: string, examples: string[]) =>
  ({ id, name, description, tags: ["devops"], examples, inputModes: [], outputModes: [], securityRequirements: [] });

const agentCard: AgentCard = {
  name: "Deploy Agent",
  description: "Builds a git branch and deploys it to staging. Stream the task to watch the log, or give a webhook and get a push when it ends.",
  version: "1.0.0",
  supportedInterfaces: [{ url: `http://localhost:${PORT}/a2a`, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" }],
  provider: undefined,
  capabilities: { streaming: true, pushNotifications: true, extensions: [] },
  // Tell callers HOW to authenticate. The key itself comes from the team lead, not from the card.
  securitySchemes: {
    teamKey: { scheme: { $case: "apiKeySecurityScheme", value: { description: "One key per teammate. Ask your team lead.", location: "header", name: "X-API-Key" } } },
  },
  securityRequirements: [{ schemes: { teamKey: { list: [] } } }],
  defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
  skills: [
    skill("build", "Build a branch", "Install, test and bundle a git branch", ["build main"]),
    skill("deploy", "Deploy to staging", "Build a branch, then deploy it to staging. Never production.", ["deploy main to staging"]),
  ],
  signatures: [],
};

// Simulation: these branches have failing tests.
const BROKEN_BRANCHES = ["hindi-search"];

// Simulation: the log lines each step prints.
const LOGS: Record<string, string[]> = {
  "npm ci": ["added 214 packages in 1.1s", "found 0 vulnerabilities"],
  "npm test": ["PASS  auth.test.ts (12 tests)", "PASS  checkout.test.ts (18 tests)", "PASS  search.test.ts (12 tests)"],
  "npm run build": ["vite v7 building for production...", "dist/app.js  1.2 MB"],
  "upload to staging": ["uploading 38 files...", "staging.example.com is live"],
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 2. EXECUTOR: runs one job per task.
class DeployExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const { taskId, contextId } = ctx;
    const ids = { taskId, contextId };
    const ask = textOf(ctx.userMessage.parts).toLowerCase();
    const say = (state: TaskState, text?: string) =>
      bus.publish({ kind: "statusUpdate", data: { taskId, contextId, status: status(state, text ? message(Role.ROLE_AGENT, text, ids) : undefined), metadata: undefined } });
    // Who is asking? The auth middleware already checked the key; the SDK hands us the user.
    const who = ctx.context.user as TeamUser;
    const log = (line: string) => console.error(`[${taskId.slice(0, 6)}] ${who.userName}: ${line}`);
    // One log line = one artifact chunk. append: true glues it to the lines sent before.
    let first = true;
    const logLine = (line: string) => {
      bus.publish({ kind: "artifactUpdate", data: { taskId, contextId, append: !first, lastChunk: false, metadata: undefined,
        artifact: { artifactId: "log", name: "Deploy log", description: "", parts: [textPart(line)], metadata: undefined, extensions: [] } } });
      first = false;
    };

    // The first event is always the task itself: now the caller has an id to poll.
    bus.publish({ kind: "task", data: { id: taskId, contextId, status: status(TaskState.TASK_STATE_SUBMITTED), artifacts: [], history: [ctx.userMessage], metadata: undefined } });
    log(`new job: "${ask}"`);

    // Rules first: we never touch production.
    if (ask.includes("prod")) {
      log("rejected: production");
      say(TaskState.TASK_STATE_REJECTED, "I only deploy to staging. Production needs a human.");
      return bus.finished();
    }

    // Authorization: a valid key is not enough. Only deployers may deploy.
    if (ask.startsWith("deploy") && who.member.role !== "deployer") {
      log(`rejected: role ${who.member.role}`);
      say(TaskState.TASK_STATE_REJECTED, `${who.userName} can build, but only deployers can deploy.`);
      return bus.finished();
    }

    const branch = ask.match(/(?:build|deploy)\s+(\S+)/)?.[1] ?? "main";
    const steps = ["npm ci", "npm test", "npm run build", ...(ask.startsWith("deploy") ? ["upload to staging"] : [])];

    for (const [n, step] of steps.entries()) {
      say(TaskState.TASK_STATE_WORKING, `step ${n + 1}/${steps.length}: ${step}`);
      log(`step ${n + 1}/${steps.length}: ${step}`);
      for (const line of LOGS[step]) {
        await sleep(500);
        if (step === "npm test" && line.startsWith("PASS  search") && BROKEN_BRANCHES.includes(branch)) {
          logLine("FAIL  search.test.ts (2 failed)");
          log("failed: 2 tests");
          say(TaskState.TASK_STATE_FAILED, "npm test: 2 tests failed in search.test.ts");
          return bus.finished();
        }
        logLine(line);
      }
    }

    // The result is an artifact, separate from the status messages.
    const where = ask.startsWith("deploy") ? ", live on staging.example.com" : "";
    bus.publish({ kind: "artifactUpdate", data: { taskId, contextId, append: false, lastChunk: true, metadata: undefined,
      artifact: { artifactId: "report", name: "Build report", description: "", parts: [textPart(`${branch}: ${steps.length}/${steps.length} steps ok, bundle 1.2 MB${where}, by ${who.userName}`)], metadata: undefined, extensions: [] } } });
    log("done");
    say(TaskState.TASK_STATE_COMPLETED);
    bus.finished();
  }

  async cancelTask(taskId: string, bus: ExecutionEventBus): Promise<void> {
    bus.publish({ kind: "statusUpdate", data: { taskId, contextId: "", status: status(TaskState.TASK_STATE_CANCELED), metadata: undefined } });
    bus.finished();
  }
}

// 3. AUTH: the SDK's User, built from the teammate the key belongs to.
class TeamUser implements User {
  constructor(readonly member: Member) {}
  get isAuthenticated() { return true; }
  get userName() { return this.member.name; }
}

// No key, or an unknown key: 401 before the request ever reaches the agent.
const requireKey: express.RequestHandler = (req, res, next) => {
  const key = req.header("x-api-key");
  const member = key ? whoHas(key) : undefined;
  if (!member) {
    console.error(`401 ${key ? "unknown key" : "no key"}`);
    res.status(401).json({ error: key ? "unknown API key" : "missing X-API-Key header" });
    return;
  }
  res.locals.member = member;
  console.error(`POST /a2a  ${member.name}  ${req.body?.method}`);
  next();
};
const userBuilder: UserBuilder = async (req) => new TeamUser(req.res!.locals.member);

// 4. WIRE IT UP: the card stays public, the JSON-RPC endpoint needs a key.
// Push: the store keeps each task's webhook, the SDK's sender POSTs every event to it.
// Lesson 15: both stores come from db.ts. The executor still did not change.
const stores = openStores();
const pushStore = new AllowListPushStore(stores.webhooks);
const pushSender = new DefaultPushNotificationSender(pushStore, { timeout: 3000 });
const handler = new DefaultRequestHandler(agentCard, stores.tasks, new DeployExecutor(), undefined, pushStore, pushSender);
await recover(stores, pushSender); // jobs that were running when we stopped
const app = express();
app.use("/.well-known/agent-card.json", agentCardHandler({ agentCardProvider: handler }));
app.use("/a2a", express.json(), requireKey, jsonRpcHandler({ requestHandler: handler, userBuilder }));
app.listen(PORT, "127.0.0.1", () => console.error(`deploy-agent on http://localhost:${PORT}  (tasks: ${stores.kind})`));
