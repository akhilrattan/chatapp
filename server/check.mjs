import assert from "node:assert/strict";
const base = "http://localhost:3456/api/";
async function call(path, cookie = "", data) {
  const r = await fetch(base + path, {
    headers: { cookie, "Content-Type": "application/json" },
    method: data ? "POST" : "GET",
    body: JSON.stringify(data),
  });
  assert.equal(r.status, 200, path);
  return [await r.json(), r.headers.get("set-cookie")?.split(";")[0]];
}
const account = () =>
  call("auth", "", {
    signup: true,
    handle: "a" + Math.random().toString().slice(2),
    password: "example123",
  });
const [a, x] = await account(),
  [b, y] = await account();
await call("send", x, { to: b, body: "hello" });
assert.equal((await call("chat?peer=" + a, y))[0].messages[0].body, "hello");
assert.equal((await call("chat?peer=" + b, x))[0].messages[0].seen, true);
await call("logout", x, {});
assert.equal(
  (await fetch(base + "chat", { headers: { cookie: x } })).status,
  401,
);
console.log("Passed");
