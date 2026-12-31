import { describe, it, expect, afterEach } from "vitest"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import type { Project } from "ts-morph"
import { measureStructure } from "../../src/analysis/structure-sizes.js"
import { scanProject } from "../../src/core/scanner.js"
import { detectLevel } from "../../src/level/detector.js"
import { unusedExceptionRule } from "../../src/rules/implementations/unused-exception.js"
import type { StructureExceptions } from "../../src/types/exceptions.js"

const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const ALLOW = "// kaachan-allow file-too-large max=400: event table\n"

/** An allow comment and a body, n lines in all */
const allowed = (n: number, comment = ALLOW): string => comment + "export {}\n".repeat(n - 1)

const manyFiles = (folder: string, count: number): Record<string, string> =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${folder}/f${i}.ts`, "export {}\n"]))

/** Runs the module itself, so the result does not depend on the severity in the catalog */
const messages = async (
  files: Readonly<Record<string, string>>,
  folders: StructureExceptions["folders"] = {},
): Promise<readonly string[]> => {
  const rootDir = mkdtempSync(join(tmpdir(), "kaachan-unused-"))
  tempDirs.push(rootDir)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(rootDir, path)), { recursive: true })
    writeFileSync(join(rootDir, path), content, "utf8")
  }
  const scan = scanProject(rootDir)
  if (!scan.ok) throw new Error(scan.error)
  const { level } = detectLevel(scan.value)
  const findings = await unusedExceptionRule.check({
    rootDir,
    level,
    snapshot: scan.value,
    slimeConfig: { kind: "missing" },
    structureExceptions: { folders },
    structureSizes: measureStructure(rootDir, scan.value, level),
    config: {
      rootDir,
      disabledRules: [],
      thresholds: { hintLines: 300, hintFunctions: 10, warningLines: 500, errorLogicFolderLines: 300 },
    },
    morphProject: {} as Project,
    today: "2026-12-31",
  })
  return findings.map((f) => `${f.location.filePath.slice(rootDir.length + 1).replace(/\\/g, "/")}: ${f.message}`)
}

describe("unused-exception — files", () => {
  it("reports a comment in a file within the limit, over the guideline or not", async () => {
    expect(await messages({ "src/a.ts": allowed(6), "src/b.ts": allowed(300) })).toEqual([
      "src/a.ts: The kaachan-allow comment is not needed: the file has 6 lines (limit 300)",
      "src/b.ts: The kaachan-allow comment is not needed: the file has 300 lines (limit 300)",
    ])
  })

  it("reports a comment without a reason or a max as well", async () => {
    const comments = ["// kaachan-allow file-too-large:\n", "// kaachan-allow file-too-large: old format\n"]
    expect(await messages({ "src/a.ts": allowed(6, comments[0]), "src/b.ts": allowed(6, comments[1]) })).toHaveLength(2)
  })

  it("leaves files over the limit to file-too-large, allowed or grown past the max", async () => {
    expect(await messages({ "src/a.ts": allowed(301), "src/b.ts": allowed(401) })).toEqual([])
  })

  it("reports a comment in a file that file-too-large does not check", async () => {
    const result = await messages({
      "src/route.ts": "export {}\n",
      "src/workflow.ts": allowed(301),
      "src/middleware.ts": "export {}\n",
      "src/a.test.ts": allowed(301),
    })
    expect(result).toHaveLength(2)
    expect(result.find((m) => m.startsWith("src/a.test.ts"))).toContain("does not check test files")
    expect(result.find((m) => m.startsWith("src/workflow.ts"))).toContain("its own size check")
  })
})

describe("unused-exception — folders", () => {
  const exception = { maxFiles: 20, reason: "one per command" }

  it("reports entries for a missing folder, an unchecked folder and a folder within the limit", async () => {
    const result = await messages(
      { ...manyFiles("src/small", 15), "scripts/x.ts": "export {}\n" },
      { "src/gone": exception, scripts: exception, "src/small": exception },
    )
    expect(result).toEqual([
      'kaachan-exceptions.json: The entry for "src/gone" is not needed: the folder does not exist',
      'kaachan-exceptions.json: The entry for "scripts" is not needed: it is not a source folder Kaachan checks',
      'kaachan-exceptions.json: The entry for "src/small" is not needed: the folder has 15 source files, tests excluded (limit 15)',
    ])
  })

  it("leaves folders over the limit to folder-too-many-files", async () => {
    const files = { ...manyFiles("src/used", 16), ...manyFiles("src/grown", 21) }
    expect(await messages(files, { "src/used": exception, "src/grown": exception })).toEqual([])
  })
})
