import { describe, it, expect } from "vitest"
import { findAllowMarker, leadingComments } from "../../src/analysis/allow-comment.js"

describe("leadingComments", () => {
  it("collects line and block comments before the first statement", () => {
    const text = "#!/usr/bin/env node\n// one\n/* two\n * more */\n\nimport x from 'x'\n// after"
    expect(leadingComments(text)).toEqual(["// one", "/* two\n * more */"])
  })

  it("returns nothing when the file starts with code", () => {
    expect(leadingComments("export const a = 1 // kaachan-allow file-too-large: x")).toEqual([])
  })
})

describe("findAllowMarker", () => {
  it("reads the reason of a line comment", () => {
    expect(findAllowMarker("// kaachan-allow file-too-large: event table\nexport {}", "file-too-large")).toEqual({
      kind: "reason",
      reason: "event table",
    })
  })

  it("reads the reason of a block comment without its closing", () => {
    expect(findAllowMarker("/* kaachan-allow file-too-large: event table */\n", "file-too-large")).toEqual({
      kind: "reason",
      reason: "event table",
    })
  })

  it("finds the marker on a later line of a header comment", () => {
    const text = "/**\n * The event table.\n * kaachan-allow file-too-large: one table keeps lookups in one place\n */\nexport {}"
    expect(findAllowMarker(text, "file-too-large")).toEqual({
      kind: "reason",
      reason: "one table keeps lookups in one place",
    })
  })

  it("treats an empty reason as no exception", () => {
    expect(findAllowMarker("// kaachan-allow file-too-large:   \n", "file-too-large")).toEqual({ kind: "empty" })
  })

  it("ignores markers after the first statement and markers of other rules", () => {
    expect(findAllowMarker("export {}\n// kaachan-allow file-too-large: late\n", "file-too-large")).toEqual({ kind: "none" })
    expect(findAllowMarker("// kaachan-allow other-rule: x\n", "file-too-large")).toEqual({ kind: "none" })
  })
})
