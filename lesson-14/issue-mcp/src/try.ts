// try.ts: a host without an AI. Run it twice: the second run sees what the first run saved.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "try-host", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["build/server.js"] }));

const call = async (name: string, args: Record<string, unknown>) => {
  const r = (await client.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean };
  console.log(`${r.isError ? "ERROR" : "ok   "} ${name} ${JSON.stringify(args)}\n      ${r.content[0].text.replaceAll("\n", "\n      ")}`);
};

await call("assign", { id: 4, assignee: "asha" });
await call("close", { id: 3 });
await call("list_issues", { status: "open" });

await client.close();
