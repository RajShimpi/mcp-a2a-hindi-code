// server.ts: one tracker, two doors.
//   node build/server.js         stdio: the host starts its own copy (Claude Code, try.ts)
//   node build/server.js --http  HTTP: one shared server for the whole team, at a URL
import { createServer as createHttpServer } from "node:http";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./tracker.js";

if (!process.argv.includes("--http")) {
  // Door 1: stdio. Never console.log here (stdout carries the messages). Use console.error.
  await createServer().connect(new StdioServerTransport());
  console.error("issue-mcp ready on stdio");
} else {
  // Door 2: Streamable HTTP. Every MCP message is one POST to /mcp.
  const PORT = Number(process.env.PORT ?? 3000);
  createHttpServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/mcp") {
      res.writeHead(405).end("Use POST /mcp");
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const msg = JSON.parse(body);
    console.error(`POST /mcp  ${msg.method}${msg.params?.name ? " " + msg.params.name : ""}`);

    // Stateless: a fresh server + transport for each request. The state lives in data/issues.json.
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, msg);
  }).listen(PORT, "127.0.0.1", () => console.error(`issue-mcp on http://127.0.0.1:${PORT}/mcp`));
}
