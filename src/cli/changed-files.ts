import { execFileSync } from "node:child_process"
import { resolve } from "node:path"

const gitLines = (rootDir: string, args: readonly string[]): readonly string[] =>
  execFileSync("git", args, { cwd: rootDir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split(/\r?\n/)
    .filter((line) => line !== "")

/**
 * Absolute paths of the files being changed under `rootDir`: uncommitted changes against HEAD
 * and untracked files that are not ignored. Undefined outside a git work tree (or before the first commit),
 * where the guideline hints are shown everywhere. This reads git, so it belongs to the CLI layer
 */
export const readChangedFiles = (rootDir: string): readonly string[] | undefined => {
  try {
    const changed = gitLines(rootDir, ["diff", "--name-only", "--relative", "HEAD"])
    const untracked = gitLines(rootDir, ["ls-files", "--others", "--exclude-standard"])
    return [...changed, ...untracked].map((p) => resolve(rootDir, p))
  } catch {
    return undefined
  }
}
