import { join } from "node:path"
import type { StructureExceptions } from "../types/exceptions.js"
import type { Result } from "../types/index.js"
import { isJsonObject, parseJsonObject, readOptionalText, unknownKeys, type JsonObject } from "./json-file.js"

export const STRUCTURE_EXCEPTIONS_FILE = "kaachan-exceptions.json"

const EMPTY: StructureExceptions = { folders: {} }

/** `src\game\` → `src/game` */
export const normalizeFolderKey = (folder: string): string =>
  folder.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "")

const parseFolders = (value: unknown): Result<Readonly<Record<string, string>>> => {
  if (value === undefined) return { ok: true, value: {} }
  if (!isJsonObject(value)) return { ok: false, error: `${STRUCTURE_EXCEPTIONS_FILE}: "folders" must be an object` }
  const notString = Object.entries(value).filter(([, reason]) => typeof reason !== "string")
  if (notString.length > 0) {
    return {
      ok: false,
      error: `${STRUCTURE_EXCEPTIONS_FILE}: the reason of ${notString.map(([k]) => `"${k}"`).join(", ")} must be a string`,
    }
  }
  const entries = Object.entries(value).flatMap(([folder, reason]) =>
    typeof reason === "string" ? [[normalizeFolderKey(folder), reason] as const] : [],
  )
  return { ok: true, value: Object.fromEntries(entries) }
}

const parseExceptionsObject = (object: JsonObject): Result<StructureExceptions> => {
  const unknown = unknownKeys(object, ["folders"])
  if (unknown.length > 0) {
    return { ok: false, error: `${STRUCTURE_EXCEPTIONS_FILE}: unknown key ${unknown.map((k) => `"${k}"`).join(", ")}` }
  }
  const folders = parseFolders(object["folders"])
  return folders.ok ? { ok: true, value: { folders: folders.value } } : folders
}

/** Parse the text of `kaachan-exceptions.json`: `{ "folders": { "src/game": "<reason>" } }` */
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
