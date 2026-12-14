// host.ts: a tiny HOST, like Claude Code. It starts issue-mcp over stdio, and ANSWERS the server's questions:
//   roots       -> which folders the server may read
//   sampling    -> the server borrows our LLM (Claude)
//   elicitation -> the server asks our human
//   npm run host -- todos | standup | close <id>
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CreateMessageRequestSchema, ElicitRequestSchema, ListRootsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { askText } from "./llm.js";

const [cmd, id] = process.argv.slice(2);
const ROOT = resolve(process.env.CODE_ROOT ?? "../shop-app"); // the ONLY folder issue-mcp may read

// 1. In the handshake, tell the server which questions we can answer.
const mcp = new Client(
  { name: "team-host", version: "1.0.0" },
  { capabilities: { roots: {}, sampling: {}, elicitation: { form: {} } } },
);

// 2. Roots: "which folders may I read?"
mcp.setRequestHandler(ListRootsRequestSchema, async () => {
  console.log("[ROOTS]    issue-mcp asks which folders it may read: shop-app");
  return { roots: [{ uri: pathToFileURL(ROOT).href, name: "shop-app" }] };
});

// 3. Sampling: the server borrows our LLM. We choose the model, and we see the prompt first.
mcp.setRequestHandler(CreateMessageRequestSchema, async ({ params }) => {
  const prompt = params.messages.map((m) => ("text" in m.content ? m.content.text : "")).join("\n");
  console.log(`[SAMPLING] issue-mcp wants our LLM (${prompt.split("\n").length} lines of prompt). Asking Claude...`);
  const answer = await askText(params.systemPrompt ?? "", prompt);
  return { role: "assistant", model: "claude", content: { type: "text", text: answer } };
});

// 4. Elicitation: the server asks OUR HUMAN. The human may accept, decline, or cancel.
let lines: AsyncIterator<string> | undefined;
async function ask(label: string) {
  lines ??= createInterface({ input: process.stdin })[Symbol.asyncIterator]();
  process.stdout.write(`           ${label}: `);
  const { value, done } = await lines.next();
  if (!process.stdin.isTTY) console.log(value ?? ""); // show piped answers too
  return done ? undefined : String(value).trim();
}
mcp.setRequestHandler(ElicitRequestSchema, async ({ params }) => {
  if (params.mode === "url") return { action: "decline" }; // we only answer forms
  console.log(`[ELICIT]   issue-mcp asks you: ${params.message}`);
  const answer = await ask("Answer it? (yes/no)");
  if (answer === undefined) return { action: "cancel" };
  if (answer !== "yes") return { action: "decline" };
  const content: Record<string, string> = {};
  for (const [key, field] of Object.entries(params.requestedSchema.properties)) {
    content[key] = (await ask(field.title ?? key)) ?? "";
  }
  return { action: "accept", content };
});

const calls: Record<string, [string, object]> = {
  todos: ["find_todos", {}],
  standup: ["standup_summary", {}],
  close: ["close", { id: Number(id) }],
};
if (!calls[cmd]) {
  console.error("usage: npm run host -- todos | standup | close <id>");
  process.exit(1);
}
await mcp.connect(new StdioClientTransport({ command: "node", args: ["../issue-mcp/build/server.js"], stderr: "ignore" }));
const [name, args] = calls[cmd];
const result = await mcp.callTool({ name, arguments: args as Record<string, unknown> }, undefined, { timeout: 600_000 });
console.log((result.content as { text?: string }[]).map((c) => c.text).join("\n"));
await mcp.close();
process.exit(0); // stdin may still be open
