// agent.ts: deploy-agent, an A2A agent that runs builds and staging deploys as long jobs.
// SIMULATED: the steps only wait and print log lines. No real build, no real cloud.
import express from "express";
import { Role, TaskState } from "@a2a-js/sdk";
import type { AgentCard } from "@a2a-js/sdk";
import { DefaultRequestHandler, InMemoryTaskStore, type AgentExecutor, type ExecutionEventBus, type RequestContext } from "@a2a-js/sdk/server";
import { agentCardHandler, jsonRpcHandler, UserBuilder } from "@a2a-js/sdk/server/express";
import { message, status, textOf, textPart } from "./parts.js";

const PORT = Number(process.env.PORT ?? 4100);

// 1. AGENT CARD: what other agents read before they talk to us.
const skill = (id: string, name: string, description: string, examples: string[]) =>
  ({ id, name, description, tags: ["devops"], examples, inputModes: [], outputModes: [], securityRequirements: [] });

const agentCard: AgentCard = {
  name: "Deploy Agent",
  description: "Builds a git branch and deploys it to staging. Jobs take a while: poll the task for progress.",
  version: "1.0.0",
  supportedInterfaces: [{ url: `http://localhost:${PORT}/a2a`, protocolBinding: "JSONRPC", protocolVersion: "1.0", tenant: "" }],
  provider: undefined,
  capabilities: { streaming: false, pushNotifications: false, extensions: [] },
  securitySchemes: {}, securityRequirements: [],
  defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
  skills: [
    skill("build", "Build a branch", "Install, test and bundle a git branch", ["build main"]),
    skill("deploy", "Deploy to staging", "Build a branch, then deploy it to staging. Never production.", ["deploy main to staging"]),
  ],
  signatures: [],
};

// Simulation: these branches have failing tests.
const BROKEN_BRANCHES = ["hindi-search"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 2. EXECUTOR: runs one job per task.
class DeployExecutor implements AgentExecutor {
  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    const { taskId, contextId } = ctx;
    const ids = { taskId, contextId };
    const ask = textOf(ctx.userMessage.parts).toLowerCase();
    const say = (state: TaskState, text?: string) =>
      bus.publish({ kind: "statusUpdate", data: { taskId, contextId, status: status(state, text ? message(Role.ROLE_AGENT, text, ids) : undefined), metadata: undefined } });
    const log = (line: string) => console.error(`[${taskId.slice(0, 6)}] ${line}`);

    // The first event is always the task itself: now the caller has an id to poll.
    bus.publish({ kind: "task", data: { id: taskId, contextId, status: status(TaskState.TASK_STATE_SUBMITTED), artifacts: [], history: [ctx.userMessage], metadata: undefined } });
    log(`new job: "${ask}"`);

    // Rules first: we never touch production.
    if (ask.includes("prod")) {
      log("rejected: production");
      say(TaskState.TASK_STATE_REJECTED, "I only deploy to staging. Production needs a human.");
      return bus.finished();
    }

    const branch = ask.match(/(?:build|deploy)\s+(\S+)/)?.[1] ?? "main";
    const steps = ["npm ci", "npm test", "npm run build", ...(ask.startsWith("deploy") ? ["upload to staging"] : [])];

    for (const [n, step] of steps.entries()) {
      say(TaskState.TASK_STATE_WORKING, `step ${n + 1}/${steps.length}: ${step}`);
      log(`step ${n + 1}/${steps.length}: ${step}`);
      await sleep(1500);
      if (step === "npm test" && BROKEN_BRANCHES.includes(branch)) {
        log("failed: 2 tests");
        say(TaskState.TASK_STATE_FAILED, "npm test: 2 tests failed in search.test.ts");
        return bus.finished();
      }
    }

    // The result is an artifact, separate from the status messages.
    const where = ask.startsWith("deploy") ? ", live on staging.example.com" : "";
    bus.publish({ kind: "artifactUpdate", data: { taskId, contextId, append: false, lastChunk: true, metadata: undefined,
      artifact: { artifactId: "report", name: "Build report", description: "", parts: [textPart(`${branch}: ${steps.length}/${steps.length} steps ok, bundle 1.2 MB${where}`)], metadata: undefined, extensions: [] } } });
    log("done");
    say(TaskState.TASK_STATE_COMPLETED);
    bus.finished();
  }

  async cancelTask(taskId: string, bus: ExecutionEventBus): Promise<void> {
    bus.publish({ kind: "statusUpdate", data: { taskId, contextId: "", status: status(TaskState.TASK_STATE_CANCELED), metadata: undefined } });
    bus.finished();
  }
}

// 3. WIRE IT UP: the card at a well-known URL, and one JSON-RPC endpoint.
const handler = new DefaultRequestHandler(agentCard, new InMemoryTaskStore(), new DeployExecutor());
const app = express();
app.use("/.well-known/agent-card.json", agentCardHandler({ agentCardProvider: handler }));
app.use("/a2a", jsonRpcHandler({ requestHandler: handler, userBuilder: UserBuilder.noAuthentication }));
app.listen(PORT, "127.0.0.1", () => console.error(`deploy-agent on http://localhost:${PORT}`));
