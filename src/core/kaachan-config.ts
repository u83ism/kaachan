import { join } from "node:path"
import type { DomainThresholds } from "../types/config.js"
import type { Result } from "../types/index.js"
import { isJsonObject, parseJsonObject, readOptionalText, unknownKeys, type JsonObject } from "./json-file.js"

export const KAACHAN_CONFIG_FILE = "kaachan.config.json"

/** What `kaachan.config.json` may set. Every key is optional */
export interface KaachanConfigFile {
  readonly thresholds: Partial<DomainThresholds>
}

const THRESHOLD_KEYS: readonly (keyof DomainThresholds)[] = [
  "fileHintLines",
  "fileMaxLines",
  "folderHintFiles",
  "folderMaxFiles",
]

const isThresholdKey = (key: string): key is keyof DomainThresholds =>
  (THRESHOLD_KEYS as readonly string[]).includes(key)

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0

const parseThresholds = (value: unknown): Result<Partial<DomainThresholds>> => {
  if (value === undefined) return { ok: true, value: {} }
  if (!isJsonObject(value)) return { ok: false, error: `${KAACHAN_CONFIG_FILE}: "thresholds" must be an object` }
  const unknown = unknownKeys(value, THRESHOLD_KEYS)
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `${KAACHAN_CONFIG_FILE}: unknown threshold ${unknown.map((k) => `"${k}"`).join(", ")} (known: ${THRESHOLD_KEYS.join(", ")})`,
    }
  }
  const invalid = Object.entries(value).filter(([, v]) => !isPositiveInteger(v))
  if (invalid.length > 0) {
    return {
      ok: false,
      error: `${KAACHAN_CONFIG_FILE}: ${invalid.map(([k]) => `"${k}"`).join(", ")} must be a positive integer`,
    }
  }
  const entries = Object.entries(value).filter(
    (entry): entry is [keyof DomainThresholds, number] => isThresholdKey(entry[0]) && isPositiveInteger(entry[1]),
  )
  return { ok: true, value: Object.fromEntries(entries) }
}

const parseConfigObject = (object: JsonObject): Result<KaachanConfigFile> => {
  const unknown = unknownKeys(object, ["thresholds"])
  if (unknown.length > 0) {
    return { ok: false, error: `${KAACHAN_CONFIG_FILE}: unknown key ${unknown.map((k) => `"${k}"`).join(", ")}` }
  }
  const thresholds = parseThresholds(object["thresholds"])
  return thresholds.ok ? { ok: true, value: { thresholds: thresholds.value } } : thresholds
}

/** Parse the text of `kaachan.config.json` */
export const parseKaachanConfig = (text: string): Result<KaachanConfigFile> => {
  const object = parseJsonObject(text, KAACHAN_CONFIG_FILE)
  return object.ok ? parseConfigObject(object.value) : object
}

/** Merge the file's thresholds over the defaults; a hint above its limit is an error */
export const resolveDomainThresholds = (
  defaults: DomainThresholds,
  overrides: Partial<DomainThresholds>,
): Result<DomainThresholds> => {
  const merged: DomainThresholds = { ...defaults, ...overrides }
  if (merged.fileHintLines > merged.fileMaxLines) {
    return { ok: false, error: `${KAACHAN_CONFIG_FILE}: fileHintLines (${merged.fileHintLines}) is above fileMaxLines (${merged.fileMaxLines})` }
  }
  if (merged.folderHintFiles > merged.folderMaxFiles) {
    return { ok: false, error: `${KAACHAN_CONFIG_FILE}: folderHintFiles (${merged.folderHintFiles}) is above folderMaxFiles (${merged.folderMaxFiles})` }
  }
  return { ok: true, value: merged }
}

/** Read `kaachan.config.json` in the project root; a missing file sets nothing */
export const readKaachanConfig = (rootDir: string): Result<KaachanConfigFile> => {
  const text = readOptionalText(join(rootDir, KAACHAN_CONFIG_FILE))
  if (!text.ok) return text
  return text.value === undefined ? { ok: true, value: { thresholds: {} } } : parseKaachanConfig(text.value)
}
