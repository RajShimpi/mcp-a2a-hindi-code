// server.ts: one tracker, two doors.
//   node build/server.js         stdio: the host starts its own copy (Claude Code, try.ts). Local, no token.
//   node build/server.js --http  HTTP: one shared server for the whole team. Lesson 12: it needs a token.
import { createServer as createHttpServer } from "node:http";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./tracker.js";
import { AUTH_SERVER, checkToken, scopeFor } from "./auth.js";

if (!process.argv.includes("--http")) {
  // Door 1: stdio. Never console.log here (stdout carries the messages). Use console.error.
  await createServer().connect(new StdioServerTransport());
  console.error("issue-mcp ready on stdio");
} else {
  // Door 2: Streamable HTTP. Every MCP message is one POST to /mcp.
  const PORT = Number(process.env.PORT ?? 3000);
  const RESOURCE = `http://127.0.0.1:${PORT}/mcp`; // our own name. Tokens must be made for it.
  const META = `http://127.0.0.1:${PORT}/.well-known/oauth-protected-resource/mcp`;

  createHttpServer(async (req, res) => {
    // Public, no token needed: "who am I, and which auth server gives tokens for me" (RFC 9728).
    if (req.method === "GET" && req.url === "/.well-known/oauth-protected-resource/mcp") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
        resource: RESOURCE,
        authorization_servers: [AUTH_SERVER],
        scopes_supported: ["issues:read", "issues:write"],
      }));
      return;
    }
    if (req.method !== "POST" || req.url !== "/mcp") {
      res.writeHead(405).end("Use POST /mcp");
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const msg = JSON.parse(body);
    const what = `${msg.method}${msg.params?.name ? " " + msg.params.name : ""}`;

    // Check 1: a valid token? No -> 401, and point to our metadata. Start small: read only.
    const auth = await checkToken(req.headers.authorization, RESOURCE);
    if (!auth) {
      console.error(`401 ${what}: no valid token`);
      res.writeHead(401, { "WWW-Authenticate": `Bearer resource_metadata="${META}", scope="issues:read"` }).end();
      return;
    }
    // Check 2: the right scope for THIS message? No -> 403, and say which scopes to ask for.
    const need = scopeFor(msg);
    if (!auth.scopes.includes(need)) {
      console.error(`403 ${what}: ${auth.clientId} has no ${need}`);
      res.writeHead(403, {
        "WWW-Authenticate": `Bearer error="insufficient_scope", scope="issues:read issues:write", resource_metadata="${META}"`,
      }).end();
      return;
    }
    console.error(`POST /mcp  ${what}  [${auth.clientId}]`);

    // Stateless: a fresh server + transport for each request. The state lives in data/issues.json.
    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(Object.assign(req, { auth }), res, msg); // tools can read it as extra.authInfo
  }).listen(PORT, "127.0.0.1", () => console.error(`issue-mcp on http://127.0.0.1:${PORT}/mcp`));
}
