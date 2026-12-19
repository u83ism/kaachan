# Feedback from goods-rader — Standalone Hono, Starting at Lv7

> Started 2026-12-19. Source: the goods-rader repository (a web app that runs on the
> maintainer's own PC: standalone Hono + Vite/React, Prisma 7 on SQLite). Kaachan is installed as
> advisory; its diagnostics need not be followed. goods-rader is also the "screens and API in one
> repository without Next.js" case that among-us-stats left open.

## Setup

```
src/
  server/                 # Hono + Slime layers — the only path Kaachan analyzes
    main.ts               # entry point: serves /api, /health and the built screens
    slime.config.ts
    app/route.ts, app/middleware.ts
    domains/items/        # routes, errors, workflow, logic (+ test), store
    client/client.ts, client/adapter.ts
    fw/                   # stand-in for the Slime FW (Result, withTransaction, defer, json)
  web/                    # Vite + React screens, not analyzed
```

Kaachan runs as `kaachan src/server` (devDependency `file:../kaachan`). The project was designed to
start at Lv7 from the first commit.

## Finding 1: A project that starts at Lv7 is not detected at any level

`kaachan --level src/server` prints "No Slime Architecture level detected / Missing for Lv1:
route.ts", so none of the Lv6–7 checks run (for example, `logic.test.ts` being mandatory).

Cause (read from `src/level/detector.ts` and `LEVEL_DEFINITIONS`): the domain structure is
recognized only when `app/`, `shared/` and `domains/<name>/` all exist, and Lv7 additionally needs
`orchestrate/<name>/`. goods-rader has neither yet, for reasons the rules themselves give:

- `shared/` — nothing is shared yet; an empty folder would be created only to satisfy detection.
- `orchestrate/` — the only multi-step use case (bookmark import) touches one domain, and the Lv7
  rules say not to create an `orchestrate/` folder for a concern used by one domain.

Creating empty folders to be detected would be bending the design to the linter. The fallback
message is also misleading: a project with `app/` and `domains/` is told it is missing the flat
Lv1 `route.ts`.

Ideas (not decided):

- Let `slime.config.ts` declare the intended level (`level: 7`), and check that level's rules
  even when the folders that the level *allows* do not exist yet.
- Treat `app/` + `domains/<name>/` as the domain structure without requiring `shared/`.
- When nothing is detected but `domains/` exists, report what is missing for Lv6 instead of Lv1.

## Finding 2: Where do Slime FW stand-ins go without the FW?

The theory says that with Hono or Express, the project writes its own equivalent of `json(...)`;
it does not say where. `Result`, `withTransaction()`, `defer()` and `json()` were placed together in
`src/server/fw/` (the maintainer chose one folder so it can be swapped for the Slime FW later).
`fw/` is not a recognized layer location, so Kaachan does not check it — which is the desired
behavior today, but nothing tells a reader that `fw/` is the FW's stand-in and not a hiding place
for layer code.
