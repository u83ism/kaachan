/**
 * Exceptions recorded in a file's leading comments: `// kaachan-allow <rule-id> max=<lines>: <reason>`.
 * The reason and the max are human-approved by contract; a marker without either does not allow anything.
 */
export type AllowMarker =
  | { readonly kind: "none" }
  | { readonly kind: "no-reason" }
  | { readonly kind: "no-max" }
  | { readonly kind: "invalid-max"; readonly text: string }
  | { readonly kind: "allowed"; readonly max: number; readonly reason: string }

const LINE_COMMENT = /^\/\/[^\n]*/
const BLOCK_COMMENT = /^\/\*[\s\S]*?\*\//
const SHEBANG = /^#![^\n]*/
const WHITESPACE = /^\s+/

/** The comments before the first statement (a shebang and a BOM are skipped) */
export const leadingComments = (text: string): readonly string[] => {
  const step = (rest: string, comments: readonly string[]): readonly string[] => {
    const space = WHITESPACE.exec(rest) ?? SHEBANG.exec(rest)
    if (space !== null) return step(rest.slice(space[0].length), comments)
    const comment = LINE_COMMENT.exec(rest) ?? BLOCK_COMMENT.exec(rest)
    return comment === null ? comments : step(rest.slice(comment[0].length), [...comments, comment[0]])
  }
  return step(text.replace(/^﻿/, ""), [])
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** `/* reason *\/` and ` * reason` lines lose their comment syntax */
const cleanReason = (raw: string): string => raw.replace(/\*\/\s*$/, "").trim()

const MAX = /^max=([1-9]\d*)$/

const toMarker = (parameters: string, reason: string): AllowMarker => {
  if (reason === "") return { kind: "no-reason" }
  if (parameters === "") return { kind: "no-max" }
  const max = MAX.exec(parameters)?.[1]
  return max === undefined
    ? { kind: "invalid-max", text: parameters }
    : { kind: "allowed", max: Number(max), reason }
}

/** The `kaachan-allow <ruleId> max=<lines>:` marker in the file's leading comments */
export const findAllowMarker = (text: string, ruleId: string): AllowMarker => {
  const pattern = new RegExp(`kaachan-allow\\s+${escapeRegExp(ruleId)}(|[ \\t][^:\\n]*):([^\\n]*)`)
  const match = leadingComments(text)
    .map((c) => pattern.exec(c))
    .find((m): m is RegExpExecArray => m !== null)
  if (match === undefined) return { kind: "none" }
  return toMarker((match[1] ?? "").trim(), cleanReason(match[2] ?? ""))
}
