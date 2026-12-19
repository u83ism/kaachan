# Feedback from goods-rader — Standalone Hono, Starting at Lv7

> Started 2026-12-19. Source: the goods-rader repository (a web app that runs on the
> maintainer's own PC: standalone Hono + Vite/React, Prisma 7 on SQLite). Kaachan is installed as
> advisory; its diagnostics need not be followed. goods-rader is also the "screens and API in one
> repository without Next.js" case that among-us-stats left open.
>
> The goods-rader repository has since been deleted (2026-12-19). The paths and findings below are kept
> as the record of what it showed.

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

Resolved 2026-12-19 (Phase 42):

- The theory repository dropped `shared/` from the Lv6 condition, and Kaachan followed: `app/` +
  `domains/<name>/` is the domain structure. goods-rader is now detected as Lv6 with no empty folder.
- With no level detected, `app/` or `domains/` makes the report list what Lv6 lacks
  ("Missing for Lv6: …") instead of the flat Lv1 `route.ts`.
- Starting at Lv7 is **not** resolved, and on purpose: in the theory Lv7 *is* the presence of
  `orchestrate/`, so goods-rader is structurally Lv6 until it needs a coordinator. What it wants is
  Lv7's strictness (`logic.test.ts` mandatory) ahead of the structure. Whether a project may declare a
  strictness floor in `slime.config.ts` is a theory question, recorded as item J in the theory's
  「ドキュメントレビュー記録」 3.4.

On hold 2026-12-19: the theory repository put item J on hold, so Kaachan has nothing to follow yet.

## Finding 2: Where do Slime FW stand-ins go without the FW?

The theory says that with Hono or Express, the project writes its own equivalent of `json(...)`;
it does not say where. `Result`, `withTransaction()`, `defer()` and `json()` were placed together in
`src/server/fw/` (the maintainer chose one folder so it can be swapped for the Slime FW later).
`fw/` is not a recognized layer location, so Kaachan does not check it — which is the desired
behavior today, but nothing tells a reader that `fw/` is the FW's stand-in and not a hiding place
for layer code.

Recorded as item K in the theory's 「ドキュメントレビュー記録」 3.4.

Decided 2026-12-19: the stand-ins go in `slime-fw/` at the top of the analyzed source root (next to
`route.ts` or `app/`), at every level. Not `fw/`, because Hono and Express are frameworks too.
`slime-fw/` may import only its own files and external packages (Hono and the ORM included). Kaachan
followed in Phase 43: `slime-fw-imports-layer` (Lv3+ warning) reports a `slime-fw/` file that imports
layer code, and `slime-fw/` is exempt from `orm-outside-infrastructure`. goods-rader's `fw/` would
have been renamed to `slime-fw/`.

## Finding 3: False positives hidden behind Finding 1

Found 2026-12-19 by adding `shared/` to a copy of `src/server` so that the Lv6 checks ran:

| Rule | Reported | Why it was wrong |
|---|---|---|
| `workflow-unreachable` | `domains/items/workflow.ts` is not imported by any route file | Route files were kept with `endsWith("route.ts")`, so each domain's `routes.ts` was skipped. Every Lv6+ project was affected |
| `app-route-defines-routes` | `/api` and `/items` in `app/route.ts` | The routing policy keeps the `/api` namespace in `app/route.ts`, but every string starting with `/` was reported |

Fixed 2026-12-19 (Phase 42): `routes.ts` counts as a route file, and the `/api` namespace
(`basePath`, `route`, `group({ prefix })`) is not reported. The mount path `/items` in
`basePath("/api").route("/items", itemRoutes)` is still reported: the policy says `app/route.ts` holds no
URLs, but in Hono the parent normally owns the mount path. Recorded as item L in the theory's
「ドキュメントレビュー記録」 3.4.

Decided 2026-12-19: `/items` is not made an exception. The parent mounts domain routes at `/`
(`basePath("/api").route("/", itemRoutes)`) and `domains/items/routes.ts` writes `/items` on each
route, so a domain's URLs can be read from its own file. Kaachan followed in Phase 43: the `/` mount is
not reported, and a parent-side mount path such as `/items` stays a warning.

Still reported after the fixes, not judged yet: `logic-size-warning` finds two non-intersecting type
groups in `domains/items/logic.ts` (`itemsPlanBookmarkImport` and `itemsErrorOfBookmarkSource`), both
with the `items` prefix.
