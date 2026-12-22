import { createHash, timingSafeEqual } from 'node:crypto'

import { env } from '@afilmory/env'
import { BizException, ErrorCode } from '@core/errors'
import type { CanActivate, ExecutionContext } from '@tsuki-hono/common'
import { injectable } from 'tsyringe'

const BEARER_PREFIX = 'Bearer '

export function matchesAgentReadKey(authorization: string | undefined, key: string | undefined): boolean {
  if (!key || !authorization?.startsWith(BEARER_PREFIX)) {
    return false
  }
  const digest = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(digest(authorization.slice(BEARER_PREFIX.length)), digest(key))
}

/** Admits read-only automation holding `AGENT_READ_KEY`. Without a configured key every request is refused. */
@injectable()
export class AgentReadKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { hono } = context.getContext()
    if (!matchesAgentReadKey(hono.req.header('authorization'), env.AGENT_READ_KEY)) {
      throw new BizException(ErrorCode.AUTH_UNAUTHORIZED)
    }
    return true
  }
}
