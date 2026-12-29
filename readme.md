# QuickChat
[Open QuickChat](https://akhil-quickchat.onrender.com)

Run `npm run build` and `npm start` with Node 22. Open localhost:3456 in two separate browser profiles and register different usernames. Run `npm test` against the local server to exercise two temporary test identities. It leaves their messages in the local database.

Set DATABASE_URL to a PostgreSQL connection string for hosted storage. Local development defaults to PGlite in server/data. Sessions are in memory and expire on restart or after one day. The directory is visible to registered users. Chats refresh every 2.5 seconds and show the latest 60 messages. Messages are stored without end-to-end encryption.

Render free Postgres expires January 28, 2027. Export the database or move to another PostgreSQL provider before expiration.
