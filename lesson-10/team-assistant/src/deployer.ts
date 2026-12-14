// deployer.ts: the A2A side. The assistant is an A2A client of deploy-agent (Lesson 6).
// Since Lesson 8 the agent needs a key: the assistant has its own, in DEPLOY_KEY.
import { Role, TaskState } from "@a2a-js/sdk";
import type { Task } from "@a2a-js/sdk";
import { ClientFactory, DefaultAgentCardResolver } from "@a2a-js/sdk/client";
import { message, stateName, textOf } from "./parts.js";

const ENDS = [TaskState.TASK_STATE_COMPLETED, TaskState.TASK_STATE_FAILED, TaskState.TASK_STATE_REJECTED, TaskState.TASK_STATE_CANCELED];

export async function connectDeployer(url = "http://localhost:4100") {
  // Read the Agent Card first: who is this agent, and what can it do?
  const card = await new DefaultAgentCardResolver().resolve(url);
  const client = await new ClientFactory().createFromAgentCard(card);
  const key = process.env.DEPLOY_KEY;
  const auth = key ? { serviceParameters: { "X-API-Key": key } } : undefined;

  return {
    card,
    // Send one job, then poll until it ends. onStep sees every change.
    async run(ask: string, onStep: (line: string) => void): Promise<Task> {
      const sent = await client.sendMessage({
        tenant: "", metadata: undefined, message: message(Role.ROLE_USER, ask),
        configuration: { acceptedOutputModes: [], taskPushNotificationConfig: undefined, returnImmediately: true },
      }, auth);
      if (!("id" in sent)) throw new Error("expected a task");
      let last = "";
      for (;;) {
        const task = await client.getTask({ tenant: "", id: sent.id }, auth);
        const now = `${stateName(task.status?.state)}  ${textOf(task.status?.message?.parts)}`.trim();
        if (now !== last) onStep(now);
        last = now;
        if (ENDS.includes(task.status!.state)) return task;
        await new Promise((r) => setTimeout(r, 1000));
      }
    },
  };
}
