# Lesson 8: A2A authentication (API keys, roles, a public Agent Card)

> **Hinglish summary:** `deploy-agent` par taala. Agent Card sabke liye khula rehta hai, par `/a2a` par har job ke liye teammate ki apni API key chahiye (header `X-API-Key`). File mein sirf key ka SHA-256 hash save hota hai. Bina key ya galat key par 401 (authentication), aur sahi key par bhi chhota role ho to task REJECTED (authorization).

This folder continues the Lesson 6 `deploy-agent`. Tested with `@a2a-js/sdk` 1.3.0, express 5.3.0 and TypeScript 7.

**Simulated:** the build steps only wait and print log lines. Nothing is really built or deployed.

```bash
cd deploy-agent
npm install
npm run build
npm run agent                                    # terminal 1

# terminal 2
curl -s localhost:4100/.well-known/agent-card.json | jq .securitySchemes   # public, no key
npm run try -- "build main"                      # 401: missing X-API-Key header
npm run new-key -- asha deployer | tee asha.key  # the key is shown once
npm run new-key -- rohan builder | tee rohan.key
cat data/keys.json                               # only hashes, names and roles
DEPLOY_KEY=dk_guess npm run try -- "build main"                      # 401: unknown API key
DEPLOY_KEY=$(cat rohan.key) npm run try -- "build main"              # COMPLETED, by rohan
DEPLOY_KEY=$(cat rohan.key) npm run try -- "deploy main to staging"  # REJECTED: only deployers deploy
DEPLOY_KEY=$(cat asha.key) npm run try -- "deploy main to staging"   # COMPLETED, by asha
```

`data/` and `*.key` are in `.gitignore`. Never commit keys.

## Files

- `src/keys.ts`: one key per teammate. `newKey(name, role)` makes a random `dk_...` key, saves only its SHA-256 hash (with the name and role) in `data/keys.json`, and returns the key once. `whoHas(key)` hashes an incoming key and looks it up. The file is read on every request, so new or removed keys work without a restart.
- `src/new-key.ts`: the team lead's command, `npm run new-key -- <name> <builder|deployer>`.
- `src/agent.ts`:
  - The card declares `securitySchemes` (an `apiKey` scheme named `teamKey`, in the header `X-API-Key`) and `securityRequirements`. The card says how to authenticate; the key itself comes from the team lead.
  - `requireKey`, an express middleware on `/a2a` only: no key or an unknown key gives 401 before the request reaches the agent. The card route has no lock.
  - `userBuilder` turns the teammate into the SDK's `User` (`TeamUser`). The executor reads it from `ctx.context.user`, logs the name on every line and puts it in the build report.
  - Authorization: a `deploy` from anyone whose role is not `deployer` is REJECTED.
- `src/try.ts`: the client reads the key from `DEPLOY_KEY` (never from the code) and sends it with `serviceParameters` on `sendMessage` and `getTask`. Reading the card needs no key.

## Authentication or authorization?

| | Question | Answer here |
|---|---|---|
| Authentication | Who are you? | no key / unknown key: 401 |
| Authorization | What may you do? | builder asks to deploy: REJECTED |

## Production tip

The key travels as plain text in a header: always use HTTPS. Right now anyone with a valid key can read any task with `getTask`; store the owner with each task and check it. Large systems use short-lived OAuth tokens instead of static keys (for MCP, see Lesson 12).

## Exercise

Add a `revoke` command: `npm run revoke -- rohan` removes Rohan's entry from `data/keys.json`. Then run `build main` with Rohan's old key: do you get 401? No restart needed.
