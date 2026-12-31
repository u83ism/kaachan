# Kaachan

A design linter for [Slime Architecture](https://qiita.com/u83unlimited/items/86c9b0f5571e3e802ace) — a progressive, multi-level (Lv1–Lv10) web application architecture concept.

## Repository Relationship

This project is split across two repositories:

| Repository | Role |
|---|---|
| [`u83ism/slime-architecture-rules`](https://github.com/u83ism/slime-architecture-rules) | **Theory and shared package** — Slime Architecture concept, design rationale, ADRs (`docs/ja/`), plus the `@u83ism/architecture-rules` package (rule catalog, level definitions, AI rules templates). Source of truth for the "what and why". |
| `u83ism/kaachan` (this repo) | **Implementation** — The actual Kaachan linter codebase and its development plan. |

`docs/` in this repository contains implementation-oriented summaries and development plans derived from the theory. It is not a raw copy of the theory docs — it reflects what the specifications mean for this codebase.

## What Is Kaachan?

Kaachan is a static analysis CLI tool that enforces Slime Architecture constraints. It:

- Detects the current architecture level (Lv1–Lv10) from file structure
- Warns when code is becoming "Fat" (Fat Logic / Fat Workflow / Fat Parse)
- Escalates feedback in three stages: **hint → warning → error**
- Uses `ts-morph` AST analysis to build type dependency graphs and detect domain split candidates

The opinionated, persistent nature of its feedback is why it is named "Kaachan" (Japanese for "Mom").

## docs/

| File | Content |
|---|---|
| [`overview.md`](./docs/overview.md) | Project overview and Lv1–10 architecture table |
| [`implementation-plan.md`](./docs/implementation-plan.md) | Full implementation plan (phases, types, CLI interface, project structure) |
| [`kaachan-design.md`](./docs/kaachan-design.md) | Kaachan linter specification (rules, thresholds, detection strategies) |
| [`static-vs-llm.md`](./docs/static-vs-llm.md) | What Kaachan detects statically and what is left to the AI via rules files |
| [`feedback-emoji-rogue.md`](./docs/feedback-emoji-rogue.md) | Requirements from the first non-web adoption attempt |
| [`feedback-among-us-stats.md`](./docs/feedback-among-us-stats.md) | Findings from the trial adoption in a Next.js + Hono app |

## Usage

Install it from npm as a dev dependency of the project to check:

```bash
npm i -D kaachan
```

Kaachan is in initial development (0.x): a new minor version may change the CLI options, the output or the rules.

To try an unreleased Kaachan, install it from a local clone instead (`npm i -D ../kaachan`). The clone must be built first (`npm install` in the clone builds `dist/` through `prepare`), and after changing Kaachan, run `npm run build` (or `npx tsc -p tsconfig.build.json --watch`) to pick up the change.

```bash
npx kaachan               # analyze current directory
npx kaachan ./src         # analyze specific path
npx kaachan --level       # show detected architecture level and evidence only
npx kaachan --exceptions  # list the files and folders allowed over their size limit, with the reasons
npx kaachan --disable-rule parse-db-import  # skip a catalog rule (or a whole module, e.g. fat-workflow)
npx kaachan --enable-rule defer-suggestion  # report an opt-in rule (off by default)
npx kaachan --all-hints   # show the file/folder size guideline hints everywhere, not only for the files being changed

npx kaachan export:rules                  # write the AI rules files of the detected level (CLAUDE.md, AGENTS.md, .gemini/styleguide.md, .cursor/rules/slime.mdc)
npx kaachan export:rules --target codex   # one target: claude | codex | gemini | cursor
```

`export:rules` writes the shared rules template of the detected level (`@u83ism/architecture-rules/rules/lv*.md`) and overwrites existing files.

### Domain Axis Checks (any TypeScript project)

The file and folder size checks (`file-size-hint`, `file-too-large`, `folder-size-hint`, `folder-too-many-files`) do not depend on the Slime Architecture layers. They run even when no level is detected, with the same severity at every level. They look at the `.ts` / `.tsx` files of the source root (`src/`, or the project root), test files (`*.test.ts`, `*.spec.ts`) left out. Layer files with their own size check (`workflow.ts`, `parse.ts`, `logic.ts`, the files in `parse/` and `logic/`, `app/route.ts`) are left out while a level is detected.

| Rule | Default | Severity |
|---|---|---|
| `file-size-hint` | a file over 200 lines | hint, only for files being changed |
| `file-too-large` | a file over 300 lines | error |
| `folder-size-hint` | a folder over 10 source files | hint, only for folders that directly hold a file being changed |
| `folder-too-many-files` | a folder over 15 source files | error |

A newline at the end of a file does not count as another line, so the numbers match `wc -l`.

"Being changed" means uncommitted changes against `HEAD` and untracked files, read from git. Outside a git work tree, or with `--all-hints`, the hints are shown everywhere.

The thresholds can be changed in `kaachan.config.json` in the project root (every key is optional; unknown keys are errors):

```json
{ "thresholds": { "fileHintLines": 150, "fileMaxLines": 200, "folderHintFiles": 10, "folderMaxFiles": 15 } }
```

A file or folder may stay over the limit only with a reason and a size a human approved. The AI must not write the reason, or record or raise the size, itself: it proposes a split and keeping it as is, and the human decides.

- A file: a comment in the file's leading comments (before the first statement): `// kaachan-allow file-too-large max=320: <reason>`. `max` is in lines, the comment itself included.
- A folder: `kaachan-exceptions.json` in the project root, with the folder path relative to the root: `{ "folders": { "src/game": { "maxFiles": 18, "reason": "<reason>" } } }`

`max` / `maxFiles` is how far the human allows it to grow, not a guideline: one line or file over it, and the original finding is reported again. For some room to grow, the human records a larger number.

An exception with an empty reason or without a size allows nothing. The 0.1.0 formats had no size (`// kaachan-allow file-too-large: <reason>` and `"src/game": "<reason>"`), so they are reported until a human decides the size; it may have grown since it was allowed.

An exception only allows going over the limit; the guideline hints are shown regardless. When exceptions are in effect, the report ends with their count, and `--exceptions` lists them with the current size, the allowed size and the reason.

Both JSON files may hold a note under the `"//"` key.

### Exit Codes

| Code | Meaning |
|---|---|
| `0` | No `error`-severity diagnostics |
| `1` | One or more `error`-severity diagnostics, or analysis failed |

---

## Architecture Level Detection

Kaachan infers the current level from file-system signals (no AST required). The labels and requirements come from `LEVEL_DEFINITIONS` in `@u83ism/architecture-rules`:

| Level | Required signals |
|---|---|
| Lv1 | `route.ts` |
| Lv2 | + `workflow.ts` + `middleware.ts` |
| Lv3 | + `parse.ts` |
| Lv4 | + `store.ts` + `client.ts` |
| Lv5 | + `logic.ts` or `logic/` folder |
| Lv6 | `app/` + ≥1 folder under `domains/` (`shared/` is not required) |
| Lv7 | + ≥1 folder under `orchestrate/` |
| Lv8 | + `shared/events.ts` |
| Lv9 | + any domain has `ports.ts` (`infrastructure/` is not required: a project that has only added `ports.ts` is Lv9 and gets `infrastructure-missing`) |
| Lv10 | + any domain has `command/` AND `query/` subfolders (`ports.ts` may live in them) |

Lv1–5 keep the layer files flat in the source root. From Lv6 they move into `app/` and `domains/` (and `shared/` once something is shared), so the domain structure is detected on its own without the flat Lv1–5 files. A project with neither `route.ts` nor a domain structure is reported as "No Slime Architecture level detected", and only the domain axis checks run (see "Domain Axis Checks"). When `app/` or `domains/` exists without the other, the report lists what Lv6 still needs instead of the flat Lv1 `route.ts`.

Both `rootDir/*.ts` and `rootDir/src/*.ts` are treated transparently.

---

## Rules

Diagnostics use the rule IDs of `RULE_CATALOG` in `@u83ism/architecture-rules` (85 rules), and the severity of each rule at each level comes from the catalog — Kaachan only detects. A rule that is not active at the detected level is not reported. The full list with severities per level is in the theory repository (`docs/ja/Lv別アーキテクチャリファレンス.md`, "Kaachan検査項目と重大度の一覧").

Kaachan groups the checks into modules. A module runs when at least one of its rules is active at the detected level:

| Module | Catalog rules it reports |
|---|---|
| `fat-workflow` | `workflow-size-hint`, `workflow-size-warning` |
| `route-inline` | `route-handler-non-http`, `workflow-auth-import` |
| `route-namespace` | `route-api-namespace` |
| `fat-parse` | `parse-size-hint`, `parse-size-warning`, `parse-folder-file-too-large` |
| `parse-violations` | `parse-db-import`, `workflow-raw-parse` |
| `workflow-http` | `workflow-http-access`, `workflow-calls-parse` |
| `slime-config-hint` | `slime-config-missing` |
| `workflow-throws` | `workflow-throws-plain-error`, `workflow-throws-domain-error` |
| `repo-naming` | `store-naming`, `workflow-orm-import` |
| `repo-advanced` | `store-orm-return-type`, `store-orm-param`, `workflow-orm-transaction` |
| `store-filter` | `store-generic-filter` |
| `store-in-loop` | `store-call-in-loop` |
| `fat-logic` | `logic-size-hint`, `logic-size-warning`, `logic-folder-file-too-large` |
| `logic-prefix` | `logic-missing-prefix` |
| `logic-imports` | `logic-store-client-import` |
| `logic-throws` | `logic-throws` |
| `logic-tests` | `logic-test-missing` |
| `dep-direction` | `domain-undeclared-import`, `shared-imports-domain`, `domain-dependency-cycle` |
| `folder-names` | `folder-name-not-kebab-case` |
| `layer-file-names` | `layer-file-typo`, `layer-file-unknown` |
| `structure-size` | `file-size-hint`, `file-too-large`, `folder-size-hint`, `folder-too-many-files` (domain axis: run without a level) |
| `error-codes` | `error-code-missing-prefix` |
| `shared-layer` | `shared-side-effects`, `shared-size` |
| `slime-fw` | `slime-fw-imports-layer` |
| `route-sunset` | `route-sunset-passed` |
| `table-ownership` | `table-foreign-write`, `table-foreign-read`, `table-owner-duplicate`, `table-owner-undeclared` |
| `app-layer` | `app-owns-store`, `app-owns-client`, `app-owns-logic`, `orchestrate-imports-app`, `app-size` |
| `client-acl` | `client-direct-import` |
| `fat-routing` | `app-route-size`, `app-route-defines-routes`, `route-dead-target`, `workflow-unreachable`, `domain-missing-routes` |
| `events-validation` | `event-missing-type-field`, `event-class-type`, `events-imports-domain`, `event-type-not-upper-snake` |
| `orchestrate-boundary` | `domain-imports-orchestrate`, `orchestrate-imports-orchestrate` |
| `transactions` | `orchestrate-without-transaction`, `defer-suggestion` (opt-in) |
| `cross-folder-concerns` | `orchestrate-non-transactional-io` |
| `infrastructure-boundary` | `orm-outside-infrastructure`, `workflow-not-port-injected` |
| `ports-adapters` | `infrastructure-missing`, `domain-imports-infrastructure`, `ports-has-implementation`, `store-remains` |
| `cqrs-enforcement` | `command-imports-query`, `query-file-size`, `query-shared-helper`, `query-imports-domain-logic` |
| `domain-merge-hints` | `domain-pair-coordinated`, `domain-folder-thin` |
| `cqrs-sides` | `cqrs-folders-missing`, `query-imports-write-port`, `query-writes`, `command-returns-view-model`, `query-multiple-per-file` |

Every catalog rule is reported by exactly one module. `defer-suggestion` is opt-in (`--enable-rule defer-suggestion`).

### Severity Escalation

| Severity | Symbol | Meaning |
|---|---|---|
| `hint` | `ℹ` | Informational — worth knowing |
| `warning` | `⚠` | Structural smell — should be addressed |
| `error` | `✗` | Architecture violation — causes exit code 1 |

---

## Related Links

- [Slime Architecture (Qiita)](https://qiita.com/u83unlimited/items/86c9b0f5571e3e802ace)
- [Slime FW concept (Qiita)](https://qiita.com/u83unlimited/items/8b0e5b51749ccdfde393)
- [Design rationale (Qiita)](https://qiita.com/u83unlimited/items/69a554c216d7b4bbc1b2)
