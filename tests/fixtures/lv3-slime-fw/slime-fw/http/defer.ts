// Not allowed even from a subfolder: layer code, type-only imports included
import type { Input } from "../../parse.js"
import { ok } from "../result.js"

export const defer = (input: Input): unknown => ok(input)
