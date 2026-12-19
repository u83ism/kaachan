import { join, sep } from "node:path"
import { FOLDER_NAMES } from "@u83ism/architecture-rules"
import { isInsideDir, loadSourceFile, relativeImports } from "../../analysis/layer-modules.js"
import type { Finding } from "../../types/diagnostic.js"
import type { SourceFileInfo } from "../../types/analysis.js"
import type { Rule, RuleContext } from "../../types/rule.js"

const RULE_IDS = ["slime-fw-imports-layer"] as const
type Id = (typeof RULE_IDS)[number]

const displayPath = (file: SourceFileInfo): string => file.relativePath.split(sep).join("/")

/**
 * slime-fw/ holds stand-ins for Slime FW (json(), Result, withTransaction(), defer()) and may import
 * only its own files and external packages. Any other file under the source root is layer code
 * (route, workflow, store, app/, domains/, shared/, ...), so a relative import that leaves slime-fw/
 * but stays inside the source root is reported. Imports through path aliases are not resolved.
 */
const checkFile = (context: RuleContext, slimeFwDir: string, file: SourceFileInfo): readonly Finding<Id>[] =>
  relativeImports(loadSourceFile(context.morphProject, file.absolutePath), file.absolutePath)
    .filter((i) => isInsideDir(i.resolved, context.snapshot.sourceRoot) && !isInsideDir(i.resolved, slimeFwDir))
    .map((i) => ({
      ruleId: "slime-fw-imports-layer",
      message: `${displayPath(file)} imports "${i.specifier}" — slime-fw/ must not import layer code`,
      location: { filePath: file.absolutePath, line: i.line },
      suggestion:
        "Keep slime-fw/ to stand-ins for Slime FW that depend only on each other and on external packages (Hono, the ORM). Move code that needs the layer into the layer, and let the layer import from slime-fw/.",
    }))

export const slimeFwRule: Rule<Id> = {
  id: "slime-fw",
  ruleIds: RULE_IDS,
  check(context: RuleContext): readonly Finding<Id>[] {
    const slimeFwDir = join(context.snapshot.sourceRoot, FOLDER_NAMES.SLIME_FW)
    return context.snapshot.sourceFiles
      .filter((f) => isInsideDir(f.absolutePath, slimeFwDir))
      .flatMap((f) => checkFile(context, slimeFwDir, f))
  },
}
