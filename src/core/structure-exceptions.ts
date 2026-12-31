import { join } from "node:path"
import type { FolderException, StructureExceptions } from "../types/exceptions.js"
import type { Result } from "../types/index.js"
import { isJsonObject, isPositiveInteger, parseJsonObject, readOptionalText, unknownKeys, type JsonObject } from "./json-file.js"

export const STRUCTURE_EXCEPTIONS_FILE = "kaachan-exceptions.json"

const EMPTY: StructureExceptions = { folders: {} }

/** `src\game\` → `src/game` */
export const normalizeFolderKey = (folder: string): string =>
  folder.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "")

const folderError = (folder: string, problem: string): Result<FolderException> => ({
  ok: false,
  error: `${STRUCTURE_EXCEPTIONS_FILE}: "${folder}" ${problem}`,
})

/** A string is the 0.1.0 format (a reason alone). It is read, so that the rule can report it per folder */
const parseFolder = (folder: string, value: unknown): Result<FolderException> => {
  if (typeof value === "string") return { ok: true, value: { reason: value } }
  if (!isJsonObject(value)) return folderError(folder, `must be { "maxFiles": <number>, "reason": "<reason>" }`)
  const unknown = unknownKeys(value, ["maxFiles", "reason"])
  if (unknown.length > 0) return folderError(folder, `has unknown key ${unknown.map((k) => `"${k}"`).join(", ")}`)
  const { maxFiles, reason } = value
  if (typeof reason !== "string") return folderError(folder, `must have a string "reason"`)
  if (maxFiles === undefined) return { ok: true, value: { reason } }
  return isPositiveInteger(maxFiles)
    ? { ok: true, value: { reason, maxFiles } }
    : folderError(folder, `must have a positive integer "maxFiles"`)
}

const parseFolders = (value: unknown): Result<StructureExceptions["folders"]> => {
  if (value === undefined) return { ok: true, value: {} }
  if (!isJsonObject(value)) return { ok: false, error: `${STRUCTURE_EXCEPTIONS_FILE}: "folders" must be an object` }
  return Object.entries(value).reduce<Result<StructureExceptions["folders"]>>((folders, [folder, entry]) => {
    if (!folders.ok) return folders
    const exception = parseFolder(folder, entry)
    return exception.ok
      ? { ok: true, value: { ...folders.value, [normalizeFolderKey(folder)]: exception.value } }
      : exception
  }, { ok: true, value: {} })
}

const parseExceptionsObject = (object: JsonObject): Result<StructureExceptions> => {
  const unknown = unknownKeys(object, ["folders"])
  if (unknown.length > 0) {
    return { ok: false, error: `${STRUCTURE_EXCEPTIONS_FILE}: unknown key ${unknown.map((k) => `"${k}"`).join(", ")}` }
  }
  const folders = parseFolders(object["folders"])
  return folders.ok ? { ok: true, value: { folders: folders.value } } : folders
}

/** Parse the text of `kaachan-exceptions.json`: `{ "folders": { "src/game": { "maxFiles": 18, "reason": "<reason>" } } }` */
export const parseStructureExceptions = (text: string): Result<StructureExceptions> => {
  const object = parseJsonObject(text, STRUCTURE_EXCEPTIONS_FILE)
  return object.ok ? parseExceptionsObject(object.value) : object
}

/** Read `kaachan-exceptions.json` in the project root; a missing file allows nothing */
export const readStructureExceptions = (rootDir: string): Result<StructureExceptions> => {
  const text = readOptionalText(join(rootDir, STRUCTURE_EXCEPTIONS_FILE))
  if (!text.ok) return text
  return text.value === undefined ? { ok: true, value: EMPTY } : parseStructureExceptions(text.value)
}
