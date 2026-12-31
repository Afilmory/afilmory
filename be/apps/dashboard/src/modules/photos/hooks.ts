import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  deletePhotoAssets,
  getPhotoAssetSummary,
  getPhotoSyncStatus,
  getPhotoUsageOverview,
  listPhotoAssets,
  listPhotoSyncConflicts,
  listPhotoSyncRuns,
  resolvePhotoSyncConflict,
  updatePhotoAssetTags,
} from './api'
import type { PhotoAssetListItem, PhotoSyncResolution } from './types'

export const PHOTO_ASSET_SUMMARY_QUERY_KEY = ['photo-assets', 'summary'] as const
export const PHOTO_ASSET_LIST_QUERY_KEY = ['photo-assets', 'list'] as const
export const PHOTO_SYNC_CONFLICTS_QUERY_KEY = ['photo-sync', 'conflicts'] as const
export const PHOTO_SYNC_STATUS_QUERY_KEY = ['photo-sync', 'status'] as const
export const PHOTO_SYNC_RUNS_QUERY_KEY = ['photo-sync', 'runs'] as const
export const PHOTO_USAGE_OVERVIEW_QUERY_KEY = ['photo-usage', 'overview'] as const

export function usePhotoAssetSummaryQuery() {
  return useQuery({
    queryKey: PHOTO_ASSET_SUMMARY_QUERY_KEY,
    queryFn: getPhotoAssetSummary,
  })
}

export function usePhotoSyncStatusQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PHOTO_SYNC_STATUS_QUERY_KEY,
    queryFn: getPhotoSyncStatus,
    enabled: options?.enabled ?? true,
  })
}

export function usePhotoSyncRunsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PHOTO_SYNC_RUNS_QUERY_KEY,
    queryFn: listPhotoSyncRuns,
    enabled: options?.enabled ?? true,
  })
}

export function usePhotoAssetListQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PHOTO_ASSET_LIST_QUERY_KEY,
    queryFn: listPhotoAssets,
    enabled: options?.enabled ?? true,
  })
}

export function usePhotoSyncConflictsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: PHOTO_SYNC_CONFLICTS_QUERY_KEY,
    queryFn: listPhotoSyncConflicts,
    enabled: options?.enabled ?? true,
  })
}

export function usePhotoUsageOverviewQuery(options?: { enabled?: boolean, limit?: number }) {
  return useQuery({
    queryKey: [...PHOTO_USAGE_OVERVIEW_QUERY_KEY, options?.limit] as const,
    queryFn: () => getPhotoUsageOverview({ limit: options?.limit }),
    enabled: options?.enabled ?? true,
  })
}

export function useDeletePhotoAssetsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (variables: { ids: string[], deleteFromStorage?: boolean }) => {
      await deletePhotoAssets(variables.ids, {
        deleteFromStorage: variables.deleteFromStorage,
      })
    },
    onSuccess: (_, variables) => {
      const { ids } = variables
      void queryClient.invalidateQueries({
        queryKey: PHOTO_ASSET_LIST_QUERY_KEY,
      })
      void queryClient.invalidateQueries({
        queryKey: PHOTO_ASSET_SUMMARY_QUERY_KEY,
      })
      // Optimistically remove deleted ids from cache if available
      queryClient.setQueryData<PhotoAssetListItem[] | undefined>(PHOTO_ASSET_LIST_QUERY_KEY, (previous) => {
        if (!previous) {
          return previous
        }
        const idSet = new Set(ids)
        return previous.filter(item => !idSet.has(item.id))
      })
    },
  })
}

export function useResolvePhotoSyncConflictMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (variables: { id: string, strategy: PhotoSyncResolution, dryRun?: boolean }) => {
      return await resolvePhotoSyncConflict(variables.id, {
        strategy: variables.strategy,
        dryRun: variables.dryRun,
      })
    },
    onSuccess: () => {
      // A resolve can delete the photo (prefer-storage on a missing file) or rewrite its manifest.
      void queryClient.invalidateQueries({ queryKey: PHOTO_SYNC_CONFLICTS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_LIST_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_SUMMARY_QUERY_KEY })
    },
  })
}

/** Resolves several conflicts with one strategy, one after another; the failures are returned, not thrown. */
export function useResolvePhotoSyncConflictsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (variables: { ids: readonly string[], strategy: PhotoSyncResolution }) => {
      const resolved: Array<Awaited<ReturnType<typeof resolvePhotoSyncConflict>>> = []
      const failed: Array<{ id: string, error: unknown }> = []
      for (const id of variables.ids) {
        try {
          resolved.push(await resolvePhotoSyncConflict(id, { strategy: variables.strategy }))
        }
        catch (error) {
          failed.push({ id, error })
        }
      }
      return { resolved, failed }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: PHOTO_SYNC_CONFLICTS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_LIST_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_SUMMARY_QUERY_KEY })
    },
  })
}

export function useUpdatePhotoTagsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (variables: { id: string, tags: string[] }) => {
      return await updatePhotoAssetTags(variables.id, variables.tags)
    },
    onSuccess: (asset) => {
      queryClient.setQueryData<PhotoAssetListItem[] | undefined>(PHOTO_ASSET_LIST_QUERY_KEY, (previous) => {
        if (!previous) {
          return previous
        }
        return previous.map(item => (item.id === asset.id ? asset : item))
      })
    },
  })
}
