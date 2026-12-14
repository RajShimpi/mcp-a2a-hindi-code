# Lesson 7: MCP + A2A together (the team assistant ships an issue)

> **Hinglish summary:** Aaj dono protocol saath. `team-assistant` ek chhota program hai jo MCP se `issue-mcp` ka issue padhta hai, A2A se `deploy-agent` ko deploy ka kaam deta hai, aur nateeje ke hisaab se MCP se issue band karta hai (COMPLETED), naya issue banata hai (FAILED), ya kuch nahi badalta (REJECTED). Abhi isme koi AI nahi: sirf saaf niyam (AI Lesson 11 mein).

This folder holds all three projects, so it runs on its own: `issue-mcp` (as in Lesson 5), `deploy-agent` (as in Lesson 6) and the new `team-assistant`. Tested with `@modelcontextprotocol/sdk` 1.32.2, `@a2a-js/sdk` 1.3.0 and TypeScript 7.

**Simulated:** the deploy steps only wait and print log lines. Nothing is really built or deployed. The branch `hindi-search` always fails its tests.

```bash
for d in issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done

# terminal 1: both servers
cd team-assistant
npm run serve --prefix ../issue-mcp & npm run agent --prefix ../deploy-agent

# terminal 2
cd team-assistant
npm run ship                                     # MCP: the open issues
npm run ship -- 2 fix-checkout                   # COMPLETED -> MCP close #2
npm run ship -- 5 hindi-search                   # FAILED    -> MCP create_issue #7, #5 stays open
npm run ship -- 4 fix-reset-email production     # REJECTED  -> nothing changes
npm run ship -- 2 fix-checkout                   # #2 is not open: no deploy at all
```

To start over with the sample issues, delete `issue-mcp/data`.

## Files (team-assistant)

- `src/tracker.ts`: the MCP side. An MCP `Client` over `StreamableHTTPClientTransport` to `http://127.0.0.1:3000/mcp`. `issue(id)` reads the resource `issues://{id}` (Lesson 4); `call(name, args)` runs a tool and returns its text and whether it worked.
- `src/deployer.ts`: the A2A side. It reads the Agent Card first with `DefaultAgentCardResolver`, builds the client from that card with `ClientFactory().createFromAgentCard()`, and `run()` sends one job with `returnImmediately: true`, then polls `getTask` until the task ends (Lesson 6).
- `src/ship.ts`: the team assistant. No arguments: list the open issues. With an id and a branch: (1) MCP: read the issue, stop if it is not open; (2) A2A: check the card has a `deploy` skill, send `deploy <branch> to <env>` and print every step; (3) MCP again: `close` on COMPLETED, `create_issue` (P1, with the reason) on FAILED, nothing on REJECTED.
- `src/parts.ts`: the same small A2A helpers as Lesson 6.

## MCP or A2A?

| | MCP | A2A |
|---|---|---|
| The other side | a tool server | an agent |
| The work | short, answered at once | long, a task with states |
| Who decides | you, the caller | the agent too (it can reject) |
| Here | read, `close`, `create_issue` | deploy |

## Production tip

What if the deploy worked but `close` failed because the tracker was down? Now the two systems tell different stories. Log the result and retry `close`: closing an already closed issue is safe, it only returns an error. There is no auth yet, so anyone who reaches `deploy-agent` can send it jobs (Lesson 8).

## Exercise

On FAILED, take one more step: `assign` the new issue to `asha`. Then run `npm run ship -- 5 hindi-search` and check `npm run ship`: is the new issue with `@asha`?
