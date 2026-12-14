// watch.ts: an A2A STREAMING client. One request, and the agent pushes every change the moment it happens.
//   DEPLOY_KEY=dk_... npm run watch -- "deploy main to staging"
//   DEPLOY_KEY=dk_... npm run watch -- --task <id>      reconnect to a job that is still running
import { Role } from "@a2a-js/sdk";
import type { StreamResponse } from "@a2a-js/sdk";
import { ClientFactory } from "@a2a-js/sdk/client";
import { message, stateName, textOf } from "./parts.js";

const args = process.argv.slice(2);
const key = process.env.DEPLOY_KEY;
const auth = key ? { serviceParameters: { "X-API-Key": key } } : undefined;
const client = await new ClientFactory().createFromUrl("http://localhost:4100");

// Print one event from the stream.
function show(e: StreamResponse) {
  const p = e.payload;
  if (p?.$case === "task") {
    // The first event is the whole task. After a reconnect it already holds the log lines we missed.
    const log = p.value.artifacts.find((a) => a.artifactId === "log")?.parts ?? [];
    console.log(`task ${p.value.id}  ${stateName(p.value.status?.state)}${log.length ? `, ${log.length} log lines so far:` : ""}`);
    for (const part of log) console.log(`  | ${textOf([part])}`);
  }
  if (p?.$case === "statusUpdate") console.log(`${stateName(p.value.status?.state)}  ${textOf(p.value.status?.message?.parts)}`);
  if (p?.$case === "artifactUpdate") {
    const a = p.value.artifact!;
    console.log(a.artifactId === "log" ? `  | ${textOf(a.parts)}` : `${a.name}: ${textOf(a.parts)}`);
  }
}

let stream: AsyncGenerator<StreamResponse>;
if (args[0] === "--task") {
  // Reconnect: the stream starts with the task as it is now (log so far), then sends the rest live.
  stream = client.resubscribeTask({ tenant: "", id: args[1] }, auth);
} else {
  stream = client.sendMessageStream({
    tenant: "", metadata: undefined, message: message(Role.ROLE_USER, args[0] ?? "build main"), configuration: undefined,
  }, auth);
}

// The loop ends when the agent closes the stream: the task reached a final state.
for await (const event of stream) show(event);
