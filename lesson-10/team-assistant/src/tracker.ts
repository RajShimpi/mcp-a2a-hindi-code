// tracker.ts: the MCP side. The assistant is an MCP client of issue-mcp, over HTTP (Lesson 5).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export type Issue = { id: number; title: string; priority: string | null; status: "open" | "closed"; assignee: string | null; body: string };

export async function connectTracker(url = "http://127.0.0.1:3000/mcp") {
  const mcp = new Client({ name: "team-assistant", version: "1.0.0" });
  await mcp.connect(new StreamableHTTPClientTransport(new URL(url)));

  return {
    // A resource: read one issue by its address (Lesson 4).
    async issue(id: number): Promise<Issue | null> {
      try {
        const [c] = (await mcp.readResource({ uri: `issues://${id}` })).contents;
        return "text" in c ? JSON.parse(c.text) : null;
      } catch {
        return null;
      }
    },
    // A tool: change something in the tracker. Returns the tool's text and whether it worked.
    async call(name: string, args: Record<string, unknown>) {
      const r = await mcp.callTool({ name, arguments: args });
      const text = (r.content as { text?: string }[]).map((c) => c.text ?? "").join(" ");
      return { ok: !r.isError, text };
    },
    close: () => mcp.close(),
  };
}
