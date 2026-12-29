import express from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
const persistent = !!process.env.DATABASE_URL;
const db = persistent
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL })
  : new PGlite("./data");
const query = async (sql, ...params) => (await db.query(sql, params)).rows;
await query(
  "create table if not exists people(id serial primary key, handle text unique, hash text, bio text default '', active timestamptz default now())",
);
await query(
  "create table if not exists messages(id serial primary key, sender int references people, recipient int references people, body text, sent timestamptz default now(), seen boolean default false)",
);
await query(
  "create index if not exists thread on messages(sender,recipient,id)",
);
const app = express(),
  sessions = new Map();
if (process.env.RENDER) app.set("trust proxy", 1);
app.use(express.static("../client/dist"));
app.get("/health", (_, res) => res.json({ ok: true, persistent }));
app.use(
  "/api",
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method === "POST" && !req.is("application/json"))
      return res.sendStatus(415);
    req.token = req.headers.cookie?.match(/(?:^|; )quick=([a-f0-9]+)/)?.[1];
    next();
  },
  express.json({ limit: "160kb" }),
);
app.post(
  "/api/auth",
  rateLimit({ windowMs: 60000, limit: 12 }),
  async (req, res) => {
    const { handle, password, signup } = req.body;
    if (
      typeof handle !== "string" ||
      !/^\w{3,24}$/.test(handle) ||
      typeof password !== "string" ||
      password.length < 8 ||
      bcrypt.truncates(password)
    )
      return res
        .status(400)
        .send(
          "Use 3–24 letters, numbers or underscores and a password of 8–72 bytes.",
        );
    const name = handle.toLowerCase();
    let user;
    if (signup) {
      [user] = await query(
        "insert into people(handle,hash) values($1,$2) on conflict do nothing returning id",
        name,
        await bcrypt.hash(password, 11),
      );
      if (!user) return res.status(409).send("Username taken");
    } else {
      [user] = await query("select id,hash from people where handle=$1", name);
      if (!user || !(await bcrypt.compare(password, user.hash)))
        return res.status(401).send("Incorrect username or password");
    }
    const token = randomBytes(32).toString("hex"),
      maxAge = 86400000;
    sessions.set(token, user.id);
    setTimeout(() => sessions.delete(token), maxAge).unref();
    res
      .cookie("quick", token, {
        httpOnly: true,
        sameSite: "strict",
        secure: !!process.env.RENDER,
        maxAge,
      })
      .json(user.id);
  },
);
app.use("/api", (req, res, next) => {
  req.uid = sessions.get(req.token);
  if (!req.uid) return res.sendStatus(401);
  next();
});
app.post("/api/logout", (req, res) => {
  sessions.delete(req.token);
  res.clearCookie("quick").json(true);
});
app.post("/api/profile", async (req, res) => {
  await query(
    "update people set bio=$1 where id=$2",
    String(req.body.bio).slice(0, 120),
    req.uid,
  );
  res.json(true);
});
app.post(
  "/api/send",
  rateLimit({
    limit: 40,
    windowMs: 60000,
    keyGenerator: (req) => String(req.uid),
  }),
  async (req, res) => {
    const { to, body } = req.body;
    if (
      !Number.isInteger(to) ||
      typeof body !== "string" ||
      !body.trim() ||
      !(
        body.length <= 2000 ||
        /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(body)
      )
    )
      return res.sendStatus(400);
    await query(
      "insert into messages(sender,recipient,body) values($1,$2,$3)",
      req.uid,
      to,
      body.trim(),
    );
    res.json(true);
  },
);
app.get("/api/chat", async (req, res) => {
  const me = req.uid,
    peer = Number(req.query.peer) || 0;
  await query(
    "update people set active=now() where id=$1 and active<now()-interval '10 seconds'",
    me,
  );
  const messages = peer
    ? (
        await query(
          "select * from messages where (sender=$1 and recipient=$2) or (sender=$2 and recipient=$1) order by id desc limit 60",
          me,
          peer,
        )
      ).reverse()
    : [];
  if (messages.length)
    await query(
      "update messages set seen=true where recipient=$1 and sender=$2 and id<=$3 and not seen",
      me,
      peer,
      messages.at(-1).id,
    );
  const users = await query(
    "select id,handle,bio,active>now()-interval '30 seconds' as online,(select count(*)::int from messages where sender=people.id and recipient=$1 and not seen) as unread from people order by active desc",
    me,
  );
  res.json({ users, messages, me, peer });
});
app.use((err, req, res, next) =>
  res.status(err.status || 500).send("Request failed"),
);
app.listen(process.env.PORT || 3456);
