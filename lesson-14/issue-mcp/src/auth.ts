// auth.ts: issue-mcp is the RESOURCE server. It CHECKS tokens. It never makes one, and never sees a secret.
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";

export const AUTH_SERVER = process.env.AUTH_SERVER ?? "http://127.0.0.1:4000";

// The auth server's PUBLIC key. Fetched once, then cached.
const publicKeys = createRemoteJWKSet(new URL("/jwks.json", AUTH_SERVER));

// A valid token for THIS server? Returns who sent it and their scopes, or null.
export async function checkToken(header: string | undefined, resource: string): Promise<AuthInfo | null> {
  const token = header?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, publicKeys, {
      issuer: AUTH_SERVER, // made by OUR auth server
      audience: resource,  // made FOR us, not for some other server
      algorithms: ["ES256"],
    }); // jwtVerify also checks the signature and the expiry time
    return { token, clientId: String(payload.client_id), scopes: String(payload.scope).split(" "), expiresAt: payload.exp };
  } catch (e) {
    console.error(`  bad token: ${(e as Error).message}`);
    return null;
  }
}

// Which scope does this message need? Only the READ_TOOLS just read.
// Every other tool changes something, so it needs issues:write. A NEW tool is write by default.
const READ_TOOLS = new Set(["list_issues", "standup_summary", "find_todos"]); // Lesson 13: two new tools that only read
export function scopeFor(msg: { method: string; params?: { name?: string } }) {
  if (msg.method === "tools/call" && !READ_TOOLS.has(msg.params?.name ?? "")) return "issues:write";
  return "issues:read"; // list tools, read resources, get prompts
}
