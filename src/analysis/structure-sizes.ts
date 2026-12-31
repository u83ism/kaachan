import { readFileSync } from "node:fs"
import { join, normalize, relative } from "node:path"
import { FOLDER_NAMES, LAYER_FILES } from "@u83ism/architecture-rules"
import { normalizeFolderKey } from "../core/structure-exceptions.js"
import type { ArchitectureLevel } from "../level/types.js"
import type { ProjectSnapshot } from "../types/analysis.js"
import type { DomainThresholds } from "../types/config.js"
import type { ExceptionInEffect, FolderException, StructureExceptions } from "../types/exceptions.js"
import type { FileSize, FolderSize, StructureSizes } from "../types/structure.js"
import { findAllowMarker } from "./allow-comment.js"
import { countLines } from "./line-counter.js"
import { isTestFileName, listSourceFolders } from "./source-folders.js"

/** The rule a file's `kaachan-allow` comment names */
export const FILE_ALLOW_RULE = "file-too-large"

const baseName = (filePath: string): string => filePath.split(/[\\/]/).pop() ?? filePath

/**
 * Layer files with their own size check (the Fat rules and app-route-size) follow those checks' steps
 * and are left out of the file size check. Only when a level is detected: without one, those checks do not run
 */
const layerFilesWithOwnSizeCheck = (
  snapshot: ProjectSnapshot,
  level: ArchitectureLevel | null,
): ReadonlySet<string> => {
  if (level === null) return new Set()
  const { workflow, parse, logic } = snapshot.layerFiles
  const appRoute = join(snapshot.sourceRoot, FOLDER_NAMES.APP, LAYER_FILES.ROUTE)
  return new Set([...workflow, ...parse, ...logic, appRoute].map(normalize))
}

const measure = (filePath: string, layerFiles: ReadonlySet<string>): FileSize => {
  const text = readFileSync(filePath, "utf8")
  return {
    filePath,
    lineCount: countLines(text),
    marker: findAllowMarker(text, FILE_ALLOW_RULE),
    scope: isTestFileName(baseName(filePath))
      ? "test"
      : layerFiles.has(normalize(filePath))
        ? "own-size-check"
        : "checked",
  }
}

/** The sizes the domain axis rules check, for every source folder and the files directly in it */
export const measureStructure = (
  rootDir: string,
  snapshot: ProjectSnapshot,
  level: ArchitectureLevel | null,
): StructureSizes => {
  const layerFiles = layerFilesWithOwnSizeCheck(snapshot, level)
  return listSourceFolders(snapshot.sourceRoot).map((folder): FolderSize => {
    const files = folder.files.map((f) => measure(f, layerFiles))
    return {
      absolutePath: folder.absolutePath,
      key: normalizeFolderKey(relative(rootDir, folder.absolutePath)),
      fileCount: files.filter((f) => f.scope !== "test").length,
      files,
    }
  })
}

const folderInEffect = (
  { key, fileCount }: FolderSize,
  exception: FolderException | undefined,
  limit: number,
): readonly ExceptionInEffect[] =>
  exception?.maxFiles !== undefined &&
  exception.reason.trim() !== "" &&
  fileCount > limit &&
  fileCount <= exception.maxFiles
    ? [{ kind: "folder", path: key, size: fileCount, max: exception.maxFiles, reason: exception.reason.trim() }]
    : []

const fileInEffect = (rootDir: string, file: FileSize, limit: number): readonly ExceptionInEffect[] => {
  const { filePath, lineCount, marker, scope } = file
  return scope === "checked" && marker.kind === "allowed" && lineCount > limit && lineCount <= marker.max
    ? [
        {
          kind: "file",
          path: relative(rootDir, filePath).replace(/\\/g, "/"),
          size: lineCount,
          max: marker.max,
          reason: marker.reason,
        },
      ]
    : []
}

/** The exceptions that allow a file or folder over its limit right now */
export const exceptionsInEffect = (
  rootDir: string,
  sizes: StructureSizes,
  exceptions: StructureExceptions,
  thresholds: DomainThresholds,
): readonly ExceptionInEffect[] =>
  sizes.flatMap((folder) => [
    ...folderInEffect(folder, exceptions.folders[folder.key], thresholds.folderMaxFiles),
    ...folder.files.flatMap((f) => fileInEffect(rootDir, f, thresholds.fileMaxLines)),
  ])
