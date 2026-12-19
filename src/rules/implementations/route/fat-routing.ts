import { join, resolve, dirname, basename } from "node:path"
import { existsSync } from "node:fs"
import { Node, SyntaxKind } from "ts-morph"
import type { StringLiteral } from "ts-morph"
import { measureFile } from "../../../analysis/line-counter.js"
import type { Finding } from "../../../types/diagnostic.js"
import type { Rule, RuleContext } from "../../../types/rule.js"

const RULE_IDS = [
  "app-route-size",
  "app-route-defines-routes",
  "route-dead-target",
  "workflow-unreachable",
  "domain-missing-routes",
] as const
type Id = (typeof RULE_IDS)[number]

const normalizeSep = (p: string): string => p.replace(/\\/g, "/")

const stripExtension = (p: string): string => p.replace(/\.(ts|js)$/, "")

const isUrlPath = (s: string): boolean => /^\//.test(s)

/** Route files: the flat or app/ `route.ts` and each domain's `routes.ts` */
const ROUTE_FILE_NAMES: ReadonlySet<string> = new Set(["route.ts", "routes.ts"])

const isRouteFile = (p: string): boolean => ROUTE_FILE_NAMES.has(basename(p))

const API_PREFIX = "/api"

/** Calls that open a path group: Hono's `basePath('/api')` / `route('/api', ...)`, `group({ prefix: '/api' }, ...)` */
const GROUP_CALL_NAMES: ReadonlySet<string> = new Set(["basePath", "route", "group"])

const opensGroup = (node: Node | undefined): boolean => {
  if (!Node.isCallExpression(node)) return false
  const callee = node.getExpression()
  return Node.isPropertyAccessExpression(callee) && GROUP_CALL_NAMES.has(callee.getName())
}

/**
 * The `/api` namespace stays in app/route.ts by design (the routing policy), so a literal that
 * opens it is not a route definition: an argument of a group call, or `{ prefix: '/api' }`
 */
const isApiNamespace = (literal: StringLiteral): boolean => {
  if (literal.getLiteralValue() !== API_PREFIX) return false
  const parent = literal.getParent()
  if (Node.isPropertyAssignment(parent)) {
    return parent.getName() === "prefix" && opensGroup(parent.getParent()?.getParent())
  }
  return opensGroup(parent)
}

/** Calls that mount a router under a path: Hono's `route('/', userRoutes)`, Express's `use('/', userRouter)` */
const MOUNT_CALL_NAMES: ReadonlySet<string> = new Set(["route", "use"])

/**
 * The routing policy mounts domain routes at `/` and keeps every domain URL in the domain's routes.ts,
 * so the `/` passed as the first argument of a mount call is not a route definition.
 * A parent-side mount path such as `route('/users', userRoutes)` is still reported
 */
const isRootMount = (literal: StringLiteral): boolean => {
  if (literal.getLiteralValue() !== "/") return false
  const call = literal.getParent()
  if (!Node.isCallExpression(call) || call.getArguments()[0] !== literal) return false
  const callee = call.getExpression()
  return Node.isPropertyAccessExpression(callee) && MOUNT_CALL_NAMES.has(callee.getName())
}

const collectImportedPaths = (
  context: RuleContext,
  routeFiles: readonly string[],
): ReadonlySet<string> => {
  const importedPaths = new Set<string>()
  for (const routeFilePath of routeFiles) {
    const sf =
      context.morphProject.getSourceFile(routeFilePath) ??
      context.morphProject.addSourceFileAtPath(routeFilePath)
    for (const importDecl of sf.getImportDeclarations()) {
      const specifier = importDecl.getModuleSpecifierValue()
      if (!specifier.startsWith(".")) continue
      const resolvedBase = normalizeSep(
        stripExtension(resolve(dirname(routeFilePath), specifier)),
      )
      importedPaths.add(resolvedBase)
    }
  }
  return importedPaths
}

