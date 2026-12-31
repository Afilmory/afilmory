import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { getRequestErrorMessage } from '~/lib/errors'
import { queryClient } from '~/lib/query-client'

import { runPhotoSync } from '../../api'
import {
  PHOTO_ASSET_LIST_QUERY_KEY,
  PHOTO_ASSET_SUMMARY_QUERY_KEY,
  PHOTO_SYNC_CONFLICTS_QUERY_KEY,
  PHOTO_SYNC_RUNS_QUERY_KEY,
  PHOTO_SYNC_STATUS_QUERY_KEY,
} from '../../hooks'
import { markPhotosNew } from '../../new-photos'
import type {
  PhotoSyncProgressEvent,
  PhotoSyncProgressStage,
  PhotoSyncResult,
  PhotoSyncResultSummary,
} from '../../types'
import type { UploadQuotaReason } from '../library/photo-upload/upload-tray-state'
import { readQuotaReason } from '../library/photo-upload/upload-tray-state'

export type ImportFailure = { message: string, quotaReason: UploadQuotaReason | null }

export type ImportPreviewState
  = | { status: 'idle' }
    | { status: 'running' }
    | { status: 'ready', result: PhotoSyncResult }
    | { status: 'failed', failure: ImportFailure }

export type ImportRunState = {
  phase: 'running' | 'done' | 'failed'
  processed: number
  total: number
  summary: PhotoSyncResultSummary | null
  failure: ImportFailure | null
  collapsed: boolean
}

type ImportStore = {
  preview: ImportPreviewState
  run: ImportRunState | null
}

/** Storage import (dry-run preview and live run) kept outside the sheet, so the run continues in the tray. */
const importStore = createStore<ImportStore>(() => ({ preview: { status: 'idle' }, run: null }))

function failureOf(error: unknown): ImportFailure {
  return { message: getRequestErrorMessage(error), quotaReason: readQuotaReason(error) }
}

export function isImportBusy(): boolean {
  const { preview, run } = importStore.getState()
  return preview.status === 'running' || run?.phase === 'running'
}

export async function runImportPreview(): Promise<void> {
  if (isImportBusy()) {
    return
  }
  importStore.setState({ preview: { status: 'running' } })
  try {
    const result = await runPhotoSync({ dryRun: true })
    importStore.setState({ preview: { status: 'ready', result } })
  }
  catch (error) {
    importStore.setState({ preview: { status: 'failed', failure: failureOf(error) } })
  }
  finally {
    void queryClient.invalidateQueries({ queryKey: PHOTO_SYNC_RUNS_QUERY_KEY })
  }
}

function patchRun(patch: Partial<ImportRunState>) {
  importStore.setState(state => (state.run ? { run: { ...state.run, ...patch } } : state))
}

export async function startImport(): Promise<void> {
  if (isImportBusy()) {
    return
  }
  const stageProgress = new Map<PhotoSyncProgressStage, number>()
  const progressed = () => Array.from(stageProgress.values()).reduce((sum, value) => sum + value, 0)
  importStore.setState({
    run: { phase: 'running', processed: 0, total: 0, summary: null, failure: null, collapsed: false },
  })

  const onEvent = (event: PhotoSyncProgressEvent) => {
    switch (event.type) {
      case 'start': {
        const total = Object.values(event.payload.totals).reduce((sum, value) => sum + (value ?? 0), 0)
        patchRun({ total, processed: 0 })
        return
      }
      case 'stage': {
        if (event.payload.status === 'complete') {
          stageProgress.set(event.payload.stage, event.payload.processed)
          patchRun({ processed: progressed() })
        }
        return
      }
      case 'action': {
        stageProgress.set(event.payload.stage, event.payload.index)
        patchRun({ processed: progressed() })
      }
    }
  }

  try {
    const result = await runPhotoSync({ dryRun: false }, { onEvent })
    markPhotosNew(
      result.actions
        .filter(action => action.type === 'insert' && action.applied && action.photoId)
        .map(action => action.photoId as string),
    )
    patchRun({ phase: 'done', summary: result.summary })
    // The preview described the storage before this run.
    importStore.setState({ preview: { status: 'idle' } })
  }
  catch (error) {
    patchRun({ phase: 'failed', failure: failureOf(error) })
  }
  finally {
    for (const queryKey of [
      PHOTO_ASSET_LIST_QUERY_KEY,
      PHOTO_ASSET_SUMMARY_QUERY_KEY,
      PHOTO_SYNC_CONFLICTS_QUERY_KEY,
      PHOTO_SYNC_RUNS_QUERY_KEY,
      PHOTO_SYNC_STATUS_QUERY_KEY,
    ]) {
      void queryClient.invalidateQueries({ queryKey })
    }
  }
}

export function dismissImportRun() {
  if (importStore.getState().run?.phase === 'running') {
    return
  }
  importStore.setState({ run: null })
}

export function toggleImportTrayCollapsed() {
  patchRun({ collapsed: !importStore.getState().run?.collapsed })
}

export function useImportPreview(): ImportPreviewState {
  return useStore(importStore, state => state.preview)
}

export function useImportRun(): ImportRunState | null {
  return useStore(importStore, state => state.run)
}
