// Allowed: the ORM
import { drizzle } from "drizzle-orm/node-postgres"

export const withTransaction = <T>(fn: () => Promise<T>): Promise<T> => fn()
export const db = drizzle