export const fatRoutingRule: Rule<Id> = {
  id: "fat-routing",
  ruleIds: RULE_IDS,
  check(context: RuleContext): readonly Finding<Id>[] {
    if (!context.snapshot.hasAppFolder) return []

    const appRouteFile = join(context.snapshot.sourceRoot, "app", "route.ts")
    if (!existsSync(appRouteFile)) return []

    const diagnostics: Finding<Id>[] = []
    const thresholds = context.config.thresholds

    // Check 1: app/route.ts size
    const metrics = measureFile(context.morphProject, appRouteFile)
    if (metrics.ok) {
      const { lineCount } = metrics.value
      if (lineCount > thresholds.warningLines) {
        diagnostics.push({
          ruleId: "app-route-size",
          message: `app/route.ts is too large (${lineCount} lines) — consider splitting by domain`,
          location: { filePath: appRouteFile },
          suggestion: "Move route definitions to domains/*/routes.ts files.",
        })
      }
    }

    const routeSourceFile =
      context.morphProject.getSourceFile(appRouteFile) ??
      context.morphProject.addSourceFileAtPath(appRouteFile)

    // Check 2: URL string literals in app/route.ts (route definitions that should live in domains)
    const urlLiterals = routeSourceFile
      .getDescendantsOfKind(SyntaxKind.StringLiteral)
      .filter((node) => isUrlPath(node.getLiteralValue()) && !isApiNamespace(node) && !isRootMount(node))
    if (urlLiterals.length > 0) {
      diagnostics.push({
        ruleId: "app-route-defines-routes",
        message: `app/route.ts defines routes directly — at Lv6, move to domains/*/routes.ts`,
        location: { filePath: appRouteFile },
        details: urlLiterals.map((n) => n.getLiteralValue()),
        suggestion: "Extract route definitions into domain-specific route.ts files.",
      })
    }

    // Check 3: Dead imports in app/route.ts (imports pointing to non-existent files)
    for (const importDecl of routeSourceFile.getImportDeclarations()) {
      const specifier = importDecl.getModuleSpecifierValue()
      if (!specifier.startsWith(".")) continue
      const resolvedBase = stripExtension(resolve(dirname(appRouteFile), specifier))
      if (!existsSync(resolvedBase + ".ts") && !existsSync(resolvedBase)) {
        diagnostics.push({
          ruleId: "route-dead-target",
          message: `app/route.ts imports from a path that does not exist: "${specifier}"`,
          location: { filePath: appRouteFile },
          suggestion: "Remove or fix the import specifier.",
        })
      }
    }

    // Check 4: Unreachable domain workflow candidates
    const allRouteFiles = context.snapshot.sourceFiles
      .map((f) => f.absolutePath)
      .filter(isRouteFile)

    const importedPaths = collectImportedPaths(context, allRouteFiles)

    for (const domain of context.snapshot.domainFolders) {
      const workflowPath = join(domain.absolutePath, "workflow.ts")
      if (!existsSync(workflowPath)) continue

      const normalizedWorkflow = normalizeSep(stripExtension(workflowPath))
      if (!importedPaths.has(normalizedWorkflow)) {
        diagnostics.push({
          ruleId: "workflow-unreachable",
          message: `domains/${domain.name}/workflow.ts is not imported by any route file — may be unreachable`,
          location: { filePath: workflowPath },
          suggestion: "Verify this workflow is reachable via a route or remove if unused.",
        })
      }
    }

    // Check 5: Domain co-location — domains with workflow.ts but missing routes.ts
    for (const domain of context.snapshot.domainFolders) {
      const workflowPath = join(domain.absolutePath, "workflow.ts")
      if (!existsSync(workflowPath)) continue

      const routesPath = join(domain.absolutePath, "routes.ts")
      if (!existsSync(routesPath)) {
        diagnostics.push({
          ruleId: "domain-missing-routes",
          message: `domains/${domain.name}/ is missing routes.ts — consider co-locating route definitions at Lv6+`,
          location: { filePath: domain.absolutePath },
          suggestion: "Create routes.ts in the domain folder and import it from app/route.ts.",
        })
      }
    }

    return diagnostics
  },
}
