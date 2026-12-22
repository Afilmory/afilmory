import { BizException, ErrorCode } from '@core/errors'
import { injectable } from 'tsyringe'

import { BillingCatalogService } from '../../catalog/billing-catalog.service'
import { describeStorageSaleBlock, getStorageSaleBlock } from '../../catalog/storage-sale.policy'
import { BillingPlanService } from '../../plan/billing-plan.service'
import { StoragePlanService } from '../../plan/storage-plan.service'
import { getCreemEnvironment } from '../billing-environment'
import { readMetadataString } from './creem-webhook.policy'

export interface CreemCheckoutRequest {
  metadata?: Record<string, unknown>
  productId?: string
}

/** The browser starts the checkout itself, so what it may buy has to be decided here. */
@injectable()
export class CreemCheckoutService {
  constructor(
    private readonly catalog: BillingCatalogService,
    private readonly billingPlans: BillingPlanService,
    private readonly storagePlans: StoragePlanService,
  ) {}

  async ensureAllowed(request: CreemCheckoutRequest): Promise<void> {
    const offer = request.productId
      ? await this.catalog.findOfferByProduct('creem', getCreemEnvironment(), request.productId)
      : null
    const storagePlanId = offer ? offer.storagePlanId : readMetadataString(request.metadata, 'storagePlanId')
    if (!storagePlanId) {
      return
    }

    const tenantId = readMetadataString(request.metadata, 'tenantId')
    if (!tenantId) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '缺少要购买加量包的画廊。' })
    }
    const block = getStorageSaleBlock(
      await this.billingPlans.getPlanIdForTenant(tenantId),
      await this.storagePlans.getPlanById(storagePlanId),
    )
    if (block) {
      throw new BizException(ErrorCode.COMMON_FORBIDDEN, { message: describeStorageSaleBlock(block) })
    }
  }
}
