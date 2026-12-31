import type { ArchitectureLevel } from "../level/types.js"
import type { Diagnostic } from "./diagnostic.js"
import type { ExceptionInEffect } from "./exceptions.js"

export interface FatThresholds {
  readonly hintLines: number
  readonly hintFunctions: number
  readonly warningLines: number
  readonly errorLogicFolderLines: number
}

/**
 * Thresholds of the domain axis rules (file-size-hint / file-too-large / folder-size-hint / folder-too-many-files).
 * A file or folder is reported when it goes over the value.
 */
export interface DomainThresholds {
  readonly fileHintLines: number
  readonly fileMaxLines: number
  readonly folderHintFiles: number
  readonly folderMaxFiles: number
}

/** The defaults decided in the theory repository (Kaachan設計仕様, 2026-12-17) */
export const DEFAULT_DOMAIN_THRESHOLDS: DomainThresholds = {
  fileHintLines: 200,
  fileMaxLines: 300,
  folderHintFiles: 10,
  folderMaxFiles: 15,
}

export interface KaachanConfig {
  readonly rootDir: string
  readonly disabledRules: readonly string[]
  /** Opt-in catalog rules to report (e.g. `defer-suggestion`); other rules need no enabling */
  readonly enabledRules?: readonly string[]
  readonly thresholds: FatThresholds
  /** Defaults to DEFAULT_DOMAIN_THRESHOLDS */
  readonly domainThresholds?: DomainThresholds
  /**
   * Absolute paths of the files being changed. When given, the guideline hints
   * (file-size-hint / folder-size-hint) are reported only for these files and the folders that directly hold them.
   * Undefined reports the hints everywhere
   */
  readonly changedFiles?: readonly string[] | undefined
  /** The date dated rules (`route-sunset-passed`) compare against, as YYYY-MM-DD. Defaults to the current local date */
  readonly today?: string
}

/** `level` is null when no level was detected; only the domain axis rules run in that case */
export interface AnalysisResult {
  readonly level: ArchitectureLevel | null
  readonly levelEvidence: readonly string[]
  /** The level `missingForNext` is for; null at Lv10 */
  readonly nextLevel: ArchitectureLevel | null
  readonly missingForNext: readonly string[]
  readonly diagnostics: readonly Diagnostic[]
  /** The exceptions that allow a file or folder over its limit right now */
  readonly exceptions: readonly ExceptionInEffect[]
}

export type DetectedAnalysisResult = AnalysisResult & { readonly level: ArchitectureLevel }

export const isLevelDetected = (result: AnalysisResult): result is DetectedAnalysisResult =>
  result.level !== null
