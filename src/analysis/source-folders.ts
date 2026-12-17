import { readdirSync } from "node:fs"
import { join } from "node:path"

/** A folder with the TypeScript source files directly in it (`.ts` / `.tsx`, declaration files left out) */
export interface SourceFolder {
  readonly absolutePath: string
  readonly files: readonly string[]
}

const SKIPPED_FOLDERS: readonly string[] = ["node_modules", "dist"]

const isSkippedFolder = (name: string): boolean => SKIPPED_FOLDERS.includes(name) || name.startsWith(".")

export const isSourceFileName = (name: string): boolean =>
  (name.endsWith(".ts") || name.endsWith(".tsx")) && !name.endsWith(".d.ts")

export const isTestFileName = (name: string): boolean => /\.(test|spec)\.tsx?$/.test(name)

/** Every folder under (and including) `root`, depth-first; `node_modules`, `dist` and dot folders are skipped */
export const listSourceFolders = (root: string): readonly SourceFolder[] => {
  const entries = (() => {
    try {
      return readdirSync(root, { withFileTypes: true })
    } catch {
      return []
    }
  })()
  const files = entries
    .filter((e) => e.isFile() && isSourceFileName(e.name))
    .map((e) => join(root, e.name))
  const subfolders = entries
    .filter((e) => e.isDirectory() && !isSkippedFolder(e.name))
    .flatMap((e) => listSourceFolders(join(root, e.name)))
  return [{ absolutePath: root, files }, ...subfolders]
}
