# Lesson 1: MCP aur A2A Kya Hai?

> **Hinglish summary:** Is lesson mein humne dekha ki AI ke paas dimaag hai par haath nahi. MCP AI ko tools se jodta hai, aur A2A ek AI agent ko doosre agent se. Phir humne apna pehla MCP server banaya, `issue-mcp`, jismein do tools hain: `create_issue` aur `list_issues`.

This folder has the code typed and run in the video: a small MCP server for a team issue tracker, and a test host that calls it. Tested with `@modelcontextprotocol/sdk` 1.32.2 and zod 4.6.7.

```bash
cd issue-mcp
npm install
npm run build
npm run try
```

## Files

- `src/server.ts`: the MCP server over stdio, with two tools. `create_issue` takes a title and a priority (P0 to P3). `list_issues` lists issues, most urgent first, optionally filtered by status.
- `src/try.ts`: acts as the host (like Claude or an IDE). It starts the server, lists its tools, creates three issues and lists the open ones.

## Expected output

```
tools: create_issue, list_issues
Created #1 [P0] Login page crash on Safari
Created #2 [P3] Typo in footer
Created #3 [P1] Slow search API
open issues:
#1 [P0] Login page crash on Safari (open)
#3 [P1] Slow search API (open)
#2 [P3] Typo in footer (open)
```

## Notes

- Issues live in memory, so they are gone when the server stops. Lesson 5 saves them to a file and adds `assign` and `close`.
- In a stdio server, never use `console.log`: stdout carries the protocol messages. Log with `console.error`.

## Exercise

Add a third tool, `count_issues`, that returns how many issues are open for each priority. Call it from `try.ts`.
