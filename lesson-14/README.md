# Lesson 14: A2A push notifications (the agent calls you)

> **Hinglish summary:** Ab tak team-assistant deploy-agent se baar baar poochhta tha: ho gaya? (polling, Lesson 6), ya line khuli rakhta tha (streaming, Lesson 9). Aaj **push**: `ship --push` job deta hai aur turant exit. deploy-agent har badlaav team **bot** ke webhook par POST karta hai, aur aakhri push par bot MCP se issue band karta hai. Suraksha: agent sirf allowed hosts par push karta hai (SSRF se bachao), har job ka apna Bearer token, aur token ek hi task ka. Bot band tha? `catch-up`.

This folder holds all five projects from Lesson 13. Tested with `@modelcontextprotocol/sdk` 1.32.3, `jose` 6.3, `@a2a-js/sdk` 1.3.0 and TypeScript 7.

```bash
for d in auth-server issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done
cd team-assistant
(cd ../auth-server && npm run -s new-client -- team-assistant issues:read issues:write | tail -1 > ../team-assistant/assistant.secret)
(cd ../deploy-agent && npm run -s new-key -- assistant deployer > ../team-assistant/assistant.key)
export ASSISTANT_SECRET=$(cat assistant.secret) DEPLOY_KEY=$(cat assistant.key)

npm run serve --prefix ../auth-server & npm run serve --prefix ../issue-mcp & npm run agent --prefix ../deploy-agent &
npm run bot &                                  # the team bot: a webhook on 127.0.0.1:4300

npm run ship -- 2 fix-checkout --push          # exits at once; a few seconds later the bot closes #2
npm run ship                                   # #2 is gone from the open list

# a fake push: the token is not one we handed out -> 401
curl -si -X POST http://127.0.0.1:4300/a2a-push -H 'Authorization: Bearer wh_i_am_deploy_agent' \
  -d '{"statusUpdate":{"taskId":"any","contextId":"","status":{"state":"TASK_STATE_COMPLETED"}}}' | head -1

# a webhook somewhere else (here: a cloud metadata address) -> deploy-agent refuses the job
HOOK_URL=http://169.254.169.254/latest/meta-data npm run ship -- 3 fix-footer --push

# the bot is down: the pushes are lost (the SDK does not retry)
fuser -k 4300/tcp
npm run ship -- 3 fix-footer --push
sleep 6; cat data/jobs.json                    # the job is still waiting
npm run bot -- catch-up                        # one GetTask per waiting job: #3 closed
```

## Files

- `deploy-agent/src/agent.ts`: the card says `pushNotifications: true`. The request handler gets a push store and the SDK's `DefaultPushNotificationSender` (3 second timeout), which POSTs every task event to the task's webhook. The executor did not change.
- `deploy-agent/src/push.ts`: `AllowListPushStore` checks each webhook before it is saved. The host must be in `HOOK_HOSTS` (default `127.0.0.1:4300`) and the config must carry a Bearer token. Otherwise the job is refused and never starts.
- `team-assistant/src/deployer.ts`: new `start()`, which sends the job with `taskPushNotificationConfig` (URL plus `authentication: { scheme: "Bearer", credentials }`) and `returnImmediately: true`. Also new: `get()`, a single GetTask.
- `team-assistant/src/jobs.ts`: one random token per job (`wh_...`). `data/jobs.json` keeps only its SHA-256 hash, with the issue, the branch and the task id.
- `team-assistant/src/ship.ts`: `--push` creates the job, starts it, binds the token to the task id, and exits.
- `team-assistant/src/bot.ts`: the webhook (`node:http`, `POST /a2a-push`).
  - Unknown or missing token: 401. A real token used for a different task: 403.
  - The body is one A2A `StreamResponse`, the same shape as a streaming event. It is read with `StreamResponse.fromJSON`.
  - It answers 200 first. On the final state it kills the token, then uses MCP: COMPLETED closes the issue, FAILED opens a P1 issue.
  - `npm run bot -- catch-up` does one GetTask per waiting job, for when the bot was down.

## Who checks what

| Check | Where | Why |
|---|---|---|
| Webhook host allowlist | deploy-agent | the caller picks the URL: without it, anyone with a key could make the agent POST to internal addresses (SSRF) |
| A new token per job | team-assistant | one leaked token is not all of them |
| Only the token's hash is stored | team-assistant | reading the file is not enough to fake a push |
| A token belongs to one task | bot | a real token on another task is still a fake (403) |
| Missed push? `catch-up` | bot | the SDK sends each push once, with no retry |

## Production tip

Use https for the webhook: localhost is only for the demo. Answer 200 first and do slow work afterwards, because the agent waits only 3 seconds. The SDK does not retry, so if the work matters, keep a catch-up (or a queue).

## Exercise

Run `npm run ship -- 5 hindi-search --push`. That branch fails its tests: what does the bot do? Look for the new issue. Bonus: make the bot run the catch-up by itself when it starts.
