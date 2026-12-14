// db.ts: Lesson 15. Where deploy-agent keeps its tasks and webhooks.
//   STORE=memory   the old way: a Map in RAM. Restart = everything gone.
//   (default)      SQLite, in data/deploy.db. Restart = nothing lost.
// We do not write the SQL ourselves: the SDK ships both stores, built on Kysely.
// The tables come from the SDK's migration tool first: npm run db:upgrade
import Database from "better-sqlite3";
import { Kysely, SqliteDialect } from "kysely";
import { fileURLToPath } from "node:url";
import { InMemoryPushNotificationStore, InMemoryTaskStore, type PushNotificationStore, type TaskStore } from "@a2a-js/sdk/server";
import { DatabasePushNotificationStore, DatabaseTaskStore } from "@a2a-js/sdk/server/database";

export const DB_FILE = fileURLToPath(new URL("../data/deploy.db", import.meta.url));

export type Stores = { kind: "memory" | "sqlite"; tasks: TaskStore; webhooks: PushNotificationStore; db?: Kysely<any> };

export function openStores(): Stores {
  if (process.env.STORE === "memory") {
    return { kind: "memory", tasks: new InMemoryTaskStore(), webhooks: new InMemoryPushNotificationStore() };
  }
  // fileMustExist: no tables = no migration yet. Better to stop than to start empty.
  const db = new Kysely<any>({ dialect: new SqliteDialect({ database: new Database(DB_FILE, { fileMustExist: true }) }) });
  return { kind: "sqlite", tasks: new DatabaseTaskStore(db), webhooks: new DatabasePushNotificationStore(db), db };
}
