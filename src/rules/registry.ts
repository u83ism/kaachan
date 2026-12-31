import type { ArchitectureLevel } from "../level/types.js"
import type { Rule } from "../types/rule.js"
import { severityAt } from "./runner.js"
import { fatWorkflowRule } from "./implementations/workflow/fat-workflow.js"
import { fatParseRule } from "./implementations/parse/fat-parse.js"
import { parseViolationsRule } from "./implementations/parse/parse-violations.js"
import { fatLogicRule } from "./implementations/logic/fat-logic.js"
import { repoNamingRule } from "./implementations/store/repo-naming.js"
import { repoAdvancedRule } from "./implementations/store/repo-advanced.js"
import { logicImportsRule } from "./implementations/logic/logic-imports.js"
import { logicThrowsRule } from "./implementations/logic/logic-throws.js"
import { logicTestsRule } from "./implementations/logic/logic-tests.js"
import { depDirectionRule } from "./implementations/domains/dep-direction.js"
import { appLayerRule } from "./implementations/app/app-layer.js"
import { clientAclRule } from "./implementations/domains/client-acl.js"
import { fatRoutingRule } from "./implementations/route/fat-routing.js"
import { eventsValidationRule } from "./implementations/orchestrate/events-validation.js"
import { crossFolderConcernsRule } from "./implementations/orchestrate/cross-folder-concerns.js"
import { infrastructureBoundaryRule } from "./implementations/ports/infrastructure-boundary.js"
import { cqrsEnforcementRule } from "./implementations/cqrs/cqrs-enforcement.js"
import { routeInlineRule } from "./implementations/route/route-inline.js"
import { workflowThrowsRule } from "./implementations/workflow/workflow-throws.js"
import { slimeConfigHintRule } from "./implementations/domains/slime-config-hint.js"
import { routeNamespaceRule } from "./implementations/route/route-namespace.js"
import { workflowHttpRule } from "./implementations/workflow/workflow-http.js"
import { storeFilterRule } from "./implementations/store/store-filter.js"
import { storeInLoopRule } from "./implementations/store/store-in-loop.js"
import { logicPrefixRule } from "./implementations/logic/logic-prefix.js"
import { folderNamesRule } from "./implementations/domains/folder-names.js"
import { errorCodesRule } from "./implementations/domains/error-codes.js"
import { sharedLayerRule } from "./implementations/app/shared-layer.js"
import { routeSunsetRule } from "./implementations/route/route-sunset.js"
import { tableOwnershipRule } from "./implementations/domains/table-ownership.js"
import { orchestrateBoundaryRule } from "./implementations/orchestrate/orchestrate-boundary.js"
import { transactionsRule } from "./implementations/orchestrate/transactions.js"
import { portsAdaptersRule } from "./implementations/ports/ports-adapters.js"
import { cqrsSidesRule } from "./implementations/cqrs/cqrs-sides.js"
import { domainMergeHintsRule } from "./implementations/domains/domain-merge-hints.js"
import { layerFileNamesRule } from "./implementations/layer-file-names.js"
import { structureSizeRule } from "./implementations/structure-size.js"
import { unusedExceptionRule } from "./implementations/unused-exception.js"
import { slimeFwRule } from "./implementations/slime-fw.js"

export const BUILT_IN_RULES: readonly Rule[] = [
  fatWorkflowRule,
  fatParseRule,
  parseViolationsRule,
  repoNamingRule,
  repoAdvancedRule,
  logicImportsRule,
  logicThrowsRule,
  logicTestsRule,
  depDirectionRule,
  appLayerRule,
  clientAclRule,
  fatLogicRule,
  fatRoutingRule,
  eventsValidationRule,
  crossFolderConcernsRule,
  infrastructureBoundaryRule,
  cqrsEnforcementRule,
  routeInlineRule,
  workflowThrowsRule,
  slimeConfigHintRule,
  routeNamespaceRule,
  workflowHttpRule,
  storeFilterRule,
  storeInLoopRule,
  logicPrefixRule,
  folderNamesRule,
  errorCodesRule,
  sharedLayerRule,
  routeSunsetRule,
  tableOwnershipRule,
  orchestrateBoundaryRule,
  transactionsRule,
  portsAdaptersRule,
  cqrsSidesRule,
  domainMergeHintsRule,
  layerFileNamesRule,
  structureSizeRule,
  unusedExceptionRule,
  slimeFwRule,
]

export const registerRule = (rules: readonly Rule[], rule: Rule): readonly Rule[] => [
  ...rules,
  rule,
]

/** Rule modules with at least one catalog rule active at the level (null: no level detected, domain axis rules only) */
export const getRulesForLevel = (
  rules: readonly Rule[],
  level: ArchitectureLevel | null,
): readonly Rule[] => rules.filter((r) => r.ruleIds.some((id) => severityAt(id, level) !== undefined))
