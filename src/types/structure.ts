import type { AllowMarker } from "../analysis/allow-comment.js"

export interface FileSize {
  readonly filePath: string
  readonly lineCount: number
  readonly marker: AllowMarker
  /** Whether file-too-large checks the file, or why it does not: a test file, or a layer file with its own size check */
  readonly scope: "checked" | "test" | "own-size-check"
}

export interface FolderSize {
  readonly absolutePath: string
  /** Path relative to the project root, as in kaachan-exceptions.json */
  readonly key: string
  /** Source files directly in the folder, tests excluded */
  readonly fileCount: number
  readonly files: readonly FileSize[]
}

export type StructureSizes = readonly FolderSize[]
