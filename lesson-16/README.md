# Lesson 16: MCP live updates (issue-mcp tells you when an issue changes)

> **Hinglish summary:** Ab tak client ko baar baar poochhna padta tha: kuchh badla? Aaj issue-mcp khud batata hai. HTTP door par ab **sessions** hain (POST, GET stream, DELETE). Client `issues://open` ko **subscribe** karta hai. `live.ts` `data/issues.json` par nazar rakhta hai, to koi bhi badlav (tool, script, haath se) `notifications/resources/updated` bhejta hai, aur usmein **sirf URI** hota hai. Client apne token se dobara padhta hai. team-assistant ka `npm run board` ek read-only live board hai, jo issue-mcp ke restart par naya session banakar dobara subscribe karta hai. Ye course ka aakhri lesson hai.

This folder holds all five projects from Lesson 15. Tested with `@modelcontextprotocol/sdk` 1.32.3, `@a2a-js/sdk` 1.3.0, TypeScript 7 and Node 26. `jq` is used only to change `data/issues.json` by hand.

```bash
for d in auth-server issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done
(cd deploy-agent && npm run db:upgrade)

cd team-assistant
(cd ../auth-server && npm run -s new-client -- team-assistant issues:read issues:write | tail -1 > ../team-assistant/assistant.secret)
(cd ../auth-server && npm run -s new-client -- standup issues:read | tail -1 > ../team-assistant/standup.secret)
(cd ../deploy-agent && npm run -s new-key -- assistant deployer > ../team-assistant/assistant.key)
export ASSISTANT_SECRET=$(cat assistant.secret) STANDUP_SECRET=$(cat standup.secret) DEPLOY_KEY=$(cat assistant.key)
npm run serve --prefix ../auth-server & npm run serve --prefix ../issue-mcp & (cd ../deploy-agent && npm run agent &) ; npm run bot &

# a second terminal (same exports): the live board, read-only
npm run board

# back in the first terminal: watch the board
npm run ship -- 2 fix-checkout --push          # the bot closes #2   -> board: - #2 closed
npm run report -- "Cart total shows NaN" "Add 2 items, remove 1."   # -> board: + #7
J=../issue-mcp/data/issues.json
jq '(.[] | select(.id==3)).priority = "P2"' $J > t.json && mv t.json $J   # a hand edit -> board: ~ #3 [P2]
fuser -k 3000/tcp                              # stop issue-mcp           -> board: issue-mcp gone
jq '(.[] | select(.id==4)).assignee = "asha"' $J > t.json && mv t.json $J # nobody to tell
npm run serve --prefix ../issue-mcp &          # board: new session, subscribed again, ~ #4 (open, @asha)
```

## Files

- `issue-mcp/src/server.ts`: the HTTP door keeps **sessions** now. A stateless server forgets the client after each POST, so it has nobody to notify. `POST /mcp` = a message from the client (a new session starts with `initialize`), `GET /mcp` = the stream for the server's messages, `DELETE /mcp` = end the session. The token and scope are still checked on every request, and a session can only be used by the app (`client_id`) that opened it. An unknown session id (for example after a restart) gets 404, so the client starts a new one.
- `issue-mcp/src/live.ts`: watches the `data/` folder (save() writes a temp file and renames it, so the file is replaced, not edited), waits 100 ms so one save gives one check, and compares with the last snapshot: which issues changed, did the open list change, was an issue added or removed. Any writer counts: our tools, the stdio copy of issue-mcp, a script, a hand edit.
- `issue-mcp/src/tracker.ts`: capability `resources: { subscribe: true, listChanged: true }`, handlers for `resources/subscribe` (only `issues://open` or a real `issues://{id}`, at most 20 per session) and `resources/unsubscribe`. On a change it sends `notifications/resources/updated` with **only the URI**, and `notifications/resources/list_changed` when an issue was added or removed. When the session closes, its subscriptions go too.
- `issue-mcp/src/store.ts`: exports `DIR` for `live.ts`.
- `team-assistant/src/tracker.ts`: `close()` sends DELETE first, so short commands (ship, report) leave no session behind. It also exposes the MCP client for the board.
- `team-assistant/src/board.ts`: `npm run board`, client `standup` (only `issues:read`). Subscribes first, then reads (read first and a change in between is lost). On each notification it reads `issues://open` again and prints only the difference: `+` new, `~` changed, `-` no longer open. When issue-mcp goes away it makes a new session, subscribes again and reads once, so changes made while the server was down still show.

## Which notification

| Notification | When | What the client does |
|---|---|---|
| `notifications/resources/updated` | the data behind a subscribed URI changed | read that URI again |
| `notifications/resources/list_changed` | a resource was added or removed | `resources/list` again |
| `notifications/tools/list_changed` | the tools changed | `tools/list` again |
| `notifications/prompts/list_changed` | the prompts changed | `prompts/list` again |

## Production tip

Sessions live in memory, so this works with one copy of issue-mcp. For several copies, use sticky sessions or a shared session store. Remove sessions of clients that left without DELETE after an idle timeout. And when many changes come at once, one notification is enough.

## Exercise

Add `npm run board -- 5`: also subscribe to `issues://5` and print its status when it changes. Bonus: the server closes sessions that sent nothing for 10 minutes.
