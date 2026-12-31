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
    expect(findAllowMarker("// kaachan-allow file-too-large max=400: event table\nexport {}", "file-too-large")).toEqual({
      kind: "allowed",
      max: 400,
      reason: "event table",
    })
  })

  it("reads the reason of a block comment without its closing", () => {
    expect(findAllowMarker("/* kaachan-allow file-too-large max=400: event table */\n", "file-too-large")).toEqual({
      kind: "allowed",
      max: 400,
      reason: "event table",
    })
  })

  it("finds the marker on a later line of a header comment", () => {
    const text = "/**\n * The event table.\n * kaachan-allow file-too-large max=400: one table keeps lookups in one place\n */\nexport {}"
    expect(findAllowMarker(text, "file-too-large")).toEqual({
      kind: "allowed",
      max: 400,
      reason: "one table keeps lookups in one place",
    })
  })

  it("tells an empty reason, a missing max and an invalid max apart", () => {
    const kindOf = (comment: string): string => findAllowMarker(comment, "file-too-large").kind
    expect(kindOf("// kaachan-allow file-too-large:   \n")).toBe("no-reason")
    expect(kindOf("// kaachan-allow file-too-large max=400: \n")).toBe("no-reason")
    expect(kindOf("// kaachan-allow file-too-large: event table\n")).toBe("no-max")
    for (const max of ["max=0", "max=", "max=4.5", "max=many", "maximum=400", "max=400 lines"]) {
      expect(kindOf(`// kaachan-allow file-too-large ${max}: event table\n`)).toBe("invalid-max")
    }
  })

  it("keeps colons in the reason and does not match a longer rule ID", () => {
    expect(findAllowMarker("// kaachan-allow file-too-large: note max=9: x\n", "file-too-large").kind).toBe("no-max")
    expect(findAllowMarker("// kaachan-allow file-too-large max=9: a: b\n", "file-too-large")).toMatchObject({ reason: "a: b" })
    expect(findAllowMarker("// kaachan-allow file-too-large-x max=9: a\n", "file-too-large").kind).toBe("none")
  })

  it("ignores markers after the first statement and markers of other rules", () => {
    expect(findAllowMarker("export {}\n// kaachan-allow file-too-large: late\n", "file-too-large")).toEqual({ kind: "none" })
    expect(findAllowMarker("// kaachan-allow other-rule: x\n", "file-too-large")).toEqual({ kind: "none" })
  })
})
