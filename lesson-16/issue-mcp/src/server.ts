// server.ts: one tracker, two doors.
//   node build/server.js         stdio: the host starts its own copy (Claude Code, try.ts). Local, no token.
//   node build/server.js --http  HTTP: one shared server for the whole team. Lesson 12: it needs a token.
// Lesson 16: the HTTP door keeps SESSIONS now. A stateless server forgets you after each POST, so it has no one
//   to tell when an issue changes. A session = one client, one GET stream for our messages, its own subscriptions.
import { createServer as createHttpServer } from "node:http";
import { randomUUID } from "node:crypto";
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

  // session id -> its transport, and the app (token's client_id) that opened it
  const sessions = new Map<string, { transport: StreamableHTTPServerTransport; clientId: string }>();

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
    // POST = a message from the client. GET = open the stream for OUR messages. DELETE = end the session.
    if (req.url !== "/mcp" || !["POST", "GET", "DELETE"].includes(req.method!)) {
      res.writeHead(405).end("Use POST, GET or DELETE /mcp");
      return;
    }
    let msg: any;
    if (req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      msg = JSON.parse(body);
    }
    const what = msg ? `${msg.method}${msg.params?.name ? " " + msg.params.name : ""}${msg.params?.uri ? " " + msg.params.uri : ""}` : req.method === "GET" ? "stream open (for our messages)" : "end session";

    // Check 1: a valid token? No -> 401, and point to our metadata. Start small: read only.
    const auth = await checkToken(req.headers.authorization, RESOURCE);
    if (!auth) {
      console.error(`401 ${what}: no valid token`);
      res.writeHead(401, { "WWW-Authenticate": `Bearer resource_metadata="${META}", scope="issues:read"` }).end();
      return;
    }
    // Check 2: the right scope for THIS message? No -> 403, and say which scopes to ask for.
    const need = msg ? scopeFor(msg) : "issues:read"; // the GET stream and DELETE only need read
    if (!auth.scopes.includes(need)) {
      console.error(`403 ${what}: ${auth.clientId} has no ${need}`);
      res.writeHead(403, {
        "WWW-Authenticate": `Bearer error="insufficient_scope", scope="issues:read issues:write", resource_metadata="${META}"`,
      }).end();
      return;
    }

    // Check 3: which session? The id is not a password: the token is still checked on EVERY request,
    // and a session belongs to the app that opened it.
    const sid = req.headers["mcp-session-id"] as string | undefined;
    let session = sid ? sessions.get(sid) : undefined;
    if (sid && !session) {
      console.error(`404 ${what}: no session ${sid.slice(0, 8)} (restarted?)`);
      res.writeHead(404).end("Session not found"); // the client must start a new session
      return;
    }
    if (session && session.clientId !== auth.clientId) {
      console.error(`403 ${what}: session ${sid!.slice(0, 8)} is not ${auth.clientId}'s`);
      res.writeHead(403).end("Not your session");
      return;
    }
    console.error(`${req.method} /mcp  ${what}  [${auth.clientId}]`);

    if (!session) {
      if (msg?.method !== "initialize") {
        res.writeHead(400).end("Start with initialize");
        return;
      }
      // A new client: its own server object (own subscriptions) + transport. The issues still live in data/issues.json.
      const server = createServer();
      const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => { sessions.set(id, { transport, clientId: auth.clientId }); },
      });
      transport.onclose = () => {
        if (transport.sessionId) sessions.delete(transport.sessionId);
        console.error(`session closed [${auth.clientId}]`);
      };
      await server.connect(transport);
      session = { transport, clientId: auth.clientId };
    }
    await session.transport.handleRequest(Object.assign(req, { auth }), res, msg); // tools can read it as extra.authInfo
  }).listen(PORT, "127.0.0.1", () => console.error(`issue-mcp on http://127.0.0.1:${PORT}/mcp`));
}
