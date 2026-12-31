import { describe, it, expect } from "vitest"
import { spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve, dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const ROOT_DIR = resolve(__dirname, "../..")
const CLI_PATH = resolve(ROOT_DIR, "src/cli/index.ts")
const FIXTURES_DIR = resolve(ROOT_DIR, "tests/fixtures")

type CliResult = { readonly stdout: string; readonly stderr: string; readonly exitCode: number }

const runCli = (args: readonly string[]): CliResult => {
  const result = spawnSync(process.execPath, ["--import", "tsx/esm", CLI_PATH, ...args], {
    encoding: "utf8",
    cwd: ROOT_DIR,
  })
  return {
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    exitCode: result.status ?? 1,
  }
}

describe("CLI — level detection", () => {
  it("reports that no level was detected and exits 0", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "no-level"), "--level"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("No Slime Architecture level detected")
  })

  it("export:rules exits 1 when no level was detected", () => {
    const { stderr, exitCode } = runCli(["export:rules", resolve(FIXTURES_DIR, "no-level")])
    expect(exitCode).toBe(1)
    expect(stderr).toContain("no Slime Architecture level detected")
  })

  it("detects Lv1 for lv1 fixture", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv1"), "--level"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Architecture Level: Lv1")
    expect(stdout).toContain("route.ts")
  })

  it("detects Lv4 for lv4 fixture", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv4"), "--level"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Architecture Level: Lv4")
  })

  it("detects Lv5 for lv5 fixture", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv5"), "--level"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Architecture Level: Lv5")
  })

  it("detects Lv6 for lv6 fixture", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv6"), "--level"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Architecture Level: Lv6")
  })

  it("shows Missing for next level when not yet reached", () => {
    const { stdout } = runCli([resolve(FIXTURES_DIR, "lv1"), "--level"])
    expect(stdout).toContain("Missing for Lv2")
  })

  it("--level flag exits 0 even when there are rule violations", () => {
    const { exitCode } = runCli([resolve(FIXTURES_DIR, "lv5-violations"), "--level"])
    expect(exitCode).toBe(0)
  })
})

describe("CLI — diagnostic output", () => {
  it("outputs 'No issues found' for a clean project", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv5-with-test")])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("No issues found")
  })

  it("exits 0 when diagnostics are only hints/warnings", () => {
    const { exitCode } = runCli([resolve(FIXTURES_DIR, "lv2-violations")])
    expect(exitCode).toBe(0)
  })

  it("shows hint/warning prefix symbols in output", () => {
    const { stdout } = runCli([resolve(FIXTURES_DIR, "lv2-violations")])
    expect(stdout).toMatch(/[ℹ⚠]/)
  })

  it("exits 1 when there are error-severity diagnostics (lv5-violations)", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv5-violations")])
    expect(exitCode).toBe(1)
    expect(stdout).toContain("✗")
    expect(stdout).toContain("[logic-store-client-import]")
  })

  it("exits 1 when there are error-severity diagnostics (lv6-violations)", () => {
    const { stdout, exitCode } = runCli([resolve(FIXTURES_DIR, "lv6-violations")])
    expect(exitCode).toBe(1)
    expect(stdout).toContain("[domain-undeclared-import]")
  })
})

describe("CLI — exceptions", () => {
  const body = (n: number): string => "export {}\n".repeat(n)

  const withProject = (files: Readonly<Record<string, string>>, check: (root: string) => void): void => {
    const root = mkdtempSync(join(tmpdir(), "kaachan-exceptions-"))
    try {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true })
        writeFileSync(join(root, path), content, "utf8")
      }
      check(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  const allowed: Readonly<Record<string, string>> = {
    "src/table.ts": `// kaachan-allow file-too-large max=350: event table\n${body(310)}`,
    ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`src/game/f${i}.ts`, body(1)])),
    "kaachan-exceptions.json": JSON.stringify({ folders: { "src/game": { maxFiles: 18, reason: "one per command" } } }),
  }

  it("shows the count next to 'No issues found' and lists them with --exceptions", () => {
    withProject(allowed, (root) => {
      const report = runCli([root])
      expect(report.exitCode).toBe(0)
      expect(report.stdout).toContain(
        "No issues found. (2 exceptions: 1 file, 1 folder. Run with --exceptions to list them)",
      )
      const list = runCli([root, "--exceptions"])
      expect(list.exitCode).toBe(0)
      expect(list.stdout.trimEnd().split("\n")).toEqual([
        "2 exceptions in effect:",
        "  src/table.ts (file): 311 lines, allowed up to 350",
        "    event table",
        "  src/game (folder): 16 source files, allowed up to 18",
        "    one per command",
      ])
    })
  })

  it("shows the count next to findings, without the exceptions that allow nothing", () => {
    const grown = `// kaachan-allow file-too-large max=305: event table\n${body(310)}`
    withProject({ ...allowed, "src/grown.ts": grown }, (root) => {
      const { stdout, exitCode } = runCli([root])
      expect(exitCode).toBe(1)
      expect(stdout).toContain("[file-too-large]")
      expect(stdout).toContain("2 exceptions: 1 file, 1 folder.")
    })
  })

  it("says so when no exception is in effect", () => {
    withProject({ "src/a.ts": body(1) }, (root) => {
      expect(runCli([root]).stdout).not.toContain("exception")
      expect(runCli([root, "--exceptions"]).stdout).toContain("No exceptions in effect.")
    })
  })
})

