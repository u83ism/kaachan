// slime-fw/ stands in for Slime FW and may use the ORM
import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

export const withTransaction = <T>(fn: () => Promise<T>): Promise<T> => prisma.$transaction(fn)
