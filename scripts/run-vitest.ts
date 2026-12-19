import { spawnSync } from "node:child_process"
import { join } from "node:path"

/*
 * Runs Vitest with the given arguments: `tsx scripts/run-vitest.ts run <files...>`.
 *
 * On Windows, Vitest started from a cwd with a lower-case drive letter
 * (`c:\...`, the default of the VS Code integrated shell and of Claude Code
 * in VS Code) fails every test file with "No test suite found". Starting it
 * from the same path with the letter upper-cased avoids that (checked
 * 2026-12-19: lower-case, registry.test.ts failed; upper-cased, 7 passed).
 * Vitest is loaded by its upper-cased path too, not through the
 * node_modules/.bin shim, which npm puts on PATH with the lower-case letter.
 */
const upperCaseDrive = (path: string): string => path.replace(/^[a-z]:/, (drive) => drive.toUpperCase())

const cwd = upperCaseDrive(process.cwd())
const vitestEntry = join(cwd, "node_modules", "vitest", "vitest.mjs")

const result = spawnSync(process.execPath, [vitestEntry, ...process.argv.slice(2)], { cwd, stdio: "inherit" })

if (result.error !== undefined) {
  throw result.error
}
process.exit(result.status ?? 1)