describe("CLI — --disable-rule flag", () => {
  it("suppresses a single catalog rule ID", () => {
    const { stdout } = runCli([
      resolve(FIXTURES_DIR, "lv3-violations"),
      "--disable-rule",
      "parse-db-import",
    ])
    expect(stdout).not.toContain("[parse-db-import]")
    expect(stdout).toContain("[workflow-raw-parse]")
  })

  it("suppresses specified rule and exits 0", () => {
    const { exitCode, stdout } = runCli([
      resolve(FIXTURES_DIR, "lv5-violations"),
      "--disable-rule",
      "logic-imports",
    ])
    expect(exitCode).toBe(0)
    expect(stdout).not.toContain("logic-imports")
  })
})

describe("CLI — --enable-rule flag", () => {
  it("reports an opt-in rule only when it is enabled", () => {
    const fixture = resolve(FIXTURES_DIR, "lv8-orchestrate")
    expect(runCli([fixture]).stdout).not.toContain("[defer-suggestion]")
    expect(runCli([fixture, "--enable-rule", "defer-suggestion"]).stdout).toContain("[defer-suggestion]")
  })
})

describe("CLI — export:rules", () => {
  const copyFixture = (name: string): string => {
    const dir = mkdtempSync(join(tmpdir(), "kaachan-export-"))
    cpSync(resolve(FIXTURES_DIR, name), dir, { recursive: true })
    return dir
  }

  it("writes the shared Lv5 template for every target", () => {
    const dir = copyFixture("lv5-with-test")
    try {
      const { stdout, exitCode } = runCli(["export:rules", dir])
      expect(exitCode).toBe(0)
      expect(stdout).toContain("wrote AGENTS.md")
      const claude = readFileSync(join(dir, "CLAUDE.md"), "utf8")
      expect(claude).toContain("# Slime Architecture Rules — Level 5 (Logic Layer)")
      expect(readFileSync(join(dir, ".cursor/rules/slime.mdc"), "utf8")).toMatch(/^---\n/)
      expect(existsSync(join(dir, ".gemini/styleguide.md"))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("rejects an unknown --target and writes nothing", () => {
    const dir = copyFixture("lv5-with-test")
    try {
      const { stderr, exitCode } = runCli(["export:rules", dir, "--target", "cline"])
      expect(exitCode).toBe(1)
      expect(stderr).toContain('Unknown target "cline"')
      expect(existsSync(join(dir, "CLAUDE.md"))).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("CLI — error handling", () => {
  it("exits 1 and prints error for non-existent directory", () => {
    const { stderr, exitCode } = runCli(["/nonexistent/kaachan-test-path"])
    expect(exitCode).toBe(1)
    expect(stderr).toContain("Error")
  })

  it("shows version with --version flag", () => {
    const { stdout, exitCode } = runCli(["--version"])
    expect(exitCode).toBe(0)
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/)
  })

  it("shows help with --help flag", () => {
    const { stdout, exitCode } = runCli(["--help"])
    expect(exitCode).toBe(0)
    expect(stdout).toContain("kaachan")
    expect(stdout).toContain("--level")
  })
})

describe("CLI — domain axis checks", () => {
  const lines = (n: number): string => Array.from({ length: n }, (_, i) => `export const v${i} = ${i}`).join("\n")

  const withProject = (files: Readonly<Record<string, string>>, body: (dir: string) => void): void => {
    const dir = mkdtempSync(join(tmpdir(), "kaachan-domain-"))
    try {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true })
        writeFileSync(join(dir, path), content, "utf8")
      }
      body(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it("checks a project without a level and exits 1 on the limit", () => {
    withProject({ "src/big.ts": lines(301) }, (dir) => {
      const { stdout, exitCode } = runCli([dir])
      expect(exitCode).toBe(1)
      expect(stdout).toContain("No Slime Architecture level detected")
      expect(stdout).toContain("[file-too-large] File has 301 lines (limit 300)")
    })
  })

  it("reads the thresholds from kaachan.config.json", () => {
    const config = JSON.stringify({ thresholds: { fileHintLines: 150, fileMaxLines: 200 } })
    withProject({ "src/a.ts": lines(201), "kaachan.config.json": config }, (dir) => {
      const { stdout, exitCode } = runCli([dir])
      expect(exitCode).toBe(1)
      expect(stdout).toContain("File has 201 lines (limit 200)")
    })
  })

  it("exits 1 on an invalid kaachan.config.json", () => {
    const config = JSON.stringify({ thresholds: { fileMaxLine: 200 } })
    withProject({ "src/a.ts": "export {}\n", "kaachan.config.json": config }, (dir) => {
      const { stderr, exitCode } = runCli([dir])
      expect(exitCode).toBe(1)
      expect(stderr).toContain('unknown threshold "fileMaxLine"')
    })
  })

  it("shows the guideline hints only for changed files in a git work tree, all with --all-hints", () => {
    withProject({ "src/a.ts": lines(250), "src/b.ts": lines(250) }, (dir) => {
      const git = (...args: readonly string[]): void => {
        spawnSync("git", ["-c", "user.name=kaachan", "-c", "user.email=kaachan@example.invalid", ...args], { cwd: dir })
      }
      git("init", "-q")
      git("add", ".")
      git("commit", "-q", "-m", "init")
      writeFileSync(join(dir, "src/b.ts"), lines(251), "utf8")

      const changedOnly = runCli([dir])
      expect(changedOnly.exitCode).toBe(0)
      expect(changedOnly.stdout).toContain("File has 251 lines")
      expect(changedOnly.stdout).not.toContain("File has 250 lines")

      const all = runCli([dir, "--all-hints"])
      expect(all.stdout).toContain("File has 251 lines")
      expect(all.stdout).toContain("File has 250 lines")
    })
  })
})
