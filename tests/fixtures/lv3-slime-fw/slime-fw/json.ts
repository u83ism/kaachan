// Allowed: an external package (Hono) and a file inside slime-fw/
import type { Context } from "hono"
import { ok } from "./result.js"
// Not allowed: layer code
import { CreateUserWorkflow } from "../workflow.js"

export const json = (c: Context): unknown => c.json(ok(CreateUserWorkflow))
