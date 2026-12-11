export { createPrismaClient, getPrisma } from './client';
export * from './generated/prisma/client';
export * as adminRepo from './repositories/admin';
export { DuplicateRuleError } from './repositories/admin';
