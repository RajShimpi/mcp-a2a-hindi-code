# Lesson 6: the first A2A agent, deploy-agent (long jobs as tasks)

> **Hinglish summary:** Paanch lessons MCP par the. Is lesson se A2A shuru: `deploy-agent` ek A2A agent hai jo builds aur staging deploys ko lambe kaam (tasks) ki tarah chalata hai. Agent Card `/.well-known/agent-card.json` par hai, executor task, status updates aur artifact publish karta hai, aur client `returnImmediately` se task id turant leta hai, phir `GetTask` se poll karta hai. Production deploy ka naam aaya, to task seedhe REJECTED.

A new project next to `issue-mcp`. Tested with `@a2a-js/sdk` 1.3.0, express 5.3.0 and TypeScript 7.

**Simulated:** the build steps only wait and print log lines. Nothing is really built or deployed. The branch `hindi-search` always fails its tests, so you can see the FAILED state.

```bash
cd deploy-agent
npm install
npm run build
npm run agent          # terminal 1: deploy-agent on http://localhost:4100

# terminal 2
curl -s localhost:4100/.well-known/agent-card.json | jq '{name, description, url: .supportedInterfaces[0].url, skills: [.skills[].name]}'
npm run try -- "build main"                  # WORKING step 1/3 ... COMPLETED + artifact
npm run try -- "build hindi-search"          # FAILED at npm test
npm run try -- "deploy main to production"   # REJECTED: staging only
npm run try -- "deploy main to staging"      # 4/4 steps, COMPLETED
```

## Files

- `src/agent.ts`: the whole agent.
  1. The **Agent Card**: name, description, the JSON-RPC url, and two skills (`build`, `deploy`) with examples. Streaming is off for now (Lesson 9).
  2. The **executor**: for every new task it publishes the task itself (SUBMITTED), checks the rules first (anything with "prod" is REJECTED), then runs the steps with a WORKING status message for each one. Failing tests give FAILED with the reason. On success the result goes into an **artifact** ("Build report"), then COMPLETED.
  3. **Wiring**: `DefaultRequestHandler` with an `InMemoryTaskStore`, the card at `/.well-known/agent-card.json` and JSON-RPC at `/a2a`, on `127.0.0.1:4100`.
- `src/try.ts`: an A2A client. `ClientFactory` reads the card, `sendMessage` with `returnImmediately: true` gets the task id at once, then it polls `getTask` every second and prints each change until the task ends.
- `src/parts.ts`: small helpers to build messages and statuses and to read text out of parts.

## Status message or artifact?

A status message says what is happening now (`step 2/3: npm test`). An artifact is the result of the work (the build report), and it stays on the task after the task ends.

## Production tip

Polling is not free: every client sends one request every second. Poll less often, or use streaming (Lesson 9) or push notifications (Lesson 14) for long jobs. The `InMemoryTaskStore` loses every task when the agent restarts (Lesson 15). There is no auth yet, so the agent only listens on `127.0.0.1`.

## Exercise

Add a `rollback` skill. For "rollback staging", run two steps and put "staging is back on the previous build" in the artifact. Add the skill to the card too. Then run `npm run try -- "rollback staging"`.
