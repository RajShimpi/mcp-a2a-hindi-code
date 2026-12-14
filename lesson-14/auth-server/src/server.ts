// server.ts: the AUTHORIZATION server. One job: check who is asking, and hand out short-lived tokens.
// It never sees an issue. And issue-mcp (the RESOURCE server) never sees a secret.
//   GET  /.well-known/oauth-authorization-server   about me: where to get tokens
//   GET  /jwks.json                                 my PUBLIC key, to check my signatures
//   POST /token                                     client_credentials -> access token
// No login page: our clients are programs, not people. They use the client_credentials grant.
import { createServer, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { checkClient } from "./clients.js";

const PORT = Number(process.env.PORT ?? 4000);
const ISSUER = `http://127.0.0.1:${PORT}`;
const TTL = Number(process.env.TOKEN_TTL ?? 600); // seconds. Short, so a stolen token dies soon.

// The servers we make tokens FOR, and the scopes each one understands.
const RESOURCES: Record<string, string[]> = {
  "http://127.0.0.1:3000/mcp": ["issues:read", "issues:write"],
};

// A fresh key pair on every start. The private half never leaves this process.
const { privateKey, publicKey } = await generateKeyPair("ES256");
const jwk = { ...(await exportJWK(publicKey)), kid: "k1", alg: "ES256", use: "sig" };

const json = (res: ServerResponse, status: number, body: object) =>
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));

createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/.well-known/oauth-authorization-server")
    return json(res, 200, {
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`, // the login page, for apps used by people. We have none:
      response_types_supported: [],                  // machine apps only, so nothing is served there.
      token_endpoint: `${ISSUER}/token`,
      jwks_uri: `${ISSUER}/jwks.json`,
      grant_types_supported: ["client_credentials"],
      token_endpoint_auth_methods_supported: ["client_secret_basic"],
    });
  if (req.method === "GET" && req.url === "/jwks.json") return json(res, 200, { keys: [jwk] });
  if (req.method !== "POST" || req.url !== "/token") return json(res, 404, { error: "not_found" });

  let body = "";
  for await (const chunk of req) body += chunk;
  const form = new URLSearchParams(body);
  if (form.get("grant_type") !== "client_credentials") return json(res, 400, { error: "unsupported_grant_type" });

  // 1. Who is asking? The id and secret come in the Basic auth header.
  const basic = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
  const [id = "", secret = ""] = basic.split(":").map(decodeURIComponent);
  const app = checkClient(id, secret);
  if (!app) {
    console.error(`REFUSED  "${id}": wrong id or secret`);
    return json(res, 401, { error: "invalid_client" });
  }

  // 2. For which server? The token will work there, and nowhere else.
  const resource = form.get("resource") ?? "";
  if (!RESOURCES[resource]) {
    console.error(`REFUSED  ${id}: no such server ${resource || "(none)"}`);
    return json(res, 400, { error: "invalid_target" });
  }

  // 3. Which scopes? Only what was asked, and never more than this app may have.
  const asked = (form.get("scope") ?? "").split(" ").filter(Boolean);
  const denied = asked.filter((s) => !app.scopes.includes(s) || !RESOURCES[resource].includes(s));
  if (!asked.length || denied.length) {
    console.error(`REFUSED  ${id}: may not have ${denied.join(" ") || "(no scope)"}`);
    return json(res, 400, { error: "invalid_scope", error_description: `${id} may not have: ${denied.join(" ")}` });
  }

  const scope = asked.join(" ");
  const token = await new SignJWT({ scope, client_id: id })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setIssuer(ISSUER)
    .setAudience(resource) // the ONE server this token is for
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime(`${TTL}s`)
    .setJti(randomUUID())
    .sign(privateKey);
  console.error(`TOKEN    ${id}: ${scope}`);
  json(res, 200, { access_token: token, token_type: "Bearer", expires_in: TTL, scope });
}).listen(PORT, "127.0.0.1", () => console.error(`auth-server on ${ISSUER}`));
