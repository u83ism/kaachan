import { describe, it, expect, afterEach } from "vitest"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { analyze } from "../../src/core/analyzer.js"
import { DEFAULT_DOMAIN_THRESHOLDS } from "../../src/types/config.js"
import type { DomainThresholds, KaachanConfig } from "../../src/types/config.js"
import type { Diagnostic } from "../../src/types/diagnostic.js"
import { isFrom } from "../helpers.js"

const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** A file of exactly n lines */
const lines = (n: number, header?: string): string => {
  const headers = header === undefined ? [] : [header]
  const body = Array.from({ length: n - headers.length }, (_, i) => `export const v${i} = ${i}`)
  return [...headers, ...body].join("\n")
}

const makeProject = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(join(tmpdir(), "kaachan-structure-"))
  tempDirs.push(root)
  for (const [path, content] of Object.entries(files)) {
    const absolutePath = join(root, path)
    mkdirSync(dirname(absolutePath), { recursive: true })
    writeFileSync(absolutePath, content, "utf8")
  }
  return root
}

const manyFiles = (folder: string, count: number, suffix = ".ts"): Record<string, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${folder}/f${i}${suffix}`, "export {}\n"]))

type Options = {
  readonly thresholds?: Partial<DomainThresholds>
  readonly changedFiles?: readonly string[]
}

const run = async (root: string, options: Options = {}): Promise<readonly Diagnostic[]> => {
  const config: KaachanConfig = {
    rootDir: root,
    disabledRules: [],
    thresholds: { hintLines: 300, hintFunctions: 10, warningLines: 500, errorLogicFolderLines: 300 },
    domainThresholds: { ...DEFAULT_DOMAIN_THRESHOLDS, ...options.thresholds },
    changedFiles: options.changedFiles,
  }
  const result = await analyze(config)
  if (!result.ok) throw new Error(result.error)
  return result.value.diagnostics.filter((d) => isFrom(d, "structure-size"))
}

const summary = (root: string, diagnostics: readonly Diagnostic[]): readonly string[] =>
  diagnostics.map(
    (d) => `${d.severity} ${d.ruleId} ${d.location.filePath.slice(root.length + 1).replace(/\\/g, "/")}`,
  )

describe("lines helper", () => {
  it("makes files of the given line count", () => {
    expect(lines(5).split("\n")).toHaveLength(5)
    expect(lines(5, "// header").split("\n")).toHaveLength(5)
  })
})

describe("structure-size — files", () => {
  it("runs without a detected level, with the level-independent severity", async () => {
    const root = makeProject({ "src/big.ts": lines(301), "src/mid.ts": lines(201), "src/small.ts": lines(200) })
    const result = await analyze({
      rootDir: root,
      disabledRules: [],
      thresholds: { hintLines: 300, hintFunctions: 10, warningLines: 500, errorLogicFolderLines: 300 },
    })
    expect(result.ok && result.value.level).toBe(null)
    expect(summary(root, await run(root))).toEqual(["error file-too-large src/big.ts", "hint file-size-hint src/mid.ts"])
  })

  it("uses the configured thresholds", async () => {
    const root = makeProject({ "src/a.ts": lines(201), "src/b.ts": lines(151) })
    const diagnostics = await run(root, { thresholds: { fileHintLines: 150, fileMaxLines: 200 } })
    expect(summary(root, diagnostics)).toEqual(["error file-too-large src/a.ts", "hint file-size-hint src/b.ts"])
    expect(diagnostics[0]?.message).toBe("File has 201 lines (limit 200)")
  })

  it("does not count the newline that ends the file as a line", async () => {
    const root = makeProject({ "src/a.ts": `${lines(300)}\n`, "src/b.ts": `${lines(301)}\n` })
    const diagnostics = await run(root, { changedFiles: [] })
    expect(summary(root, diagnostics)).toEqual(["error file-too-large src/b.ts"])
    expect(diagnostics[0]?.message).toBe("File has 301 lines (limit 300)")
  })

  it("does not count test files", async () => {
    const root = makeProject({ "src/a.test.ts": lines(400), "src/b.spec.tsx": lines(400) })
    expect(await run(root)).toEqual([])
  })

  it("checks .tsx files", async () => {
    const root = makeProject({ "src/view.tsx": lines(301) })
    expect(summary(root, await run(root))).toEqual(["error file-too-large src/view.tsx"])
  })

  it("allows a file over the limit whose leading comment records a reason and a max", async () => {
    const root = makeProject({
      "src/a.ts": lines(400, "// kaachan-allow file-too-large max=400: the event table stays in one place"),
      "src/b.ts": lines(301, "/* kaachan-allow file-too-large max=301: generated table */"),
    })
    expect(await run(root)).toEqual([])
  })

  it("keeps the guideline hint of a file or folder within its limit, exception or not", async () => {
    const root = makeProject({
      "src/a.ts": lines(250, "// kaachan-allow file-too-large max=400: event table"),
      ...manyFiles("src/some", 11),
      "kaachan-exceptions.json": JSON.stringify({ folders: { "src/some": { maxFiles: 20, reason: "commands" } } }),
    })
    expect(summary(root, await run(root))).toEqual(["hint file-size-hint src/a.ts", "hint folder-size-hint src/some"])
  })

  it("reports an allowed file again when it grows past its max", async () => {
    const root = makeProject({ "src/a.ts": lines(401, "// kaachan-allow file-too-large max=400: event table") })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual(["error file-too-large src/a.ts"])
    expect(diagnostics[0]?.details).toEqual([
      "It was allowed up to 400 lines and has grown past that (reason: event table)",
    ])
    expect(diagnostics[0]?.suggestion).toContain("max=401:")
  })

  it("does not allow a file whose comment has no max or an invalid one", async () => {
    const root = makeProject({
      "src/a.ts": lines(400, "// kaachan-allow file-too-large: event table"),
      "src/b.ts": lines(400, "// kaachan-allow file-too-large max=lots: event table"),
    })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual(["error file-too-large src/a.ts", "error file-too-large src/b.ts"])
    expect(diagnostics[0]?.details?.[0]).toContain("has no max")
    expect(diagnostics[1]?.details?.[0]).toContain('"max=lots"')
  })

  it("suggests a max that still allows the file once the comment line is added", async () => {
    const body = lines(400)
    const suggestion = (await run(makeProject({ "src/a.ts": body })))[0]?.suggestion ?? ""
    const comment = /\/\/ kaachan-allow [^<]*/.exec(suggestion)?.[0]
    expect(await run(makeProject({ "src/a.ts": `${comment}event table\n${body}` }))).toEqual([])
  })

  it("does not allow a file whose comment has no reason", async () => {
    const root = makeProject({ "src/a.ts": lines(400, "// kaachan-allow file-too-large:") })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual(["error file-too-large src/a.ts"])
    expect(diagnostics[0]?.details?.[0]).toContain("has no reason")
  })

  it("shows the guideline hint only for files being changed, the limit everywhere", async () => {
    const root = makeProject({ "src/a.ts": lines(250), "src/b.ts": lines(250), "src/c.ts": lines(301) })
    const diagnostics = await run(root, { changedFiles: [join(root, "src/b.ts")] })
    expect(summary(root, diagnostics)).toEqual(["hint file-size-hint src/b.ts", "error file-too-large src/c.ts"])
  })

  it("shows no guideline hint when nothing is being changed", async () => {
    const root = makeProject({ "src/a.ts": lines(250) })
    expect(await run(root, { changedFiles: [] })).toEqual([])
  })

  it("leaves out layer files with their own size check when a level is detected", async () => {
    const root = makeProject({
      "src/route.ts": lines(301),
      "src/workflow.ts": lines(400),
      "src/parse.ts": lines(400),
    })
    expect(summary(root, await run(root))).toEqual(["error file-too-large src/route.ts"])
  })

  it("checks layer files like any file when no level is detected", async () => {
    const root = makeProject({ "src/workflow.ts": lines(301) })
    expect(summary(root, await run(root))).toEqual(["error file-too-large src/workflow.ts"])
  })

  it("skips node_modules, dist and dot folders", async () => {
    const root = makeProject({
      "src/node_modules/x/a.ts": lines(400),
      "src/dist/a.ts": lines(400),
      "src/.cache/a.ts": lines(400),
    })
    expect(await run(root)).toEqual([])
  })
})

describe("structure-size — folders", () => {
  it("reports folders over the guideline and the limit, tests not counted", async () => {
    const root = makeProject({
      ...manyFiles("src/many", 16),
      ...manyFiles("src/some", 11),
      ...manyFiles("src/tested", 10),
      ...manyFiles("src/tested", 10, ".test.ts"),
    })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual([
      "error folder-too-many-files src/many",
      "hint folder-size-hint src/some",
    ])
    expect(diagnostics[0]?.message).toBe("Folder has 16 source files, tests excluded (limit 15)")
  })

  it("allows folders listed with a reason in kaachan-exceptions.json", async () => {
    const root = makeProject({
      ...manyFiles("src/many", 16),
      ...manyFiles("src/empty", 16),
      "kaachan-exceptions.json": JSON.stringify({ folders: { "src/many": { maxFiles: 16, reason: "one entry point per command" }, "src/empty": { maxFiles: 16, reason: " " } } }),
    })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual(["error folder-too-many-files src/empty"])
    expect(diagnostics[0]?.details?.[0]).toContain("has no reason")
  })

  it("reports a folder that grew past its maxFiles, or whose entry has none", async () => {
    const root = makeProject({
      ...manyFiles("src/grown", 17),
      ...manyFiles("src/old", 16),
      "kaachan-exceptions.json": JSON.stringify({
        folders: { "src/grown": { maxFiles: 16, reason: "commands" }, "src/old": "the 0.1.0 format" },
      }),
    })
    const diagnostics = await run(root)
    expect(summary(root, diagnostics)).toEqual([
      "error folder-too-many-files src/grown",
      "error folder-too-many-files src/old",
    ])
    expect(diagnostics[0]?.details).toEqual(["It was allowed up to 16 files and has grown past that (reason: commands)"])
    expect(diagnostics[0]?.suggestion).toContain('"maxFiles": 17')
    expect(diagnostics[1]?.details?.[0]).toContain("has no maxFiles")
  })

  it("shows the folder hint only where a file directly in it is being changed", async () => {
    const root = makeProject({ ...manyFiles("src/a", 11), ...manyFiles("src/b", 11), "src/b/sub/x.ts": "export {}\n" })
    const changedFiles = [join(root, "src/a/f0.ts"), join(root, "src/b/sub/x.ts")]
    expect(summary(root, await run(root, { changedFiles }))).toEqual(["hint folder-size-hint src/a"])
  })

  it("fails the analysis on an invalid kaachan-exceptions.json", async () => {
    const root = makeProject({ "src/a.ts": "export {}\n", "kaachan-exceptions.json": "{ folders: }" })
    const result = await analyze({
      rootDir: root,
      disabledRules: [],
      thresholds: { hintLines: 300, hintFunctions: 10, warningLines: 500, errorLogicFolderLines: 300 },
    })
    expect(result.ok).toBe(false)
  })
})
