import { dirname, normalize } from "node:path"
import type { AllowMarker } from "../../analysis/allow-comment.js"
import { FILE_ALLOW_RULE } from "../../analysis/structure-sizes.js"
import { STRUCTURE_EXCEPTIONS_FILE } from "../../core/structure-exceptions.js"
import { DEFAULT_DOMAIN_THRESHOLDS, type DomainThresholds } from "../../types/config.js"
import type { FolderException } from "../../types/exceptions.js"
import type { Finding } from "../../types/diagnostic.js"
import type { Rule, RuleContext } from "../../types/rule.js"
import type { FileSize, FolderSize } from "../../types/structure.js"

const RULE_IDS = ["file-size-hint", "file-too-large", "folder-size-hint", "folder-too-many-files"] as const
type Id = (typeof RULE_IDS)[number]

/** Whether a guideline hint is shown for the path: everywhere, or only where files are being changed */
const changedFilter = (changedFiles: readonly string[] | undefined) => {
  if (changedFiles === undefined) return { file: () => true, folder: () => true }
  const files = new Set(changedFiles.map(normalize))
  const folders = new Set(changedFiles.map((f) => normalize(dirname(f))))
  return {
    file: (filePath: string): boolean => files.has(normalize(filePath)),
    folder: (folderPath: string): boolean => folders.has(normalize(folderPath)),
  }
}

const allowComment = (max: number | string): string => `// kaachan-allow ${FILE_ALLOW_RULE} max=${max}: <reason>`

const RECORD_BY_HUMAN = "Do not write a reason, or record or raise the max, yourself."
const NO_MAX = "so it does not allow anything. It may have grown since it was allowed: ask the human again"

/** Why the file's marker does not allow it */
const markerDetails = (marker: AllowMarker): readonly string[] => {
  switch (marker.kind) {
    case "none":
      return []
    case "no-reason":
      return [`The kaachan-allow comment has no reason, so it does not allow the file`]
    case "no-max":
      return [`The kaachan-allow comment has no max (${allowComment("<lines>")}), ${NO_MAX}`]
    case "invalid-max":
      return [`"${marker.text}" in the kaachan-allow comment is not max=<lines>, so it does not allow the file`]
    case "allowed":
      return [`It was allowed up to ${marker.max} lines and has grown past that (reason: ${marker.reason})`]
  }
}

/** Why the folder's entry does not allow it (nothing without an entry), or undefined when it does */
const folderDetails = (
  key: string,
  count: number,
  exception: FolderException | undefined,
): readonly string[] | undefined => {
  if (exception === undefined) return []
  const entry = `The entry for "${key}" in ${STRUCTURE_EXCEPTIONS_FILE}`
  if (exception.reason.trim() === "") return [`${entry} has no reason, so it does not allow the folder`]
  if (exception.maxFiles === undefined) return [`${entry} has no maxFiles, ${NO_MAX}`]
  if (count <= exception.maxFiles) return undefined
  return [`It was allowed up to ${exception.maxFiles} files and has grown past that (reason: ${exception.reason})`]
}

const checkFile = (
  { filePath, lineCount, marker }: FileSize,
  thresholds: DomainThresholds,
  showHint: boolean,
): readonly Finding<Id>[] => {
  if (lineCount <= thresholds.fileHintLines) return []
  if (lineCount > thresholds.fileMaxLines) {
    if (marker.kind === "allowed" && lineCount <= marker.max) return []
    // A comment still to be written adds a line of its own
    const maxToRecord = marker.kind === "none" ? lineCount + 1 : lineCount
    return [
      {
        ruleId: "file-too-large",
        message: `File has ${lineCount} lines (limit ${thresholds.fileMaxLines})`,
        location: { filePath },
        details: markerDetails(marker),
        suggestion:
          "Propose a split by responsibility (candidate groups, their names, and keeping it as is) and wait for a human to decide. " +
          `If the human decides to keep it, record their reason and the size they allow in the file's leading comment: ${allowComment(maxToRecord)}. ${RECORD_BY_HUMAN}`,
      },
    ]
  }
  return showHint
    ? [
        {
          ruleId: "file-size-hint",
          message: `File has ${lineCount} lines (guideline ${thresholds.fileHintLines}, limit ${thresholds.fileMaxLines})`,
          location: { filePath },
          suggestion: "Consider splitting it by responsibility while it is still easy, before the limit forces it.",
        },
      ]
    : []
}

const checkFolder = (
  { absolutePath, key, fileCount: count }: FolderSize,
  exception: FolderException | undefined,
  thresholds: DomainThresholds,
  showHint: boolean,
): readonly Finding<Id>[] => {
  if (count <= thresholds.folderHintFiles) return []
  if (count > thresholds.folderMaxFiles) {
    const details = folderDetails(key, count, exception)
    if (details === undefined) return []
    return [
      {
        ruleId: "folder-too-many-files",
        message: `Folder has ${count} source files, tests excluded (limit ${thresholds.folderMaxFiles})`,
        location: { filePath: absolutePath },
        details,
        suggestion:
          "Propose splitting it into folders by concern (candidate groups, their names, and keeping it as is) and wait for a human to decide. " +
          "Do not put a new file in another folder to get around the limit. " +
          `If the human decides to keep it, record their reason and the size they allow in ${STRUCTURE_EXCEPTIONS_FILE}: { "folders": { "${key}": { "maxFiles": ${count}, "reason": "<reason>" } } }. ${RECORD_BY_HUMAN}`,
      },
    ]
  }
  return showHint
    ? [
        {
          ruleId: "folder-size-hint",
          message: `Folder has ${count} source files, tests excluded (guideline ${thresholds.folderHintFiles}, limit ${thresholds.folderMaxFiles})`,
          location: { filePath: absolutePath },
          suggestion: "Consider grouping the files into folders by concern while it is still easy.",
        },
      ]
    : []
}

export const structureSizeRule: Rule<Id> = {
  id: "structure-size",
  ruleIds: RULE_IDS,
  check(context: RuleContext): readonly Finding<Id>[] {
    const thresholds = context.config.domainThresholds ?? DEFAULT_DOMAIN_THRESHOLDS
    const showHint = changedFilter(context.config.changedFiles)

    return context.structureSizes.flatMap((folder) => [
      ...checkFolder(
        folder,
        context.structureExceptions.folders[folder.key],
        thresholds,
        showHint.folder(folder.absolutePath),
      ),
      ...folder.files
        .filter((f) => f.scope === "checked")
        .flatMap((f) => checkFile(f, thresholds, showHint.file(f.filePath))),
    ])
  },
}
