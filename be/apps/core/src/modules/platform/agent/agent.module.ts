import { SystemSettingModule } from '@core/modules/configuration/system-setting/system-setting.module'
import { BillingModule } from '@core/modules/platform/billing/billing.module'
import { Module } from '@tsuki-hono/common'

import { AgentBillingController } from './agent-billing.controller'

@Module({
  imports: [SystemSettingModule, BillingModule],
  controllers: [AgentBillingController],
})
export class AgentModule {}
