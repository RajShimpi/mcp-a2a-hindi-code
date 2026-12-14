// try.ts: an A2A client. Sends one job, does NOT wait for it, then polls the task until it ends.
//   npm run try -- "build main"
import { Role, TaskState } from "@a2a-js/sdk";
import { ClientFactory } from "@a2a-js/sdk/client";
import { message, stateName, textOf } from "./parts.js";

const ask = process.argv[2] ?? "build main";
const ENDS = [TaskState.TASK_STATE_COMPLETED, TaskState.TASK_STATE_FAILED, TaskState.TASK_STATE_REJECTED, TaskState.TASK_STATE_CANCELED];

// Discover: read the Agent Card, build a client from it.
const client = await new ClientFactory().createFromUrl("http://localhost:4100");

// returnImmediately: give me the task id now, I will check back.
const sent = await client.sendMessage({
  tenant: "", metadata: undefined, message: message(Role.ROLE_USER, ask),
  configuration: { acceptedOutputModes: [], taskPushNotificationConfig: undefined, returnImmediately: true },
});
if (!("id" in sent)) throw new Error("expected a task");
console.log(`sent "${ask}" -> task ${sent.id.slice(0, 6)}, ${stateName(sent.status?.state)}`);

// Poll: ask for the task again every second, print when something changed.
let last = "";
for (;;) {
  const task = await client.getTask({ tenant: "", id: sent.id });
  const now = `${stateName(task.status?.state)}  ${textOf(task.status?.message?.parts)}`;
  if (now !== last) console.log(`  ${now}`);
  last = now;
  if (ENDS.includes(task.status!.state)) {
    for (const a of task.artifacts) console.log(`  artifact "${a.name}": ${textOf(a.parts)}`);
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
