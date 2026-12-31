import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

import type {
  AdminCommentsListResponse,
  ContentReportAction,
  ContentReportItem,
  ListAllCommentsQueryDto,
} from './types'

export const commentsApi = {
  listAll: async (query: ListAllCommentsQueryDto): Promise<AdminCommentsListResponse> => {
    return camelCaseKeys(
      await coreApi('/comments/all', {
        method: 'GET',
        query,
      }),
    )
  },

  delete: async (commentId: string): Promise<{ id: string, deleted: boolean }> => {
    return camelCaseKeys(
      await coreApi(`/comments/${commentId}`, {
        method: 'DELETE',
      }),
    )
  },

  listPendingReports: async (): Promise<{ reports: ContentReportItem[] }> => {
    return camelCaseKeys(
      await coreApi('/content-reports', {
        method: 'GET',
        query: { status: 'pending' },
      }),
    )
  },

  resolveReport: async (input: { reportId: string, action: ContentReportAction }) => {
    return camelCaseKeys<{ id: string, status: ContentReportItem['status'] }>(
      await coreApi(`/content-reports/${input.reportId}/resolve`, {
        method: 'POST',
        body: { action: input.action },
      }),
    )
  },
}
