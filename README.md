# Tofu

[![CI](https://github.com/blueandhack/tofu/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/blueandhack/tofu/actions/workflows/ci.yml)

![Tofu](docs/tofu.png)

A GraphQL API starter with accounts and sessions, built on Express, Apollo Server and MongoDB. [Kelp](https://github.com/blueandhack/kelp) is the matching web client.

Coding agents: start with [AGENTS.md](AGENTS.md).

## Getting started

You need Node 24.15 or later, and Docker for the local database.

```sh
npm install
cp .env.example .env
docker compose up -d
npm run dev
```

Open http://localhost:2019/graphql to explore the API. Node runs the TypeScript files directly, so there is no build step.

| Command          | What it does                               |
| ---------------- | ------------------------------------------ |
| `npm run dev`    | Starts the API and restarts it on changes  |
| `npm start`      | Starts the API in production mode          |
| `npm test`       | Runs the tests against a temporary MongoDB |
| `npm run check`  | Type check, lint and tests, as in CI       |
| `npm run format` | Fixes lint and formatting problems         |

Settings are environment variables, described in [.env.example](.env.example). Production requires `JWT_SECRET` and HTTPS, because the refresh cookie is marked `Secure`.

## How signing in works

- `tokenCreate` returns an access token that lasts 15 minutes. Send it as `Authorization: Bearer <token>`.
- It also sets a refresh token in an `HttpOnly` cookie that lasts 60 days. `tokenRefresh` exchanges it for a new access token and a new cookie.
- Each refresh token works once. If a used one comes back, it was copied, and the session is revoked.
- `tokenRevoke` signs out. Deleting an account ends all its sessions.

The web client must be on the same site as the API (for example `example.com` and `api.example.com`), or the browser won't send the cookie.

Login attempts are rate limited in memory. If you run more than one instance, switch `src/rateLimits.ts` to a shared store.

## Admins

Admins can list users, and read or delete any account. To make someone an admin, run this in `mongosh`:

```js
db.users.updateOne({ email: 'you@example.com' }, { $set: { role: 'admin' } })
```

## Upgrading from 0.x

Existing accounts and passwords keep working, and each password hash is upgraded at the next login. Everyone has to log in again once. API changes:

- `tokenCreate` returns `token` and `user`. The refresh token is now in the cookie.
- `tokenRefresh` takes no arguments and returns null when there is no session.
- `userMany` is for admins, and takes `limit` and `after`. `userById` and `userDelete` cover only your own account unless you are an admin. `userOne` is gone.
- `password` can no longer be queried.
- Settings: `MONGODB_URI` replaces the separate `MONGODB_*` variables.
