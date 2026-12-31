import type { Project } from "ts-morph"
import type { ArchitectureLevel } from "../level/types.js"
import type { Finding } from "./diagnostic.js"
import type { ProjectSnapshot, SlimeConfig } from "./analysis.js"
import type { KaachanConfig } from "./config.js"
import type { StructureExceptions } from "./exceptions.js"
import type { StructureSizes } from "./structure.js"

export interface RuleContext {
  readonly rootDir: string
  /** null when no level was detected: only modules of domain axis rules run then */
  readonly level: ArchitectureLevel | null
  readonly snapshot: ProjectSnapshot
  readonly slimeConfig: SlimeConfig
  readonly structureExceptions: StructureExceptions
  readonly structureSizes: StructureSizes
  readonly config: KaachanConfig
  readonly morphProject: Project
  /** YYYY-MM-DD */
  readonly today: string
}

/**
 * A rule module: one detection unit that reports one or more RULE_CATALOG rules.
 * The module runs when at least one of its `ruleIds` is active at the current level
 * (with no level detected, when one of them is a domain axis rule).
 */
export interface Rule<Id extends string = string> {
  /** Module identifier (also accepted by --disable-rule to skip the whole module) */
  readonly id: string
  /** RULE_CATALOG rule IDs this module reports */
  readonly ruleIds: readonly Id[]
  check(context: RuleContext): Promise<readonly Finding<Id>[]> | readonly Finding<Id>[]
}

export type RuleResult = readonly Finding[]
