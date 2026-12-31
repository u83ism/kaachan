export { analyze } from "./analyzer.js"
export { scanProject } from "./scanner.js"
export { detectLevel } from "../level/detector.js"
export { BUILT_IN_RULES, getRulesForLevel, registerRule, runRules } from "../rules/index.js"
export { isLevelDetected, DEFAULT_DOMAIN_THRESHOLDS } from "../types/index.js"
export { readKaachanConfig, parseKaachanConfig, resolveDomainThresholds, KAACHAN_CONFIG_FILE } from "./kaachan-config.js"
export type { KaachanConfigFile } from "./kaachan-config.js"
export { readStructureExceptions, parseStructureExceptions, STRUCTURE_EXCEPTIONS_FILE } from "./structure-exceptions.js"

export type { ArchitectureLevel, LevelResult } from "../level/types.js"
export type {
  Result,
  Finding,
  Diagnostic,
  Severity,
  DiagnosticLocation,
  ProjectSnapshot,
  SourceFileInfo,
  DomainFolder,
  OrchestrateFolder,
  LayerFiles,
  FatThresholds,
  DomainThresholds,
  ExceptionInEffect,
  FolderException,
  StructureExceptions,
  KaachanConfig,
  AnalysisResult,
  DetectedAnalysisResult,
  FileSize,
  FolderSize,
  StructureSizes,
  RuleContext,
  Rule,
  RuleResult,
} from "../types/index.js"
