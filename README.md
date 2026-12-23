# Portfolio X

it's just my simp portfolio, tweeks!
## Run

```
npm run dev        # http://localhost:5173 (site + /api)
```

## Locked projects (Android Espion 2.0, Gen AI)

1. `npm run hash-password`: type the password (hidden). It prints `PROTECTED_PASSWORD_HASH` and `SESSION_SECRET`.
2. Put both lines in `.env.local` (git-ignored) and in the host's environment variables.
3. On the host, also set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (shared store for the 5-tries-per-15-minutes limit).
4. Locked page content is in `content/private/projects.private.json` (git-ignored). If the host builds from git, that folder isn't there: run `npm run pack-private` and set the printed `PRIVATE_PROJECTS_B64` on the host.

Text containing `[[...]]` is hidden on the site.
