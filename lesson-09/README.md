# Lesson 9: A2A streaming (a live deploy log, reconnecting to a running task)

> **Hinglish summary:** Polling ki jagah streaming. `deploy-agent` ek hi request par deploy ka poora log, live, line by line bhejta hai: har log line ek artifact chunk (`append: true`). Naya client `watch.ts` `sendMessageStream` aur `for await` se events padhta hai. Connection toot jaaye, to `resubscribeTask` se wapas judo: pehla event poora task hai, chhooti hui lines ke saath. `build main` ke liye polling: 6 requests, streaming: 1.

This folder continues the Lesson 8 `deploy-agent` (API keys stay). Tested with `@a2a-js/sdk` 1.3.0, express 5.3.0 and TypeScript 7.

**Simulated:** the build steps only wait and print log lines. Nothing is really built or deployed.

```bash
cd deploy-agent
npm install
npm run build
npm run new-key -- asha deployer | tee asha.key
npm run agent                                    # terminal 1: logs every request and its JSON-RPC method

# terminal 2
export DEPLOY_KEY=$(cat asha.key)
npm run watch -- "deploy main to staging"        # every step and log line, live
npm run watch -- "build hindi-search"            # FAIL line, then FAILED
timeout 3 npm run watch -- "deploy fix-checkout to staging" | tee job.txt   # the connection drops
npm run watch -- --task $(head -1 job.txt | cut -d' ' -f2)                  # log so far, then the rest live
npm run try -- "build main"                      # polling, for comparison: 1 SendMessage + 5 GetTask
npm run watch -- "build main"                    # streaming: 1 request
```

`data/` and `*.key` are in `.gitignore`. Never commit keys.

## Files

- `src/agent.ts`:
  - The card says `capabilities.streaming: true`.
  - Each step prints log lines (`LOGS`). Each line is published as an `artifactUpdate` of one artifact, `log` ("Deploy log"): the first chunk has `append: false`, the rest `append: true`, so the task ends with one artifact that holds every line. A polling client gets the same log in that artifact.
  - The `hindi-search` branch has failing tests: a `FAIL` line, then the task is FAILED.
  - `requireKey` logs every request with the teammate's name and the JSON-RPC method (`SendStreamingMessage`, `SubscribeToTask`, `SendMessage`, `GetTask`), so you can count them. `express.json()` runs first so the method can be read.
- `src/watch.ts`: the streaming client. `sendMessageStream` returns an async generator; `for await` prints every event (the task, status updates, artifact updates) and ends when the task reaches a final state. `--task <id>` reconnects with `resubscribeTask`.
- `src/try.ts`: the polling client from Lesson 6, kept for comparison. It prints the log artifact as a line count.

## Polling or streaming?

| | Polling (`try.ts`) | Streaming (`watch.ts`) |
|---|---|---|
| Requests for `build main` | 6: 1 SendMessage + 5 GetTask | 1 |
| A step starts | seen at the next poll | seen at once |
| Log lines | only at the end | live, one by one |
| The connection drops | the next poll goes on | `resubscribeTask` |
| Card | nothing needed | `streaming: true` |

## Production tip

Do not call `getTask` and then subscribe: a line published in between is lost. The first event of `resubscribeTask` is already a snapshot of the task, with the log so far. Proxies and load balancers cut long-lived connections, so always have a way to reconnect. `InMemoryTaskStore` loses every task when the agent restarts (see Lesson 15). For jobs that run for hours, use push notifications instead of an open connection (see Lesson 14).

## Exercise

In `watch.ts`, print how long each step took: `WORKING  step 2/4: npm test  (1.0s)`. Hint: remember `Date.now()` at every status update. Bonus: a `--quiet` flag that hides the log lines and shows only the status.
