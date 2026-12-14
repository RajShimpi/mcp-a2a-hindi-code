// try.ts: acts as the host (like Claude or an IDE) so we can test resources and prompts without an AI.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "try-host", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["build/server.js"] }));

// 1. What data can I read?  resources/list + resources/templates/list
const { resources } = await client.listResources();
console.log("resources:", resources.map((r) => r.uri).join(", "));
const { resourceTemplates } = await client.listResourceTemplates();
console.log("templates:", resourceTemplates.map((t) => t.uriTemplate).join(", "));

// 2. Read by address.  resources/read
const read = async (uri: string) => ((await client.readResource({ uri })).contents[0] as { text: string }).text;
console.log("\n--- issues://open\n" + (await read("issues://open")));
console.log("\n--- issues://4\n" + (await read("issues://4")));

// 3. What ready-made tasks are there?  prompts/list + prompts/get
const { prompts } = await client.listPrompts();
console.log("\nprompts:", prompts.map((p) => `${p.name}(${p.arguments?.map((a) => a.name).join(", ")})`).join(", "));
const triage = await client.getPrompt({ name: "triage", arguments: { max: "2" } });
const first = triage.messages[0].content as { text: string };
console.log("triage gives", triage.messages.length, "message, starting:\n" + first.text.split("\n").slice(0, 3).join("\n"));

await client.close();
