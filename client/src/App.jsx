import { useState, useEffect, useRef } from "react";
import logo from "./assets/logo_icon.svg";
async function api(path, data) {
  const r = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!r.ok) throw Error(await r.text());
  return r.json();
}
export default function App() {
  const [state, set] = useState(),
    [peer, select] = useState(0),
    [signup, toggle] = useState(true),
    [error, warn] = useState(""),
    [search, filter] = useState(""),
    [editing, edit] = useState(false),
    [temporary, temp] = useState(false);
  const end = useRef(),
    refresh = useRef();
  useEffect(() => {
    fetch("/health")
      .then((r) => r.json())
      .then((x) => temp(!x.persistent))
      .catch(() => {});
  }, []);
  useEffect(() => {
    let live = true,
      sequence = 0;
    async function load() {
      const n = ++sequence;
      try {
        const result = await api("chat?peer=" + peer);
        if (live && n === sequence) set(result);
      } catch (e) {
        if (live && e.message === "Unauthorized") set(null);
        else if (live) warn("Connection lost. Retrying…");
      }
    }
    refresh.current = load;
    load();
    const timer = setInterval(() => {
      if (!document.hidden && state !== null) load();
    }, 2500);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [peer, state === null]);
  const last = state?.messages.at(-1)?.id;
  useEffect(() => end.current?.scrollIntoView(), [last, peer]);
  const run = (fn) => async (e) => {
    e.preventDefault();
    warn("");
    try {
      await fn(e);
    } catch (err) {
      warn(err.message);
    }
  };
  const brand = (
    <header>
      <img width="38" src={logo} />
      QuickChat
    </header>
  );
  const alert = error && (
    <button role="alert" onClick={() => warn("")}>
      {error} ×
    </button>
  );
  if (!state)
    return (
      <main>
        <section>
          {brand}
          {state === undefined ? (
            "Connecting…"
          ) : (
            <form
              onSubmit={run(async (e) => {
                await api("auth", {
                  ...Object.fromEntries(new FormData(e.target)),
                  signup,
                });
                location.reload();
              })}
            >
              <h1>{signup ? "Create your account" : "Welcome back"}</h1>
              <p>
                {signup
                  ? "Choose a public username to start chatting."
                  : "Sign in to continue your conversations."}
              </p>
              <input
                name="handle"
                placeholder="Username"
                required
                autoComplete="username"
                pattern="[A-Za-z0-9_]{3,24}"
              />
              <input
                name="password"
                placeholder="Password · 8+ characters"
                required
                type="password"
                minLength={8}
                autoComplete={signup ? "new-password" : "current-password"}
              />
              <button className="primary">
                {signup ? "Create account" : "Sign in"} →
              </button>
              <button
                type="button"
                onClick={() => {
                  toggle(!signup);
                  warn("");
                }}
              >
                {signup
                  ? "Already registered? Sign in"
                  : "New here? Create account"}
              </button>
              {temporary && (
                <small>
                  Demo mode · Accounts and chats may reset when the server
                  restarts.
                </small>
              )}
            </form>
          )}
          {alert}
        </section>
      </main>
    );
  const { users, me } = state,
    person = users.find((u) => u.id === peer),
    self = users.find((u) => u.id === me);
  const contacts = users
    .filter((u) => u.id !== me && u.handle.includes(search.toLowerCase()))
    .sort((a, b) => b.unread - a.unread || a.handle.localeCompare(b.handle));
  async function send(body) {
    await api("send", { body, to: peer });
    refresh.current();
  }
  return (
    <main>
      <article className={peer ? "opened" : ""}>
        <aside>
          {brand}
          <input
            placeholder="Search people"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          <nav>
            {contacts.map((u) => (
              <button
                key={u.id}
                className={peer === u.id ? "active" : ""}
                onClick={() => select(u.id)}
              >
                <b>{u.handle[0]}</b>
                <span>
                  {u.handle}
                  <small>{u.online ? "🟢 Online" : "Offline"}</small>
                </span>
                {u.unread > 0 && <strong>{u.unread}</strong>}
              </button>
            ))}
            {!contacts.length && (
              <p>
                {search
                  ? "No matches"
                  : "Share this site with a friend to start chatting."}
              </p>
            )}
          </nav>
          {editing && (
            <form
              onSubmit={run(async (e) => {
                await api("profile", { bio: e.target.bio.value });
                edit(false);
                refresh.current();
              })}
            >
              <input
                name="bio"
                maxLength={120}
                defaultValue={self.bio}
                placeholder="About you"
              />
              <button>Save bio</button>
            </form>
          )}
          <button onClick={() => edit(!editing)}>
            @{self.handle} · Edit profile
          </button>
          <button
            onClick={run(async () => {
              await api("logout", {});
              location.reload();
            })}
          >
            Sign out
          </button>
        </aside>
        <div className="thread">
          {person ? (
            <>
              <header>
                <button onClick={() => select(0)}>←</button>
                <span>
                  {person.handle}
                  <small>
                    {person.online ? "Online" : "Offline"} · {person.bio}
                  </small>
                </span>
              </header>
              <div className="history">
                {state.peer === peer &&
                  state.messages.map((m) => (
                    <div
                      className={m.sender === me ? "bubble mine" : "bubble"}
                      key={m.id}
                    >
                      {m.body.startsWith("data:image/jpeg;base64,") ? (
                        <img
                          src={m.body}
                          onLoad={() => end.current?.scrollIntoView()}
                        />
                      ) : (
                        m.body
                      )}
                      <small>
                        {new Date(m.sent).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        {m.sender === me && (m.seen ? "✓✓" : "✓")}
                      </small>
                    </div>
                  ))}
                <div ref={end} />
              </div>
              <form
                key={peer}
                className="composer"
                onSubmit={run(async (e) => {
                  const field = e.target.message,
                    v = field.value;
                  if (v.trim()) {
                    await send(v);
                    if (field.value === v) field.value = "";
                  }
                })}
              >
                <label title="Send photo">
                  ＋
                  <input
                    hidden
                    type="file"
                    accept="image/*"
                    onChange={run(async (e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      e.target.value = "";
                      const img = await createImageBitmap(file),
                        canvas = document.createElement("canvas"),
                        scale = Math.min(
                          1,
                          600 / Math.max(img.width, img.height),
                        );
                      canvas.width = img.width * scale;
                      canvas.height = img.height * scale;
                      canvas
                        .getContext("2d")
                        .drawImage(img, 0, 0, canvas.width, canvas.height);
                      const url = canvas.toDataURL("image/jpeg", 0.6);
                      if (url.length > 155000)
                        throw Error("Choose a smaller photo");
                      await send(url);
                    })}
                  />
                </label>
                <input
                  name="message"
                  autoComplete="off"
                  placeholder="Write a message…"
                  maxLength={2000}
                />
                <button className="primary">Send</button>
              </form>
            </>
          ) : (
            <center>
              <img width="80" src={logo} />
              <h1>Your conversations</h1>
              <p>Choose someone to start chatting.</p>
            </center>
          )}
        </div>
        {alert}
      </article>
    </main>
  );
}
