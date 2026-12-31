import { existsSync, readFileSync } from "node:fs"
import type { Result } from "../types/index.js"

export type JsonObject = Readonly<Record<string, unknown>>

export const isJsonObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0

/** Parse JSON text that must hold an object; `fileName` names the file in the error */
export const parseJsonObject = (text: string, fileName: string): Result<JsonObject> => {
  try {
    const value: unknown = JSON.parse(text)
    return isJsonObject(value) ? { ok: true, value } : { ok: false, error: `${fileName} must hold a JSON object` }
  } catch (e) {
    return { ok: false, error: `${fileName} is not valid JSON: ${String(e)}` }
  }
}

/** Read an optional JSON file: undefined when it does not exist */
export const readOptionalText = (filePath: string): Result<string | undefined> => {
  if (!existsSync(filePath)) return { ok: true, value: undefined }
  try {
    return { ok: true, value: readFileSync(filePath, "utf8") }
  } catch (e) {
    return { ok: false, error: `Failed to read ${filePath}: ${String(e)}` }
  }
}

/** A `"//"` key holds a note for readers (as in package.json) and is always allowed */
const NOTE_KEY = "//"

/** Keys of the object that are not in `known` (the note key aside) */
export const unknownKeys = (object: JsonObject, known: readonly string[]): readonly string[] =>
  Object.keys(object).filter((k) => k !== NOTE_KEY && !known.includes(k))
