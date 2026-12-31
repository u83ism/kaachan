import { existsSync } from "node:fs"
import { join } from "node:path"
import { FILE_ALLOW_RULE } from "../../analysis/structure-sizes.js"
import { STRUCTURE_EXCEPTIONS_FILE } from "../../core/structure-exceptions.js"
import { DEFAULT_DOMAIN_THRESHOLDS } from "../../types/config.js"
import type { Finding } from "../../types/diagnostic.js"
import type { Rule, RuleContext } from "../../types/rule.js"
import type { FileSize, FolderSize } from "../../types/structure.js"

const RULE_IDS = ["unused-exception"] as const
type Id = (typeof RULE_IDS)[number]

/** Why the file needs no exception, or undefined when it is over the limit (file-too-large handles it then) */
const unusedFileReason = ({ lineCount, scope }: FileSize, limit: number): string | undefined => {
  switch (scope) {
    case "test":
      return `${FILE_ALLOW_RULE} does not check test files`
    case "own-size-check":
      return `${FILE_ALLOW_RULE} does not check this layer file, which has its own size check`
    case "checked":
      return lineCount <= limit ? `the file has ${lineCount} lines (limit ${limit})` : undefined
  }
}

const checkFile = (file: FileSize, limit: number): readonly Finding<Id>[] => {
  const reason = file.marker.kind === "none" ? undefined : unusedFileReason(file, limit)
  if (reason === undefined) return []
  return [
    {
      ruleId: "unused-exception",
      message: `The kaachan-allow comment is not needed: ${reason}`,
      location: { filePath: file.filePath },
      suggestion: "Delete the comment. Left in place, it would allow the file later for an old reason, without a new decision.",
    },
  ]
}

const unusedFolderReason = (
  absolutePath: string,
  folder: FolderSize | undefined,
  limit: number,
): string | undefined => {
  if (folder === undefined) {
    return existsSync(absolutePath) ? "it is not a source folder Kaachan checks" : "the folder does not exist"
  }
  return folder.fileCount <= limit
    ? `the folder has ${folder.fileCount} source files, tests excluded (limit ${limit})`
    : undefined
}

const checkFolder = (context: RuleContext, key: string, limit: number): readonly Finding<Id>[] => {
  const folder = context.structureSizes.find((f) => f.key === key)
  const reason = unusedFolderReason(join(context.rootDir, key), folder, limit)
  if (reason === undefined) return []
  return [
    {
      ruleId: "unused-exception",
      message: `The entry for "${key}" is not needed: ${reason}`,
      location: { filePath: join(context.rootDir, STRUCTURE_EXCEPTIONS_FILE) },
      suggestion:
        "Delete the entry. If the folder was renamed, ask a human whether the exception still applies to the new one.",
    },
  ]
}

/** Exceptions that no longer allow anything. Those over the limit are reported by structure-size */
export const unusedExceptionRule: Rule<Id> = {
  id: "unused-exceptions",
  ruleIds: RULE_IDS,
  check(context: RuleContext): readonly Finding<Id>[] {
    const { fileMaxLines, folderMaxFiles } = context.config.domainThresholds ?? DEFAULT_DOMAIN_THRESHOLDS
    return [
      ...Object.keys(context.structureExceptions.folders).flatMap((key) => checkFolder(context, key, folderMaxFiles)),
      ...context.structureSizes.flatMap((folder) => folder.files).flatMap((file) => checkFile(file, fileMaxLines)),
    ]
  },
}
