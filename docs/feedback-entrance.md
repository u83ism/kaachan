# Feedback from entrance — An OIDC Server Built on Better Auth

> Started 2026-12-24. Source: the `u83ism/entrance` repository (a standalone Hono server that provides
> login to the maintainer's other web apps, built on Better Auth). Kaachan 0.1.0 is installed from npm as
> advisory; its diagnostics need not be followed.

## Setup

```
src/
  main.ts      # entry point
  route.ts     # /api/auth/* (handed to Better Auth), /.well-known/*, /sign-in, /account
  auth.ts      # the Better Auth instance (configuration only)
  pages.ts     # HTML of the screens
  config.ts    # reads the environment variables
```

Kaachan runs as `kaachan src`. Detected level at the start: Lv1, no issues. The findings below were
reproduced on copies of `src/` with `middleware.ts`, `workflow.ts` and (for Lv3) `parse.ts` added.

## Finding 1: `workflow-auth-import` does not know Better Auth

At Lv2, `workflow.ts` importing `better-auth` is not reported. The same file importing `next-auth` is.
`AUTH_PACKAGES` in `src/rules/implementations/route/route-inline.ts` has no `better-auth` entry.
Scoped packages such as `@better-auth/oauth-provider` are not listed either.

## Finding 2: No place is defined for an auth library's configuration

At Lv3, `layer-file-unknown` (hint) reports `auth.ts` and suggests moving it to one of the layers. The
Better Auth instance fits none of them well: `route.ts` mounts its handler, a middleware would read the
session from it, and it also owns database access. The same hint is reported for `config.ts` and
`pages.ts`, which are ordinary files that may simply need to move.

Open question for the theory: where does the configured instance of a library used by several layers go?

## Finding 3: `route-api-namespace` reports paths that cannot be under `/api`

From Lv2, these are reported as API routes outside `/api` (hint):

| Path | Why it is outside `/api` |
|---|---|
| `/.well-known/oauth-authorization-server/api/auth` | RFC 8414 fixes the location at the root of the host |
| `/sign-in`, `/account` | Screens returning HTML, not API routes |

`/health` is not reported.

## Finding 4: Use cases written as library hooks are invisible to the levels

Added 2026-12-24. Registration, account linking and password recovery were added, and the project stays at
Lv1 with no issues. The new steps live in Better Auth hooks (`auth.ts`) and in a Better Auth plugin
endpoint (`set-password-after-sso.ts`), not in `workflow.ts`. This was chosen for safety: endpoints inside
Better Auth get its origin check and rate limiting, which a separate Hono route would have to rebuild.
`set-password-after-sso.ts` mixes HTTP input, a rule (`isJustSignedInWithSso`) and database access in one
file, which the rules would normally split.

Open question for the theory: is code that plugs into a library's own pipeline outside the levels, or
should its rules still be moved out to `logic.ts`?

## Finding 5: `layer-file-typo` reports `mail.ts` as a misspelling of `main.ts`

Added 2026-12-24. At Lv1, a project that has both `src/main.ts` and `src/mail.ts` gets a warning on `mail.ts`
("looks like a misspelling of main.ts"), with advice to rename it to `main.ts`. `mail.ts` holds the mail
texts and the sender, and `main.ts` already exists, so the rename is not possible. The file was left as is.

Suggestion, not tried: skip the check when the suggested file already exists in the same folder.

## Not yet examined

Better Auth reads and writes its own tables, outside `store.ts`. How this fits the Lv4+ rule that keeps
database access in the store has not been tried, because the project is at Lv1.
