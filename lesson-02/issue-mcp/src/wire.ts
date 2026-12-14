// wire.ts: talk to issue-mcp with NO SDK. Just JSON-RPC, one message per line.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { appendFileSync, writeFileSync } from "node:fs";

// Start the server. stdin/stdout carry the messages; stderr stays in the terminal.
const server = spawn("node", ["build/server.js"], { stdio: ["pipe", "pipe", "inherit"] });
writeFileSync("replies.jsonl", ""); // every reply is also saved here, in full

// Print a message, cut short if it is long (the full one is in replies.jsonl).
const show = (dir: string, line: string) =>
  console.log(dir, line.length > 200 ? line.slice(0, 200) + " …" : line);

// A reply carries the same id as the request it answers.
const waiting = new Map<number, (reply: any) => void>();
createInterface({ input: server.stdout }).on("line", (line) => {
  show("<-", line);
  appendFileSync("replies.jsonl", line + "\n");
  const reply = JSON.parse(line);
  waiting.get(reply.id)?.(reply);
});

function send(msg: object) {
  show("->", JSON.stringify(msg));
  server.stdin.write(JSON.stringify(msg) + "\n");
}

let nextId = 1;
function request(method: string, params: object = {}) {
  const id = nextId++;
  send({ jsonrpc: "2.0", id, method, params });
  return new Promise<any>((resolve) => waiting.set(id, resolve));
}

function notify(method: string) {
  send({ jsonrpc: "2.0", method }); // no id, so no reply
}

// 1. Handshake
await request("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "wire", version: "1.0.0" },
});
notify("notifications/initialized");

// 2. Real work
await request("tools/list");
await request("tools/call", {
  name: "create_issue",
  arguments: { title: "Login crash on Safari", priority: "P0" },
});

// 3. Two kinds of mistakes
await request("tools/call", {
  name: "create_issue",
  arguments: { title: "Bad priority", priority: "P9" },
});
await request("issues/delete_all");

server.stdin.end(); // closing stdin ends the session; the server exits
