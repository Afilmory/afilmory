import type { PhotoManifestItem, StorageObject } from '@afilmory/builder'
import type { PhotoAssetManifest } from '@afilmory/db'

export const STORAGE_MIGRATE_MANAGED_COMMAND = 'storage:migrate-managed'
const DEFAULT_CONCURRENCY = 4

export interface StorageMigrateManagedCliOptions {
  readonly command: typeof STORAGE_MIGRATE_MANAGED_COMMAND
  readonly tenantSlug: string
  readonly dryRun: boolean
  readonly concurrency: number
}

export function parseStorageMigrateManagedCliArgs(argv: readonly string[]): StorageMigrateManagedCliOptions | null {
  if (argv[0] !== STORAGE_MIGRATE_MANAGED_COMMAND) {
    return null
  }

  let tenantSlug: string | null = null
  let dryRun = false
  let concurrency = DEFAULT_CONCURRENCY

  for (let index = 1; index < argv.length; index++) {
    const token = argv[index]
    if (!token)
      continue
    const [flag, inline] = token.split('=', 2) as [string, string | undefined]
    const takeValue = (): string => {
      const value = inline ?? argv[++index]
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${flag}`)
      }
      return value
    }

    switch (flag) {
      case '--tenant': {
        tenantSlug = takeValue().trim()
        break
      }
      case '--dry-run': {
        dryRun = inline !== 'false'
        break
      }
      case '--concurrency': {
        const raw = takeValue()
        const parsed = Number.parseInt(raw, 10)
        if (Number.isNaN(parsed) || parsed <= 0) {
          throw new Error(`Invalid --concurrency value: "${raw}"`)
        }
        concurrency = parsed
        break
      }
      default: {
        throw new Error(`Unknown option for ${STORAGE_MIGRATE_MANAGED_COMMAND}: ${token}`)
      }
    }
  }

  if (!tenantSlug) {
    throw new Error(`${STORAGE_MIGRATE_MANAGED_COMMAND} requires --tenant <slug>`)
  }

  return { command: STORAGE_MIGRATE_MANAGED_COMMAND, tenantSlug, dryRun, concurrency }
}

export interface ObjectCopyPlan {
  toCopy: StorageObject[]
  alreadyPresent: StorageObject[]
  bytesToCopy: number
  totalBytes: number
}

/**
 * Copies only what a photo record reaches (`reachableKeys`): orphans and leftovers on the source
 * would otherwise land on managed storage with no record and no quota reference, never to be
 * deleted. A reachable key missing from a capped source listing is still copied. Folder markers
 * carry no data, and a target object with the same size is taken as already copied.
 */
export function planObjectCopies(
  source: readonly StorageObject[],
  target: readonly StorageObject[],
  reachableKeys: ReadonlySet<string>,
): ObjectCopyPlan {
  const targetSizes = new Map(target.map(object => [object.key, object.size]))
  const sourceByKey = new Map(source.map(object => [object.key, object]))
  const plan: ObjectCopyPlan = { toCopy: [], alreadyPresent: [], bytesToCopy: 0, totalBytes: 0 }

  for (const key of reachableKeys) {
    if (!key || key.endsWith('/')) {
      continue
    }
    const object = sourceByKey.get(key) ?? { key }
    plan.totalBytes += object.size ?? 0
    const targetSize = targetSizes.get(key)
    if (targetSize !== undefined && object.size !== undefined && targetSize === object.size) {
      plan.alreadyPresent.push(object)
    }
    else {
      plan.toCopy.push(object)
      plan.bytesToCopy += object.size ?? 0
    }
  }

  return plan
}

/**
 * Every source key a photo record reaches: its original, its live photo video, and the object
 * behind each url its manifest holds (thumbnail, OG image). `keyOfUrl` maps a source url to its key.
 */
export function collectReachableKeys(
  rows: ReadonlyArray<{ storageKey: string, manifest: PhotoAssetManifest }>,
  keyOfUrl: (url: string) => string | null,
): Set<string> {
  const keys = new Set<string>()
  for (const row of rows) {
    keys.add(row.storageKey)
    const { data } = row.manifest
    const urls = [data.originalUrl, data.thumbnailUrl, data.ogImageUrl]
    if (data.video?.type === 'live-photo') {
      if (data.video.s3Key) {
        keys.add(data.video.s3Key)
      }
      urls.push(data.video.videoUrl)
    }
    for (const url of urls) {
      const key = url ? keyOfUrl(url) : null
      if (key) {
        keys.add(key)
      }
    }
  }
  return keys
}

export interface ManifestUrlRewrite {
  item: PhotoManifestItem
  changed: boolean
  /** Source urls with no copied object behind them; the record must not be switched over. */
  unresolved: string[]
}

/**
 * `resolve` maps a url the manifest holds to the url of the same object on the target storage.
 * It also has to map target urls to themselves, so that rerunning after a partial migration is a no-op.
 */
export function rewriteManifestUrls(
  item: PhotoManifestItem,
  resolve: (url: string) => string | null,
): ManifestUrlRewrite {
  const unresolved: string[] = []
  let changed = false

  const map = (url: string): string => {
    const next = resolve(url)
    if (next === null) {
      unresolved.push(url)
      return url
    }
    if (next !== url) {
      changed = true
    }
    return next
  }

  const next: PhotoManifestItem = {
    ...item,
    originalUrl: map(item.originalUrl),
    thumbnailUrl: item.thumbnailUrl ? map(item.thumbnailUrl) : item.thumbnailUrl,
  }
  if (item.ogImageUrl) {
    next.ogImageUrl = map(item.ogImageUrl)
  }
  if (item.video?.type === 'live-photo') {
    next.video = { ...item.video, videoUrl: map(item.video.videoUrl) }
  }

  return changed ? { item: next, changed, unresolved } : { item, changed, unresolved }
}

/**
 * Projecting entitlements rebuilds `tenant.plan_id` from billing_entitlement rows only. A plan set
 * straight on the tenant (older grants) has no row, so projecting would drop it to free — and a drop
 * to free also deletes the tenant's custom domains. Returns why projecting is unsafe, or null.
 */
export function describePlanLossOnProjection(currentPlanId: string, entitledPlanIds: readonly string[]): string | null {
  if (currentPlanId === 'free' || entitledPlanIds.includes(currentPlanId)) {
    return null
  }
  return `The tenant is on plan "${currentPlanId}" with no active application_plan entitlement behind it; projecting would drop it to free and delete its custom domains. Grant the plan from the super admin tenant page first, then rerun.`
}
