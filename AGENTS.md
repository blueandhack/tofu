# Tofu: guide for coding agents

GraphQL API with accounts and sessions. TypeScript, Express 5, Apollo Server, Mongoose. The web client is [Kelp](https://github.com/blueandhack/kelp), a separate repo. Setup and API behaviour are in [README.md](README.md).

## Commands

- `npm run check`: types, lint, formatting and tests. Run it before you finish. It needs neither Docker nor a `.env`.
- `npm run format`: fixes lint and formatting.
- `node --test --test-name-pattern='signs up' test/api.test.ts`: runs one test.
- `npm run dev`: needs MongoDB (`docker compose up -d`) and a `.env` copied from `.env.example`.

The first test run downloads a MongoDB binary, so it needs network access.

## Where things are

| Path                       | Contents                                            |
| -------------------------- | --------------------------------------------------- |
| `src/main.ts`              | Entry point: connects, listens, shuts down          |
| `src/app.ts`               | HTTP server, middleware, error masking              |
| `src/config.ts`            | Every environment variable, validated               |
| `src/graphql/schema.ts`    | GraphQL types                                       |
| `src/graphql/resolvers.ts` | Resolvers, input validation and permission checks   |
| `src/graphql/context.ts`   | Per-request state, including the refresh cookie     |
| `src/auth/`                | Password hashing, access tokens, refresh sessions   |
| `src/models/`              | Mongoose models                                     |
| `test/helpers.ts`          | Starts the app on a temporary database; test client |

## Adding a query or mutation

1. Add it to `src/graphql/schema.ts`.
2. Add the resolver. Nothing is protected by default: call `requireUser(context)` first unless it is meant to be public, then check `canManage` or the role.
3. Throw `userError(code, message)` for anything the client should see. Every other error is logged and hidden.
4. Test it in `test/api.test.ts`, including anonymous and wrong-user calls.
5. If Kelp uses it, update `src/api.ts` there.

## Rules

- Node runs the TypeScript directly. Use `.ts` in relative imports, `import type` for types, and no enums, namespaces or parameter properties.
- Never expose `password` or token hashes in the schema, and never log request variables, headers or cookies.
- Keep password hashing asynchronous. A synchronous call blocks every other request.
- Exclude deleted users from queries: use `findActiveUser` or `deleted: { $ne: true }`.
- Keep support for bcrypt hashes in `src/auth/password.ts`. Accounts from 0.x still depend on it.
- New environment variables go in `src/config.ts` and `.env.example`.
- Keep the rate limit tests last in `test/api.test.ts`. They use up the allowance for the test address.
- Commit messages follow Conventional Commits, enforced by a hook. The default branch is `main`.
