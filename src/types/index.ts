export type Result<T, E = string> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E }

export type { Severity, DiagnosticLocation, Finding, Diagnostic } from "./diagnostic.js"
export type {
  SourceFileInfo,
  DomainFolder,
  OrchestrateFolder,
  LayerFiles,
  ProjectSnapshot,
  SlimeConfig,
} from "./analysis.js"
export type {
  FatThresholds,
  DomainThresholds,
  KaachanConfig,
  AnalysisResult,
  DetectedAnalysisResult,
} from "./config.js"
export { isLevelDetected, DEFAULT_DOMAIN_THRESHOLDS } from "./config.js"
export type { ExceptionInEffect, FolderException, StructureExceptions } from "./exceptions.js"
export type { FileSize, FolderSize, StructureSizes } from "./structure.js"
export type { RuleContext, Rule, RuleResult } from "./rule.js"
