import { describe, it, expect } from "vitest"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { dirname } from "node:path"
import { analyze } from "../../src/core/analyzer.js"
import type { KaachanConfig } from "../../src/types/config.js"
import type { Diagnostic } from "../../src/types/diagnostic.js"
import { isFrom } from "../helpers.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const fixturesDir = join(__dirname, "../fixtures")

const makeConfig = (rootDir: string): KaachanConfig => ({
  rootDir,
  disabledRules: [],
  thresholds: {
    hintLines: 300,
    hintFunctions: 10,
    warningLines: 500,
    errorLogicFolderLines: 300,
  },
  today: "2026-12-19",
})

const diagnosticsOf = async (fixture: string): Promise<readonly Diagnostic[]> => {
  const result = await analyze(makeConfig(join(fixturesDir, fixture)))
  if (!result.ok) throw new Error(result.error)
  return result.value.diagnostics
}

describe("slime-fw rule", () => {
  it("warns at slime-fw/ files that import layer code, from subfolders and type-only imports too", async () => {
    const diags = (await diagnosticsOf("lv3-slime-fw")).filter((d) => isFrom(d, "slime-fw"))
    expect(diags.map((d) => d.message).sort()).toEqual([
      'slime-fw/http/defer.ts imports "../../parse.js" — slime-fw/ must not import layer code',
      'slime-fw/json.ts imports "../workflow.js" — slime-fw/ must not import layer code',
    ])
    expect(diags.every((d) => d.severity === "warning")).toBe(true)
  })

  it("does not report imports inside slime-fw/ or of external packages (Hono, the ORM)", async () => {
    const diags = (await diagnosticsOf("lv3-slime-fw")).filter((d) => isFrom(d, "slime-fw"))
    expect(diags.some((d) => d.location.filePath.endsWith("transaction.ts"))).toBe(false)
    expect(diags.some((d) => d.message.includes("result.js"))).toBe(false)
  })

  it("does not treat slime-fw/ files as layer files with unknown names", async () => {
    const diags = await diagnosticsOf("lv3-slime-fw")
    expect(diags.filter((d) => isFrom(d, "layer-file-names"))).toEqual([])
  })
})
