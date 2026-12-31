import { createZodSchemaDto } from '@tsuki-hono/common'
import { z } from 'zod'

export const CONTENT_REPORT_STATUSES = ['pending', 'reviewed', 'dismissed', 'actioned'] as const

export const ListContentReportsQuerySchema = z.object({
  status: z.enum(CONTENT_REPORT_STATUSES).default('pending'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

export class ListContentReportsQueryDto extends createZodSchemaDto(ListContentReportsQuerySchema) {}

export const CONTENT_REPORT_ACTIONS = ['dismiss', 'delete-comment'] as const

export type ContentReportAction = (typeof CONTENT_REPORT_ACTIONS)[number]

export const ResolveContentReportSchema = z.object({
  action: z.enum(CONTENT_REPORT_ACTIONS),
})

export class ResolveContentReportDto extends createZodSchemaDto(ResolveContentReportSchema) {}
