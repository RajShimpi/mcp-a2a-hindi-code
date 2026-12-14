# Lesson 15: A2A tasks in SQLite (a restart loses nothing)

> **Hinglish summary:** Ab tak deploy-agent apne tasks aur webhooks memory mein rakhta tha: restart hua, to sab gaayab. Aaj A2A SDK ke apne database stores (`DatabaseTaskStore`, `DatabasePushNotificationStore`, Kysely + better-sqlite3), SQLite file `data/deploy.db` mein. Tables SDK ke migration tool `a2a-db upgrade` se banti hain. team-assistant ka `npm run tasks` (A2A ListTasks) dikhata hai ki agent ko kya yaad hai. Aur job ke beech crash hua? Start par `recover.ts` us task ko FAILED karta hai aur bot ko push bhejta hai.

This folder holds all five projects from Lesson 14. Tested with `@a2a-js/sdk` 1.3.0, `better-sqlite3` 13.2, `kysely` 0.29, `@modelcontextprotocol/sdk` 1.32.3, TypeScript 7 and Node 26. The `sqlite3` command line tool is optional (only to look inside the database).

```bash
for d in auth-server issue-mcp deploy-agent team-assistant; do (cd $d && npm install && npm run build); done
(cd deploy-agent && npm run db:upgrade)        # creates data/deploy.db with the SDK's tables
(cd deploy-agent && npx a2a-db status --url sqlite:./data/deploy.db)

cd team-assistant
(cd ../auth-server && npm run -s new-client -- team-assistant issues:read issues:write | tail -1 > ../team-assistant/assistant.secret)
(cd ../deploy-agent && npm run -s new-key -- assistant deployer > ../team-assistant/assistant.key)
export ASSISTANT_SECRET=$(cat assistant.secret) DEPLOY_KEY=$(cat assistant.key)
npm run serve --prefix ../auth-server & npm run serve --prefix ../issue-mcp & npm run bot &

# 1. memory: a restart forgets everything
(cd ../deploy-agent && STORE=memory npm run agent &)
npm run ship -- 2 fix-checkout --push
sleep 6; npm run tasks                         # 1 task, COMPLETED
fuser -k 4100/tcp; (cd ../deploy-agent && STORE=memory npm run agent &)
npm run tasks                                  # deploy-agent knows no tasks

# 2. SQLite (the default): a restart forgets nothing
fuser -k 4100/tcp; (cd ../deploy-agent && npm run agent &)
npm run ship -- 3 fix-footer --push
sleep 6; fuser -k 4100/tcp; (cd ../deploy-agent && npm run agent &)
npm run tasks                                  # still there, with the report
sqlite3 ../deploy-agent/data/deploy.db "select substr(id,1,6), owner, status_state from tasks"

# 3. a crash in the middle of a job
npm run ship -- 5 fix-search --push
sleep 1.5; fuser -k -KILL 4100/tcp
(cd ../deploy-agent && npm run agent &)        # recover: the task becomes FAILED, the bot gets a push
npm run tasks
npm run ship                                   # #5 still open, new #7 tells the team
```

## Files

- `deploy-agent/package.json`: new dependencies `better-sqlite3` and `kysely`, and `npm run db:upgrade` (the SDK's `a2a-db upgrade`).
- `deploy-agent/src/db.ts`: `openStores()`. With `STORE=memory`, it uses `InMemoryTaskStore` and `InMemoryPushNotificationStore` (the old way). By default it uses SQLite through Kysely, with the SDK's `DatabaseTaskStore` and `DatabasePushNotificationStore` sharing one connection. `fileMustExist: true` stops the agent if the migration has not run, instead of starting with an empty database.
- `deploy-agent/src/push.ts`: the Lesson 14 allowlist now wraps any push store (memory or SQLite) instead of extending the memory one.
- `deploy-agent/src/agent.ts`: the stores come from `db.ts`, and `recover()` runs before the server starts. The executor did not change.
- `deploy-agent/src/recover.ts`: at start-up it finds the tasks still `SUBMITTED` or `WORKING`, which nobody will ever finish now. It loads each one as its owner (the store scopes tasks to the caller, Lesson 8 keys), marks it FAILED with the reason ("agent restarted mid-job. Was: step 2/4 ..."), and sends the FAILED status to the task's webhook (also kept in SQLite).
- `team-assistant/src/deployer.ts`: new `list()`, which is A2A `ListTasks`.
- `team-assistant/src/tasks.ts`: `npm run tasks` prints each task the agent remembers for our key: id, state, the request, and the report or the reason.

## Which store

| Store | After a restart | Good for |
|---|---|---|
| Memory | everything gone | tests, demos |
| SQLite | everything kept | one machine, one agent |
| Postgres / MySQL | everything kept | several copies of the agent, one database (same SDK stores, another Kysely dialect) |

## Production tip

The migration is a deploy step: run `a2a-db upgrade` first, then start the agent. Back up the database file. After a crash, do not re-run a job by itself unless running it twice is safe: two deploys can hurt.

## Exercise

Add `npm run tasks -- --failed`, which shows only FAILED tasks (hint: the `status` filter of ListTasks). Bonus: when the bot gets a FAILED push that says "restarted", ship again instead of opening a new issue.
