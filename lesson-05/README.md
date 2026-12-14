# Lesson 5: make issue-mcp real (a file, assign/close, stdio + HTTP)

> **Hinglish summary:** Ab tak issues memory mein the, aur har host apni alag copy chalata tha. Is lesson mein issues `data/issues.json` mein save hote hain (temp file + rename ke saath), do naye tools `assign` aur `close` aate hain, aur ek hi tracker ke do darwaze hain: stdio aur Streamable HTTP. Phir Claude Code aur curl dono ek hi URL par, ek hi data dekhte hain.

This folder continues the Lesson 4 project. Tested with `@modelcontextprotocol/sdk` 1.32.2, zod 4.6.7 and Claude Code 2.1.

```bash
cd issue-mcp
npm install
npm run build
npm run try            # stdio: assign #4, close #3, list. Run it twice: the second run sees the saved file
jq -c '.[] | {id, status, assignee}' data/issues.json
```

HTTP, in two terminals:

```bash
npm run serve          # terminal 1: issue-mcp on http://127.0.0.1:3000/mcp

# terminal 2
curl -s localhost:3000/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq -c '[.result.tools[].name]'
claude -p "Safari wala login crash fix ho gaya, use band kar do. Aur checkout slow wala issue Rahul ko de do." \
  --mcp-config team.mcp.json --allowedTools "mcp__issues"
```

## Files

- `src/store.ts`: the `Issue` type (new field `assignee`), the sample issues for the first run, `load()` (reads the file on every call, because another process may have changed it) and `save()` (writes `issues.json.tmp`, then renames it, so a crash never leaves a half-written file).
- `src/tracker.ts`: `createServer()` builds the whole MCP server: the tools `create_issue`, `list_issues`, `assign`, `close`, the resources from Lesson 4 and the `triage` prompt. Every tool does load, change, save. Bad input returns `isError: true` with a clear reason.
- `src/server.ts`: two doors to the same tracker. With no flag it uses stdio (the host starts its own copy). With `--http` it runs Streamable HTTP on `127.0.0.1:3000/mcp`, stateless: a fresh server and transport for every POST, and the state lives in the file. Each request's method is logged to stderr.
- `team.mcp.json`: Claude Code config for the HTTP server (`"type": "http"` and a `url`, no command). `.mcp.json` still starts the stdio door.
- `src/try.ts`: a host without an AI that calls `assign`, `close` and `list_issues`. `src/wire.ts` from Lesson 2 is still here.

To start over with the sample issues, delete the `data` folder.

## stdio or HTTP?

| | stdio | HTTP |
|---|---|---|
| Who runs the server | the host, its own copy | you, once |
| How many people | one | the whole team |
| Config | `command` + `args` | `type: http` + `url` |

## Production tip

There is no login yet, so the server only listens on `127.0.0.1`. Add auth before you open it to a network (Lesson 12). The JSON file is for learning: two writes at the same moment can lose one update. A real team tracker uses SQLite or Postgres.

## Exercise

Add a `reopen` tool that opens a closed issue again. Then tell Claude Code, over HTTP: "Safari wala crash phir aa gaya". Check `data/issues.json`: is #1 open again?
