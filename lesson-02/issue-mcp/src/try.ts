// try.ts: acts as the host (like Claude or an IDE) so we can test issue-mcp without an AI.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "try-host", version: "1.0.0" });
await client.connect(new StdioClientTransport({ command: "node", args: ["build/server.js"] }));

// Every MCP session starts with: "what tools do you have?"
const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));

const text = (r: any) => r.content[0].text as string;
console.log(text(await client.callTool({ name: "create_issue", arguments: { title: "Login page crash on Safari", priority: "P0" } })));
console.log(text(await client.callTool({ name: "create_issue", arguments: { title: "Typo in footer", priority: "P3" } })));
console.log(text(await client.callTool({ name: "create_issue", arguments: { title: "Slow search API", priority: "P1" } })));
console.log("open issues:\n" + text(await client.callTool({ name: "list_issues", arguments: { status: "open" } })));

await client.close();
