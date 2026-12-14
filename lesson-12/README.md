# Lesson 12: OAuth for issue-mcp (tokens, scopes, 401 and 403)

> **Hinglish summary:** issue-mcp ka HTTP darwaza ab tak khula tha. Ab us par taala: ek alag `auth-server` (OAuth `client_credentials` grant) har app ko 10 minute ka JWT deta hai. issue-mcp har message par token check karta hai: signature, issuer, audience (`aud`), expiry, aur scope (`issues:read` ya `issues:write`). Token nahi to 401, scope kam to 403. team-assistant mein SDK ka `ClientCredentialsProvider` token khud laata hai.

This folder holds all four projects, so it runs on its own:

- `auth-server` (new): the authorization server. It checks an app's id and secret and hands out short-lived, signed tokens. It never sees an issue.
- `issue-mcp`: the resource server. It checks tokens with the auth server's public key. It never sees a secret.
- `deploy-agent`: as in Lesson 9 (streaming), with the API keys from Lesson 8.
- `team-assistant`: now asks for a token before it talks to issue-mcp, plus a new read-only app, `standup`.

Tested with `@modelcontextprotocol/sdk` 1.32.3, `jose` 6.3, `@a2a-js/sdk` 1.3.0 and TypeScript 7. The commands below also use `curl` and `jq`.

```bash
for d in auth-server issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done
(cd auth-server && npm run -s new-client -- team-assistant issues:read issues:write | tail -1 > ../team-assistant/assistant.secret)
(cd auth-server && npm run -s new-client -- standup issues:read | tail -1 > ../team-assistant/standup.secret)
(cd deploy-agent && npm run -s new-key -- assistant deployer > ../team-assistant/assistant.key)

# terminal 1: the three servers
cd team-assistant
npm run serve --prefix ../auth-server & npm run serve --prefix ../issue-mcp & npm run agent --prefix ../deploy-agent

# terminal 2
cd team-assistant
export ASSISTANT_SECRET=$(cat assistant.secret) STANDUP_SECRET=$(cat standup.secret) DEPLOY_KEY=$(cat assistant.key)
curl -si -X POST 127.0.0.1:3000/mcp -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | grep -iE '^HTTP|^www'   # 401
curl -s 127.0.0.1:3000/.well-known/oauth-protected-resource/mcp | jq
curl -s 127.0.0.1:4000/.well-known/oauth-authorization-server | jq
npm run report -- "Login page slow" "Takes 9 seconds to load."   # the SDK gets a token by itself
npm run standup                  # read: allowed
npm run standup -- close 7       # write: 403, not allowed

# attacks
curl -s -u standup:$STANDUP_SECRET -d grant_type=client_credentials -d "scope=issues:read issues:write" \
  -d resource=http://127.0.0.1:3000/mcp 127.0.0.1:4000/token | jq        # invalid_scope
curl -s -u standup:$STANDUP_SECRET -d grant_type=client_credentials -d scope=issues:read \
  -d resource=http://127.0.0.1:3000/mcp 127.0.0.1:4000/token | jq -r .access_token > token.txt
cut -d. -f2 token.txt | jq -R '@base64d | fromjson'                      # what is inside a token
npm run forge                    # edit the token's scope: 401, signature verification failed

npm run ship -- 2 fix-checkout   # MCP + A2A, with a token
```

## Files

- `auth-server/src/clients.ts`: the registered apps. Each has a secret (only its SHA-256 hash is stored) and the most scopes it may ever get.
- `auth-server/src/new-client.ts`: `npm run new-client -- <id> <scope...>` registers an app and prints its secret once.
- `auth-server/src/server.ts`: `/.well-known/oauth-authorization-server` (metadata), `/jwks.json` (the public key) and `POST /token`. The token endpoint answers three questions: who is asking (Basic auth: id and secret), for which server (`resource`, which becomes the token's `aud`), and which scopes (only what was asked, never more than the app may have). The token is an ES256 JWT that lives 10 minutes (`TOKEN_TTL` seconds).
- `issue-mcp/src/auth.ts`: `checkToken()` verifies the signature, issuer, audience and expiry with `jose`. `scopeFor()` says which scope a message needs: only `list_issues` reads; every other tool needs `issues:write`, and a new tool is write by default.
- `issue-mcp/src/server.ts`: the HTTP door serves `/.well-known/oauth-protected-resource/mcp` (RFC 9728) and answers 401 with `WWW-Authenticate: Bearer resource_metadata=...` when there is no valid token, and 403 `insufficient_scope` when the scope is missing. The stdio door stays local, with no token.
- `team-assistant/src/tracker.ts`: `connectTracker(clientId, scope, secret)` gives the SDK a `ClientCredentialsProvider`. On a 401, the SDK reads the metadata, finds the auth server, gets a token and sends again. `expectedIssuer` makes sure the secret goes only to our own auth server.
- `team-assistant/src/standup.ts`: a read-only app (`standup`, `issues:read`). Its `close` must fail.
- `team-assistant/src/forge.ts`: an attack. It edits a real read-only token to add `issues:write` and sends `close`.

## Who checks what

| Where | Check | If it fails |
|---|---|---|
| auth-server | id and secret | `invalid_client` |
| auth-server | the scopes are within the app's limit | `invalid_scope` |
| issue-mcp | signature, issuer, `aud`, expiry | 401 |
| issue-mcp | the scope this message needs | 403 |

Note: with `client_credentials`, the SDK always asks for the scopes you give the provider. When the server answers 403, the SDK asks once more, gets the same scopes and gives up ("Server returned 403 after trying upscoping").

## Production tip

Do not write your own authorization server: use a ready one (Keycloak, Auth0, Microsoft Entra, Amazon Cognito). Always use HTTPS. Keep secrets in env or a vault, never in code. Never pass a token you got on to another server: every server gets its own token, and that is what `aud` is for.

## Exercise

Start the auth-server with `TOKEN_TTL=5`. Write a script that calls `list_issues`, waits 6 seconds and calls it again; watch the server log (401, then the SDK gets a new token by itself). Bonus: add a scope `issues:create` for the public form, so it can file issues but not close them.
