# Lesson 2: MCP Detail Mein (the messages inside)

> **Hinglish summary:** Is lesson mein humne SDK ke neeche dekha. JSON-RPC ke teen messages (request, response, notification), handshake (`initialize`, phir `notifications/initialized`), aur bina SDK ka ek chhota client, `wire.ts`, jo har message terminal mein dikhata hai. Saath mein do tarah ki galtiyan: tool error (`isError: true`) aur protocol error (`-32601`).

This folder continues the Lesson 1 project. It adds `src/wire.ts`: an MCP client written with only Node's built-in modules (no SDK), so you can see every JSON-RPC message that goes between the host and `issue-mcp`. Tested with `@modelcontextprotocol/sdk` 1.32.2 and zod 4.6.7.

```bash
cd issue-mcp
npm install
npm run build
npm run wire
```

Then read any full reply with jq (`jq` must be installed):

```bash
jq 'select(.id==1)' replies.jsonl
jq 'select(.id==2) | .result.tools[0] | {name, description, input: .inputSchema.properties}' replies.jsonl
jq 'select(.id==4 or .id==5)' replies.jsonl
```

## Files

- `src/server.ts`: the same server as Lesson 1, with `create_issue` and `list_issues`.
- `src/try.ts`: the Lesson 1 test host, using the SDK client (`npm run try`).
- `src/wire.ts`: the new client with no SDK. It starts the server, sends one JSON message per line on stdin, reads replies from stdout, matches each reply to its request by `id`, prints every message (long ones cut at 200 characters) and saves every full reply to `replies.jsonl`.

## What wire.ts sends

1. `initialize` (a request, id 1), then `notifications/initialized` (a notification: no id, no reply).
2. `tools/list` (id 2) and a `tools/call` of `create_issue` (id 3).
3. Two mistakes on purpose:
   - `create_issue` with priority `P9` (id 4). The reply is a **result** with `isError: true`: a tool error the AI can read and fix.
   - `issues/delete_all` (id 5), a method that does not exist. The reply is a JSON-RPC **error**, code `-32601`, "Method not found".
4. It closes stdin, which ends a stdio session.

## Expected output (cut short)

```
-> {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18",...}}
issue-mcp ready on stdio
<- {"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{"listChanged":true}},"serverInfo":{"name":"issue-mcp","version":"1.0.0"}},"jsonrpc":"2.0","id":1}
-> {"jsonrpc":"2.0","method":"notifications/initialized"}
-> {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
<- {"result":{"tools":[{"name":"create_issue", ...
-> {"jsonrpc":"2.0","id":3,"method":"tools/call", ...
<- {"result":{"content":[{"type":"text","text":"Created #1 [P0] Login crash on Safari"}]},"jsonrpc":"2.0","id":3}
-> {"jsonrpc":"2.0","id":4,"method":"tools/call", ... "priority":"P9"}}}
<- {"result":{"content":[{"type":"text","text":"MCP error -32602: Input validation error: ..."}],"isError":true},"jsonrpc":"2.0","id":4}
-> {"jsonrpc":"2.0","id":5,"method":"issues/delete_all","params":{}}
<- {"jsonrpc":"2.0","id":5,"error":{"code":-32601,"message":"Method not found"}}
```

`issue-mcp ready on stdio` comes from the server's stderr: logs go to the terminal, never into the message stream.

## Notes

- The same JSON-RPC messages travel over both transports: stdio (this lesson) and Streamable HTTP (Lesson 5).
- Production tip: give every request a timeout. `wire.ts` waits forever. The SDK client gives up after 60 seconds by default and sends the server `notifications/cancelled`.

## Exercise

Add a timeout to `request()` in `wire.ts`: if no reply arrives within 5 seconds, reject the promise, remove the id from `waiting`, and send `notifications/cancelled` with `{ requestId: id }` in its params.
