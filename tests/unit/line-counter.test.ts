import { describe, it, expect } from "vitest"
import { Project } from "ts-morph"
import { countLines, measureFile } from "../../src/analysis/line-counter.js"

describe("countLines", () => {
  it("counts the same lines with and without a newline at the end", () => {
    expect(countLines("a\nb")).toBe(2)
    expect(countLines("a\nb\n")).toBe(2)
    expect(countLines("a\r\nb\r\n")).toBe(2)
  })

  it("leaves out only one newline, so blank lines at the end are counted", () => {
    expect(countLines("a\nb\n\n")).toBe(3)
  })
})

describe("measureFile", () => {
  it("counts lines the same way", () => {
    const project = new Project({ useInMemoryFileSystem: true })
    project.createSourceFile("/a.ts", "export const a = 1\nexport const b = 2\n")
    const result = measureFile(project, "/a.ts")
    expect(result.ok && result.value.lineCount).toBe(2)
  })
})
