// try.ts: an A2A client. Sends one job with your API key, then polls the task until it ends.
//   DEPLOY_KEY=dk_... npm run try -- "build main"
import { Role, TaskState } from "@a2a-js/sdk";
import { ClientFactory } from "@a2a-js/sdk/client";
import { message, stateName, textOf } from "./parts.js";

const ask = process.argv[2] ?? "build main";
const ENDS = [TaskState.TASK_STATE_COMPLETED, TaskState.TASK_STATE_FAILED, TaskState.TASK_STATE_REJECTED, TaskState.TASK_STATE_CANCELED];

// The key comes from the environment, never from the code.
const key = process.env.DEPLOY_KEY;
const auth = key ? { serviceParameters: { "X-API-Key": key } } : undefined;

// The card is public: no key needed to read it.
const client = await new ClientFactory().createFromUrl("http://localhost:4100");

try {
  const sent = await client.sendMessage({
    tenant: "", metadata: undefined, message: message(Role.ROLE_USER, ask),
    configuration: { acceptedOutputModes: [], taskPushNotificationConfig: undefined, returnImmediately: true },
  }, auth);
  if (!("id" in sent)) throw new Error("expected a task");
  console.log(`sent "${ask}" -> task ${sent.id.slice(0, 6)}, ${stateName(sent.status?.state)}`);

  let last = "";
  for (;;) {
    const task = await client.getTask({ tenant: "", id: sent.id }, auth);
    const now = `${stateName(task.status?.state)}  ${textOf(task.status?.message?.parts)}`;
    if (now !== last) console.log(`  ${now}`);
    last = now;
    if (ENDS.includes(task.status!.state)) {
      for (const a of task.artifacts) console.log(`  artifact "${a.name}": ${a.parts.length > 1 ? `${a.parts.length} lines` : textOf(a.parts)}`);
      break;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
} catch (e) {
  console.log(`error: ${(e as Error).message}`);
  process.exit(1);
}
