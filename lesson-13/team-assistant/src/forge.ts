// forge.ts: an attack. standup has a real token, but read only. What if it EDITS the token to add issues:write?
//   npm run forge        (reads token.txt)
import { readFileSync } from "node:fs";

const [header, payload, signature] = readFileSync("token.txt", "utf8").trim().split(".");
const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
claims.scope = "issues:read issues:write"; // the lie
const forged = [header, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");

const res = await fetch("http://127.0.0.1:3000/mcp", {
  method: "POST",
  headers: { authorization: `Bearer ${forged}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "close", arguments: { id: 1 } } }),
});
console.log(`token now says: ${claims.scope}`);
console.log(`issue-mcp says: ${res.status} ${res.statusText}`);
