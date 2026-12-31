import type { AnalysisResult } from "../../types/config.js"
import type { ExceptionInEffect } from "../../types/exceptions.js"

const NOT_DETECTED = "No Slime Architecture level detected"

const levelLabel = (result: AnalysisResult): string =>
  result.level === null ? NOT_DETECTED : `Lv${result.level}`

const missingHeader = (result: AnalysisResult): string =>
  result.nextLevel === null ? "Missing:" : `Missing for Lv${result.nextLevel}:`

export const formatLevel = (result: AnalysisResult): string => {
  const lines: string[] = []
  lines.push(
    result.level === null ? NOT_DETECTED : `Architecture Level: Lv${result.level}`,
  )

  if (result.levelEvidence.length > 0) {
    lines.push("")
    lines.push("Evidence:")
    for (const e of result.levelEvidence) {
      lines.push(`  ✓ ${e}`)
    }
  }

  if (result.missingForNext.length > 0) {
    lines.push("")
    lines.push(missingHeader(result))
    for (const m of result.missingForNext) {
      lines.push(`  • ${m}`)
    }
  }

  return lines.join("\n")
}

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`

/** e.g. `4 exceptions: 2 files, 2 folders. Run with --exceptions to list them`; undefined without exceptions */
const exceptionSummary = (exceptions: readonly ExceptionInEffect[]): string | undefined => {
  if (exceptions.length === 0) return undefined
  const kinds = (["file", "folder"] as const)
    .map((kind) => ({ kind, count: exceptions.filter((e) => e.kind === kind).length }))
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) => plural(count, kind))
  return `${plural(exceptions.length, "exception")}: ${kinds.join(", ")}. Run with --exceptions to list them`
}

export const formatExceptions = ({ exceptions }: AnalysisResult): string =>
  exceptions.length === 0
    ? "No exceptions in effect."
    : [
        `${plural(exceptions.length, "exception")} in effect:`,
        ...exceptions.flatMap((e) => [
          `  ${e.path} (${e.kind}): ${e.size} ${e.kind === "file" ? "lines" : "source files"}, allowed up to ${e.max}`,
          `    ${e.reason}`,
        ]),
      ].join("\n")

export const formatDiagnostics = (result: AnalysisResult): string => {
  const exceptions = exceptionSummary(result.exceptions)
  if (result.diagnostics.length === 0) {
    return `${levelLabel(result)} — No issues found.${exceptions === undefined ? "" : ` (${exceptions})`}`
  }

  const lines: string[] = [levelLabel(result)]
  for (const d of result.diagnostics) {
    const loc = d.location.line != null
      ? `${d.location.filePath}:${d.location.line}`
      : d.location.filePath
    const prefix =
      d.severity === "error" ? "✗" : d.severity === "warning" ? "⚠" : "ℹ"
    lines.push(`${prefix} [${d.ruleId}] ${d.message}`)
    lines.push(`  at ${loc}`)
    for (const detail of d.details ?? []) {
      lines.push(`    ${detail}`)
    }
    if (d.suggestion != null) {
      lines.push(`  → ${d.suggestion}`)
    }
  }

  if (exceptions !== undefined) lines.push("", exceptions)

  return lines.join("\n")
}
