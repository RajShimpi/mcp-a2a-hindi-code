# Lesson 3: issue-mcp with a real AI host (Claude Code)

> **Hinglish summary:** Is lesson mein hamara `issue-mcp` server ek asli AI host, Claude Code, ke saath chala. LLM tool chunta hai, host chalata hai. Tool ki description hi AI ka guide hai, isliye humne usme likha ki tool kab use karna hai aur priority ke niyam kya hain. `.mcp.json` se server joda, `calls.log` mein dekha ki AI ne asal mein kya bheja, aur permissions se `create_issue` ko block karke dekha.

This folder continues the Lesson 2 project. Tested with `@modelcontextprotocol/sdk` 1.32.2, zod 4.6.7 and Claude Code 2.1.

```bash
cd issue-mcp
npm install
npm run build
claude -p "Safari par login page crash ho raha hai, koi bhi user login nahi kar pa raha. Footer mein ek spelling mistake bhi hai. Dono ke issues bana do, phir saare open issues dikhao." --mcp-config .mcp.json --allowedTools "mcp__issues"
cat calls.log
```

## What changed

- `src/server.ts`
  - Tool descriptions now say **what** each tool does and **when** to use it. `create_issue` tells the AI to call `list_issues` first (duplicate check) and gives priority rules: P0 = users blocked or data loss, P1 = a main feature broken, P2 = minor bug, P3 = cosmetic.
  - `logCall()` appends every tool call (name + arguments) to `calls.log` in the project folder. The path comes from `import.meta.url`, so it works no matter which folder the host starts the server from. Never `console.log` in a stdio server.
- `.mcp.json`: project config for Claude Code. The server is named `issues`, so its tools appear as `mcp__issues__create_issue` and `mcp__issues__list_issues`. Commit it so the whole team gets the same setup (Claude Code asks once before it trusts a project server; `--mcp-config` loads it directly).
- `src/try.ts` and `src/wire.ts` from Lessons 1 and 2 are still here.

## What we saw (Claude Code)

`calls.log` after the first prompt:

```
list_issues {}
create_issue {"title":"Login page crashes on Safari, users cannot log in","priority":"P0"}
create_issue {"title":"Spelling mistake in footer","priority":"P3"}
list_issues {"status":"open"}
```

The AI checked for duplicates first and picked P0 and P3 from the rules in the description. Your titles may be worded differently: the model writes them.

With only the read tool allowed, the write call never reaches the server:

```bash
claude -p "Checkout page bahut slow hai. Iska issue bana do." --mcp-config .mcp.json --allowedTools "mcp__issues__list_issues"
cat calls.log   # only: list_issues {}
```

## Other hosts

The same server works in any MCP host; only the config file differs: Claude Desktop (`claude_desktop_config.json`, key `mcpServers`), Cursor (`.cursor/mcp.json`, `mcpServers`), VS Code (`.vscode/mcp.json`, `servers`). Use an absolute path to `build/server.js` when the host does not start in this folder.

## Exercise

Add a rule to the `create_issue` description: security bugs are always P0. Then ask Claude: "Password reset link kisi aur ke email par ja raha hai". Check `calls.log`: which priority did the AI choose?
