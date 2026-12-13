# JAMP Stack Starter

A JAMP Stack Starter: JavaScript, [Abyssal](https://github.com/eyszu/abyssal), [Mortred](https://github.com/eyszu/mortred) and PostgreSQL


### Feature
REST API, migrations, accounts with email verification, and a blog with image uploads and nodemailer.

```sh
bun install
cp .env.example .env            # edit DATABASE_URL
bun run migrate                 # creates the tables
bun start                       # http://127.0.0.1:3000/blogs
```

Needs Bun 1.4+ and PostgreSQL 13+. Bun reads `.env` automatically.

## Routes

| Method | Path | |
|---|---|---|
| GET | `/blogs` | HTML list page; its script calls `/api/blogs` |
| GET | `/blogs/:id`, `/blogs/new` | Post page; new-post form (needs sign-in) |
| GET | `/register`, `/login`, `/verify?token=` | Pages (the email link lands on `/verify`) |
| GET | `/api/blogs?page=&limit=` | `{ data, page, limit, hasNext }` (limit max 50) |
| GET | `/api/blogs/:id` | One blog with full body |
| POST | `/api/blogs` | Multipart `title`, `body`, optional `image`. Published at once. Verified users only |
| POST | `/api/register` | `{ email, password }` (password 8+ characters) |
| POST | `/api/verify` | `{ token }` |
| POST | `/api/resend-verification` | Signed-in users |
| POST | `/api/login`, `/api/logout` | Cookie session, 14 days |
| GET | `/api/me` | `{ user }` or `{ user: null }` |

Errors are JSON: `{ "error": { "status", "code", "message", ... } }`.

## Email verification

On sign-up a link is **logged to the console**, **saved in `email_verifications.url`**, and sent by nodemailer.
With `SMTP_URL` empty nothing is sent (nodemailer's JSON transport); set it for real delivery:

```
SMTP_URL=smtps://user:password@smtp.example.com:465
```

Links last 24 hours and work once. A mail failure never fails registration. Verification tokens are
stored in plain text (the URL contains them), so anyone who can read the database can verify accounts:
restrict access to it, and in production consider not logging the link.

## Migrations

SQL files in `migrations/`, run in name order, once each, in a transaction (safe to run from several processes).
`bun run migrate` applies them; `bun run migrate:status` lists them. To change the schema, add a new
file such as `003_something.sql`. There are no down migrations. Never edit an applied file.

## Uploads

Images are saved to `UPLOAD_DIR` (default `./uploads`) under random names and served at `/uploads/...`.
The type comes from the file's bytes (PNG, JPEG, GIF, WebP), not its name. Limit 5 MB. The database stores
the file name only. Back up the folder with the database; with several servers it must be shared storage.
Deleting a blog does not delete its image file.

## Production notes

- `NODE_ENV=production`, `WORKERS` = CPU cores (Linux), `TRUST_PROXY=loopback` behind nginx, `BASE_URL=https://...`
- Run `bun run migrate` before starting. The server does not migrate by itself.
- Rate limits (register, login, verify, posting) are counted per process, so with several workers
  the effective limit is multiplied.
  
| Route | Limit | Line |
|---|---|---|
| `POST /api/register` | 10 per hour | 35 |
| `POST /api/verify` | 20 per 10 minutes | 63 |
| `POST /api/resend-verification` | 3 per hour | 68 |
| `POST /api/login` | 10 per 15 minutes | 78 |
| `POST /api/blogs` | 20 per hour | 116 |

To change a limit, edit the numbers on that line: the name, the maximum requests, then the window in milliseconds. Going over returns a `429` with a `Retry-After` header.

Limits are counted per client IP. Behind nginx, set `TRUST_PROXY=loopback`, otherwise every visitor shares one limit. Reading blogs (`GET /api/blogs`) has no limit. To add one, put `limit('blogs-read', 120, 60_000)` before its handler.

- Registering an existing email returns 409, which reveals that the address has an account.
- Blog text is shown with `textContent`, so HTML in posts is never executed.

## Tests

```sh
createdb starter_test           # WARNING: the tests wipe this database
bun test                        # or set TEST_DATABASE_URL
```
