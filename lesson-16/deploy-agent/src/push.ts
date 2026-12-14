// push.ts: Lesson 14. Where may deploy-agent send push notifications?
// The CALLER chooses the webhook URL. Without a check, anyone with a key could make
// deploy-agent POST to any address it can reach: an internal admin page, a cloud
// metadata service, another team's server. So we accept webhooks only on hosts we trust.
// Lesson 15: the check now wraps ANY push store (memory or SQLite), instead of extending one.
import type { PushNotificationStore, ServerCallContext } from "@a2a-js/sdk/server";
import { RequestMalformedError } from "@a2a-js/sdk/errors";
import type { TaskPushNotificationConfig } from "@a2a-js/sdk";

// host:port pairs a webhook may point to. In real life: your own bot's https address.
const ALLOWED_HOSTS = (process.env.HOOK_HOSTS ?? "127.0.0.1:4300").split(",");

export class AllowListPushStore implements PushNotificationStore {
  constructor(private readonly inner: PushNotificationStore) {}

  async save(taskId: string, context: ServerCallContext, config: TaskPushNotificationConfig): Promise<void> {
    const url = URL.parse(config.url);
    if (!url || !ALLOWED_HOSTS.includes(url.host)) {
      console.error(`push REFUSED  ${config.url}: not an allowed webhook host`);
      throw new RequestMalformedError(`webhook ${url?.host ?? config.url} is not allowed. Allowed: ${ALLOWED_HOSTS.join(", ")}`);
    }
    // No token = the receiver could never tell our push from a fake one.
    if (config.authentication?.scheme !== "Bearer" || !config.authentication.credentials) {
      throw new RequestMalformedError("webhook needs a Bearer token");
    }
    console.error(`push OK  task ${taskId.slice(0, 6)} -> ${url.href}`);
    return this.inner.save(taskId, context, config);
  }

  // Everything else goes straight to the real store.
  load = (taskId: string, context: ServerCallContext) => this.inner.load(taskId, context);
  loadWithMetadata = (taskId: string, context: ServerCallContext) =>
    this.inner.loadWithMetadata ? this.inner.loadWithMetadata(taskId, context) : this.inner.load(taskId, context).then((cs) => cs.map((config) => ({ config, wireVersion: "1.0" })));
  delete = (taskId: string, context: ServerCallContext, configId?: string) => this.inner.delete(taskId, context, configId);
}
