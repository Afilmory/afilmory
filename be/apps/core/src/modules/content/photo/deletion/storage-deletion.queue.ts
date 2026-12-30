import { RedisQueueDriver, TaskQueue, TaskQueueManager } from '@afilmory/task-queue'
import { RedisAccessor } from '@core/redis/redis.provider'
import { createLogger } from '@tsuki-hono/common'
import { injectable } from 'tsyringe'

import { StorageDeletionOutboxService } from './storage-deletion-outbox.service'

const QUEUE_NAME = 'storage-deletion'
const TASK_NAME = 'process-storage-deletion'
const RECOVERY_INTERVAL_MS = 60_000

/**
 * Runs storage deletion entries in the background. Each entry is enqueued once its transaction
 * commits; the recovery loop re-enqueues whatever is due (retries, upload intents past their grace
 * period, entries whose enqueue was lost to a restart), so nothing in the outbox is forgotten.
 */
@injectable()
export class StorageDeletionQueue {
  private readonly logger = createLogger('StorageDeletionQueue')
  private readonly queue: TaskQueue
  private readonly workerRedis: ReturnType<RedisAccessor['get']>
  private recoveryTimer?: ReturnType<typeof setInterval>

  constructor(
    queueManager: TaskQueueManager,
    redisAccessor: RedisAccessor,
    private readonly outbox: StorageDeletionOutboxService,
  ) {
    this.workerRedis = redisAccessor.get().duplicate()
    this.queue = queueManager.createQueue(QUEUE_NAME, {
      concurrency: 4,
      driver: new RedisQueueDriver({
        queueName: QUEUE_NAME,
        redis: this.workerRedis,
        visibilityTimeoutMs: 6 * 60 * 1000,
      }),
      start: false,
      visibilityTimeoutMs: 6 * 60 * 1000,
    })
  }

  async onModuleInit(): Promise<void> {
    this.queue.registerHandler<{ id: string }>(TASK_NAME, async ({ id }) => {
      await this.outbox.process(id)
    })
    await this.queue.start({ pollIntervalMs: 1_000 })
    await this.recoverDueEntries()
    this.recoveryTimer = setInterval(() => {
      void this.recoverDueEntries().catch((error) => {
        this.logger.error('Failed to recover storage deletion entries', error)
      })
    }, RECOVERY_INTERVAL_MS)
  }

  async onModuleDestroy(): Promise<void> {
    if (this.recoveryTimer) {
      clearInterval(this.recoveryTimer)
    }
    await this.queue.shutdown()
    await this.workerRedis.quit()
  }

  /** Best effort: an entry that is not enqueued now is picked up by the recovery loop. */
  async enqueue(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      await this.queue.enqueue({ name: TASK_NAME, payload: { id } }).catch((error) => {
        this.logger.warn('Failed to enqueue storage deletion; recovery will pick it up', { id, error })
      })
    }
  }

  private async recoverDueEntries(): Promise<void> {
    await this.enqueue(await this.outbox.listDueIds())
  }
}
