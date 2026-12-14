// login.ts
export function login(user: string, password: string) {
  // TODO(#1): Safari 18 crashes on the old bundle. Ship the new build.
  return fetch("/api/login", { method: "POST", body: JSON.stringify({ user, password }) });
}
