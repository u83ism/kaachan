import { describe, it, expect } from "vitest"
import { parseKaachanConfig, resolveDomainThresholds } from "../../src/core/kaachan-config.js"
import { parseStructureExceptions } from "../../src/core/structure-exceptions.js"
import { DEFAULT_DOMAIN_THRESHOLDS } from "../../src/types/config.js"

describe("parseKaachanConfig", () => {
  it("reads partial thresholds", () => {
    const result = parseKaachanConfig(`{ "thresholds": { "fileHintLines": 150, "fileMaxLines": 200 } }`)
    expect(result).toEqual({ ok: true, value: { thresholds: { fileHintLines: 150, fileMaxLines: 200 } } })
  })

  it("accepts an empty object", () => {
    expect(parseKaachanConfig("{}")).toEqual({ ok: true, value: { thresholds: {} } })
  })

  it("rejects unknown keys, unknown thresholds and non-integers", () => {
    expect(parseKaachanConfig(`{ "threshold": {} }`).ok).toBe(false)
    expect(parseKaachanConfig(`{ "thresholds": { "fileMaxLine": 200 } }`).ok).toBe(false)
    expect(parseKaachanConfig(`{ "thresholds": { "fileMaxLines": "200" } }`).ok).toBe(false)
    expect(parseKaachanConfig(`{ "thresholds": { "fileMaxLines": 0 } }`).ok).toBe(false)
    expect(parseKaachanConfig("not json").ok).toBe(false)
    expect(parseKaachanConfig("[]").ok).toBe(false)
  })
})

describe("resolveDomainThresholds", () => {
  it("overrides the defaults", () => {
    expect(resolveDomainThresholds(DEFAULT_DOMAIN_THRESHOLDS, { fileMaxLines: 250 })).toEqual({
      ok: true,
      value: { ...DEFAULT_DOMAIN_THRESHOLDS, fileMaxLines: 250 },
    })
  })

  it("rejects a guideline above its limit", () => {
    expect(resolveDomainThresholds(DEFAULT_DOMAIN_THRESHOLDS, { fileMaxLines: 150 }).ok).toBe(false)
    expect(resolveDomainThresholds(DEFAULT_DOMAIN_THRESHOLDS, { folderHintFiles: 20 }).ok).toBe(false)
  })
})

describe("parseStructureExceptions", () => {
  it("reads folders with normalized paths", () => {
    const result = parseStructureExceptions(
      `{ "folders": { "src\\\\game\\\\": { "maxFiles": 18, "reason": "entry points" }, "./src/ui": { "//": "note", "maxFiles": 20, "reason": "screens" } } }`,
    )
    expect(result).toEqual({
      ok: true,
      value: {
        folders: {
          "src/game": { maxFiles: 18, reason: "entry points" },
          "src/ui": { maxFiles: 20, reason: "screens" },
        },
      },
    })
  })

  it("reads an entry without maxFiles, for the rule to report", () => {
    const result = parseStructureExceptions(`{ "folders": { "src/a": "old format", "src/b": { "reason": "no max" } } }`)
    expect(result).toEqual({
      ok: true,
      value: { folders: { "src/a": { reason: "old format" }, "src/b": { reason: "no max" } } },
    })
  })

  it("allows a note under the \"//\" key", () => {
    expect(parseStructureExceptions(`{ "//": "approved by a human only", "folders": {} }`)).toEqual({ ok: true, value: { folders: {} } })
    expect(parseKaachanConfig(`{ "//": "note" }`).ok).toBe(true)
  })

  it("rejects unknown keys, non-string reasons and invalid maxFiles", () => {
    const parseEntry = (entry: string): boolean => parseStructureExceptions(`{ "folders": { "src/game": ${entry} } }`).ok
    expect(parseEntry(`{ "maxFiles": 18 }`)).toBe(false)
    expect(parseEntry(`{ "maxFiles": "18", "reason": "x" }`)).toBe(false)
    expect(parseEntry(`{ "maxFiles": 0, "reason": "x" }`)).toBe(false)
    expect(parseEntry(`{ "max": 18, "reason": "x" }`)).toBe(false)
    expect(parseStructureExceptions(`{ "files": {} }`).ok).toBe(false)
    expect(parseStructureExceptions(`{ "folders": { "src/game": true } }`).ok).toBe(false)
  })
})
