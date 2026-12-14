// tracker.ts: the MCP side. The assistant is an MCP client of issue-mcp, over HTTP (Lesson 5).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ClientCredentialsProvider } from "@modelcontextprotocol/sdk/client/auth-extensions.js";

export type Issue = { id: number; title: string; priority: string | null; status: "open" | "closed"; assignee: string | null; body: string };

// Lesson 12: issue-mcp wants a token now. We give the SDK our id, secret and the scopes we need. It does the rest:
//   401 -> read the server's metadata -> find the auth server -> get a token -> send again.
export async function connectTracker(
  clientId = "team-assistant",
  scope = "issues:read issues:write",
  secret = process.env.ASSISTANT_SECRET,
) {
  const auth = new ClientCredentialsProvider({
    clientId,
    clientSecret: secret ?? "",
    scope,                                   // ask only for what this app needs
    expectedIssuer: "http://127.0.0.1:4000", // send our secret ONLY to our own auth server
  });
  const mcp = new Client({ name: clientId, version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("http://127.0.0.1:3000/mcp"), { authProvider: auth });
  await mcp.connect(transport);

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
    // Lesson 16: issue-mcp keeps a session for us now. Say goodbye (DELETE) so it can forget us at once.
    close: async () => { await transport.terminateSession().catch(() => {}); await mcp.close(); },
    mcp, // Lesson 16: the board needs the client itself (subscribe, notifications)
  };
}
