# Lesson 13: The server asks the client (roots, sampling, elicitation)

> **Hinglish summary:** Ab tak client poochhta tha, server jawab deta tha. Aaj ulta: issue-mcp client se teen sawaal poochhta hai. **Roots**: kaunse folder padhun? (`find_todos` shop-app ke code mein `TODO(#id)` dhoondhta hai.) **Sampling**: apna LLM udhaar do (`standup_summary` client ke Claude se standup note likhwata hai). **Elicitation**: insaan se poochho (P0 issue band karne se pehle "kya fix hua?"). `host.ts` ek chhota host hai jo issue-mcp ko stdio par chalata hai aur teeno sawaalon ka jawab deta hai.

This folder holds all four projects from Lesson 12, plus `shop-app`, a tiny sample code base for the roots demo. Tested with `@modelcontextprotocol/sdk` 1.32.3, `jose` 6.3, `@a2a-js/sdk` 1.3.0, TypeScript 7 and Claude Code 2.1.

**Why stdio?** For the server to ask the client something, the connection must stay open while the tool runs. Our HTTP door (Lesson 5) is stateless: a new server for every request, with JSON replies. So `host.ts` starts issue-mcp over stdio, the way Claude Code does.

**You need** the `claude` command (Claude Code), signed in, for the sampling demo (`llm.ts` runs it headless, as in Lesson 11).

```bash
for d in auth-server issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done
cd team-assistant

npm run host -- todos     # roots: issue-mcp may read only ../shop-app
npm run host -- standup   # sampling: issue-mcp borrows our Claude for a 3-line standup note
npm run host -- close 1   # elicitation: #1 is P0, so you are asked what fixed it (type yes, then the fix)
npm run host -- close 4   # answer "no": declined, #4 stays open
npm run host -- close 3   # P3: closes with no question

# the same answers can be piped in
printf 'yes\nShipped the new Safari build (v2.4)\n' | npm run host -- close 1
```

Over HTTP (the bot from Lesson 12, with a token) a P0 cannot be closed, because that client cannot ask a human:

```bash
(cd ../auth-server && npm run -s new-client -- team-assistant issues:read issues:write | tail -1 > ../team-assistant/assistant.secret)
(cd ../deploy-agent && npm run -s new-key -- assistant deployer > ../team-assistant/assistant.key)
npm run serve --prefix ../auth-server & npm run serve --prefix ../issue-mcp & npm run agent --prefix ../deploy-agent
export ASSISTANT_SECRET=$(cat assistant.secret) DEPLOY_KEY=$(cat assistant.key)
npm run ship -- 4 fix-reset   # deploy COMPLETED, but: "#4 is P0: closing it needs a human, and this client cannot ask one"
```

## Files

- `issue-mcp/src/roots.ts`: `walk(dir)` lists the files under one root. It skips `node_modules`, hidden files (`.git`, `.env`) and symbolic links (a link could point outside the root).
- `issue-mcp/src/tracker.ts`:
  - `find_todos` (roots): asks the client for its roots with `listRoots()`, reads only `file://` roots, finds `TODO(#id)` comments and shows the issue each one belongs to (or `NO SUCH ISSUE`). It shows the root's name, never the full path.
  - `standup_summary` (sampling): `createMessage()` with a system prompt and the open issues; the client's LLM writes the note. Without sampling it returns the plain list.
  - `close` (elicitation): for a P0, `elicitInput()` asks the human what fixed it (a form with one field, `fix`). Only `accept` closes the issue, and the fix is saved in its body. A client without elicitation cannot close a P0.
- `issue-mcp/src/auth.ts`: the two new tools only read, so they join `READ_TOOLS` (a new tool needs `issues:write` by default, Lesson 12).
- `team-assistant/src/host.ts`: declares the `roots`, `sampling` and `elicitation.form` capabilities, and answers each request: one root (`shop-app`), Claude for sampling, and a terminal form for elicitation (accept, decline, or cancel when the input ends).
- `team-assistant/src/llm.ts`: new `askText()`, a plain-text answer for sampling.
- `shop-app/`: sample code with `TODO(#1)`, `TODO(#2)`, `TODO(#5)`, a stale `TODO(#12)` and a fake `.env` (skipped by `walk`).

## The three answers to elicitation

| Answer | Meaning | What issue-mcp does |
|---|---|---|
| `accept` | yes, here is the form | closes the issue, saves the fix |
| `decline` | no | nothing |
| `cancel` | no answer at all | nothing |

## Production tip

Never ask for passwords, API keys or card numbers through elicitation: it is form data, not a secret store. In sampling, a real host (like Claude Desktop) shows the prompt to the human before it goes to the LLM. Give roots as few folders as possible: never the whole home folder.

## Exercise

In `find_todos`, mark a TODO whose issue is already closed as `STALE` (hint: `issue.status === "closed"`). Bonus: when `create_issue` gets no priority, ask the human with elicitation, using an `enum` of P0..P3.
