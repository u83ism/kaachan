import { readFileSync } from "node:fs"
import { dirname, join, normalize, relative } from "node:path"
import { LAYER_FILES, FOLDER_NAMES } from "@u83ism/architecture-rules"
import { findAllowMarker, type AllowMarker } from "../../analysis/allow-comment.js"
import { countLines } from "../../analysis/line-counter.js"
import { isTestFileName, listSourceFolders, type SourceFolder } from "../../analysis/source-folders.js"
import { normalizeFolderKey, STRUCTURE_EXCEPTIONS_FILE } from "../../core/structure-exceptions.js"
import { DEFAULT_DOMAIN_THRESHOLDS, type DomainThresholds } from "../../types/config.js"
import type { Finding } from "../../types/diagnostic.js"
import type { Rule, RuleContext } from "../../types/rule.js"

const RULE_IDS = ["file-size-hint", "file-too-large", "folder-size-hint", "folder-too-many-files"] as const
type Id = (typeof RULE_IDS)[number]

/** The rule a file's `kaachan-allow` comment names; it allows the guideline hint as well */
const FILE_ALLOW_RULE: Id = "file-too-large"

const baseName = (filePath: string): string => filePath.split(/[\\/]/).pop() ?? filePath

/**
 * Layer files with their own size check (the Fat rules and app-route-size) follow those checks' steps
 * and are left out here. Only when a level is detected: without one, those checks do not run
 */
const layerFilesWithOwnSizeCheck = (context: RuleContext): ReadonlySet<string> => {
  if (context.level === null) return new Set()
  const { workflow, parse, logic } = context.snapshot.layerFiles
  const appRoute = join(context.snapshot.sourceRoot, FOLDER_NAMES.APP, LAYER_FILES.ROUTE)
  return new Set([...workflow, ...parse, ...logic, appRoute].map(normalize))
}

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

const allowComment = `// kaachan-allow ${FILE_ALLOW_RULE}: <reason>`

const emptyReasonDetail = (marker: AllowMarker): readonly string[] =>
  marker.kind === "empty" ? [`The ${allowComment} comment has no reason, so it does not allow the file`] : []

const checkFile = (
  filePath: string,
  thresholds: DomainThresholds,
  showHint: boolean,
): readonly Finding<Id>[] => {
  const text = readFileSync(filePath, "utf8")
  const lineCount = countLines(text)
  if (lineCount <= thresholds.fileHintLines) return []
  const marker = findAllowMarker(text, FILE_ALLOW_RULE)
  if (marker.kind === "reason") return []
  if (lineCount > thresholds.fileMaxLines) {
    return [
      {
        ruleId: "file-too-large",
        message: `File has ${lineCount} lines (limit ${thresholds.fileMaxLines})`,
        location: { filePath },
        details: emptyReasonDetail(marker),
        suggestion:
          "Propose a split by responsibility (candidate groups, their names, and keeping it as is) and wait for a human to decide. " +
          `If the human decides to keep it, record their reason in the file's leading comment: ${allowComment}. Do not write a reason yourself.`,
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
  folder: SourceFolder,
  count: number,
  context: RuleContext,
  thresholds: DomainThresholds,
  showHint: boolean,
): readonly Finding<Id>[] => {
  const key = normalizeFolderKey(relative(context.rootDir, folder.absolutePath))
  const reason = context.structureExceptions.folders[key]
  if (reason !== undefined && reason.trim() !== "") return []
  const emptyReason =
    reason !== undefined ? [`The entry for "${key}" in ${STRUCTURE_EXCEPTIONS_FILE} has no reason, so it does not allow the folder`] : []
  if (count > thresholds.folderMaxFiles) {
    return [
      {
        ruleId: "folder-too-many-files",
        message: `Folder has ${count} source files, tests excluded (limit ${thresholds.folderMaxFiles})`,
        location: { filePath: folder.absolutePath },
        details: emptyReason,
        suggestion:
          "Propose splitting it into folders by concern (candidate groups, their names, and keeping it as is) and wait for a human to decide. " +
          "Do not put a new file in another folder to get around the limit. " +
          `If the human decides to keep it, record their reason in ${STRUCTURE_EXCEPTIONS_FILE}: { "folders": { "${key}": "<reason>" } }. Do not write a reason yourself.`,
      },
    ]
  }
  return showHint
    ? [
        {
          ruleId: "folder-size-hint",
          message: `Folder has ${count} source files, tests excluded (guideline ${thresholds.folderHintFiles}, limit ${thresholds.folderMaxFiles})`,
          location: { filePath: folder.absolutePath },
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
    const excluded = layerFilesWithOwnSizeCheck(context)

    return listSourceFolders(context.snapshot.sourceRoot).flatMap((folder) => {
      const sources = folder.files.filter((f) => !isTestFileName(baseName(f)))
      const fileFindings = sources
        .filter((f) => !excluded.has(normalize(f)))
        .flatMap((f) => checkFile(f, thresholds, showHint.file(f)))
      const folderFindings =
        sources.length > thresholds.folderHintFiles
          ? checkFolder(folder, sources.length, context, thresholds, showHint.folder(folder.absolutePath))
          : []
      return [...folderFindings, ...fileFindings]
    })
  },
}
