import { createZodDto } from '@tsuki-hono/common'
import { z } from 'zod'

import { ConflictResolutionStrategy } from './data-sync.types'

// Sync always runs against the workspace's configured storage. The request cannot name another
// storage: a sync against the wrong bucket would report every real photo as missing.
export const runDataSyncSchema = z
  .object({
    dryRun: z.boolean().optional().default(false),
  })
  .transform(payload => ({
    ...payload,
    dryRun: payload.dryRun ?? false,
  }))

const conflictResolutionSchema = z.nativeEnum(ConflictResolutionStrategy)

export const resolveConflictSchema = z.object({
  strategy: conflictResolutionSchema,
  dryRun: z.boolean().optional().default(false),
})

export type RunDataSyncInput = z.infer<typeof runDataSyncSchema>
export type ResolveConflictInput = z.infer<typeof resolveConflictSchema>

export class RunDataSyncDto extends createZodDto(runDataSyncSchema) {}

export class ResolveConflictDto extends createZodDto(resolveConflictSchema) {}
