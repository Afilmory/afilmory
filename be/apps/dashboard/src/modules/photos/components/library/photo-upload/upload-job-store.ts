import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

import { getRequestErrorMessage } from '~/lib/errors'
import { queryClient } from '~/lib/query-client'

import { uploadPhotoAssets } from '../../../api'
import { PHOTO_ASSET_LIST_QUERY_KEY, PHOTO_ASSET_SUMMARY_QUERY_KEY } from '../../../hooks'
import { markPhotosNew } from '../../../new-photos'
import type { PhotoSyncProgressEvent } from '../../../types'
import type { InsertedPhoto, SkippedUploadFile, UploadJobState } from './upload-tray-state'
import { readQuotaReason } from './upload-tray-state'

// Large batches on slow networks: 10 minutes per request.
const UPLOAD_REQUEST_TIMEOUT_MS = 600_000

export type UploadJobInput = {
  files: File[]
  skipped: SkippedUploadFile[]
  directory: string | null
  /** Plan name and per-file limit at the time of the upload, for the skip reasons. */
  planName: string | null
  maxUploadSizeMb: number | null
}

export type UploadJob = UploadJobState & {
  id: number
  input: UploadJobInput
  collapsed: boolean
}

type UploadJobStore = { job: UploadJob | null }

/** The one upload running in the background: it outlives the Review modal and route changes (spec D8). */
const uploadJobStore = createStore<UploadJobStore>(() => ({ job: null }))

let sequence = 0
let controller: AbortController | null = null

function patchJob(id: number, patch: Partial<UploadJob> | ((job: UploadJob) => Partial<UploadJob>)) {
  uploadJobStore.setState((state) => {
    if (!state.job || state.job.id !== id) {
      return state
    }
    const next = typeof patch === 'function' ? patch(state.job) : patch
    return { job: { ...state.job, ...next } }
  })
}

function handleServerEvent(id: number, event: PhotoSyncProgressEvent) {
  switch (event.type) {
    case 'start': {
      patchJob(id, { phase: 'processing', processed: 0, processTotal: event.payload.totals['missing-in-db'] ?? 0 })
      return
    }
    case 'action': {
      const { stage, index, total, action } = event.payload
      if (stage !== 'missing-in-db') {
        return
      }
      patchJob(id, (job) => {
        const inserted: InsertedPhoto[]
          = action.type === 'insert' && action.photoId
            ? [...job.inserted, { photoId: action.photoId, thumbnailUrl: action.manifestAfter?.thumbnailUrl ?? null }]
            : job.inserted
        return { phase: 'processing', processed: index, processTotal: total, inserted }
      })
    }
  }
}

async function run(id: number, input: UploadJobInput) {
  controller?.abort()
  const current = new AbortController()
  controller = current
  try {
    await uploadPhotoAssets(input.files, {
      directory: input.directory ?? undefined,
      signal: current.signal,
      timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS,
      onProgress: (snapshot) => {
        patchJob(id, {
          uploadedBytes: snapshot.uploadedBytes,
          filesUploaded: snapshot.files.filter(file => file.progress >= 1).length,
        })
      },
      onServerEvent: event => handleServerEvent(id, event),
    })
    patchJob(id, { phase: 'done' })
    const job = uploadJobStore.getState().job
    if (job?.id === id) {
      markPhotosNew(job.inserted.map(photo => photo.photoId))
    }
  }
  catch (error) {
    if ((error as DOMException)?.name === 'AbortError') {
      return
    }
    patchJob(id, {
      phase: 'failed',
      failure: { message: getRequestErrorMessage(error), quotaReason: readQuotaReason(error) },
    })
  }
  finally {
    if (controller === current) {
      controller = null
    }
    void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_LIST_QUERY_KEY })
    void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_SUMMARY_QUERY_KEY })
  }
}

export function isPhotoUploadBusy(): boolean {
  const phase = uploadJobStore.getState().job?.phase
  return phase === 'sending' || phase === 'processing'
}

/** Starts the upload in the tray; returns false while another upload is still running. */
export function startPhotoUpload(input: UploadJobInput): boolean {
  if (isPhotoUploadBusy()) {
    return false
  }
  sequence += 1
  const id = sequence
  uploadJobStore.setState({
    job: {
      id,
      input,
      collapsed: false,
      phase: 'sending',
      sendCount: input.files.length,
      totalBytes: input.files.reduce((sum, file) => sum + file.size, 0),
      uploadedBytes: 0,
      filesUploaded: 0,
      processed: 0,
      processTotal: 0,
      inserted: [],
      skipped: input.skipped,
      failure: null,
    },
  })
  void run(id, input)
  return true
}

/** Stops the request; photos core already saved stay, the rest are rolled back by core. */
export function cancelPhotoUpload() {
  controller?.abort()
  controller = null
  uploadJobStore.setState({ job: null })
  void queryClient.invalidateQueries({ queryKey: PHOTO_ASSET_LIST_QUERY_KEY })
}

export function retryPhotoUpload() {
  const job = uploadJobStore.getState().job
  if (!job || job.phase !== 'failed') {
    return
  }
  uploadJobStore.setState({ job: null })
  startPhotoUpload(job.input)
}

export function dismissPhotoUpload() {
  if (isPhotoUploadBusy()) {
    return
  }
  uploadJobStore.setState({ job: null })
}

export function toggleUploadTrayCollapsed() {
  uploadJobStore.setState(state => (state.job ? { job: { ...state.job, collapsed: !state.job.collapsed } } : state))
}

export function usePhotoUploadJob(): UploadJob | null {
  return useStore(uploadJobStore, state => state.job)
}
