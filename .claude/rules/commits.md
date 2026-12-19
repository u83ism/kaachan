# Commit messages

Kaachan is published as OSS, so its commit messages are in English (an exception to the maintainer's
Japanese default; the Gitmoji prefix is shared with the maintainer's other repositories).

- Written in English, as an imperative sentence starting with a lower-case verb
  (e.g. `🐛 run the CLI from built dist/ so a file: install starts on Windows`).
- Must start with one or more Gitmoji.
- Format: `<emoji(s)> <one-line summary>`, with exactly one space after the emoji. Add a blank line and
  body text if more detail is needed. (Some older commits have two spaces; do not copy them.)
- `🧑‍💻` is reserved for changes to `.claude/` (rules, skills, dev-environment config) — keep these commits
  separate from source-code commits even when done in the same session.
- One commit per logical unit of work. Structure multi-commit changes so every intermediate commit still
  builds and passes the tests.

## Gitmoji reference (see gitmoji.dev for the full/authoritative list)

| Emoji | Meaning |
|---|---|
| 🎨 | Improve structure / format of the code |
| ⚡️ | Improve performance |
| 🔥 | Remove code or files |
| 🐛 | Fix a bug |
| 🚑️ | Critical hotfix |
| ✨ | Introduce new features |
| 📝 | Add or update documentation |
| ✅ | Add, update, or pass tests |
| 🔒️ | Fix security issues |
| 🚨 | Fix compiler / linter warnings |
| 🚧 | Work in progress |
| ♻️ | Refactor code |
| ➕ / ➖ | Add / remove a dependency |
| 🔧 | Add or update configuration files |
| 🔨 | Add or update development scripts |
| ✏️ | Fix typos |
| ⏪️ | Revert changes |
| 🚚 | Move or rename resources |
| 💥 | Introduce breaking changes |
| 💡 | Add or update comments in source code |
| 🏗️ | Make architectural changes |
| 🏷️ | Add or update types |
| 🥅 | Catch errors |
| 🗑️ | Deprecate code that needs to be cleaned up |
| ⚰️ | Remove dead code |
| 🧪 | Add a failing test |
| 🧑‍💻 | Improve developer experience / `.claude/` and dev-tooling changes |
| 🦺 | Add or update validation code |
| 🔀 | Merge branches |
