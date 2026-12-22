import { useManagedStoragePlansQuery } from '../hooks'
import { useStorageCheckout } from '../useStorageCheckout'
import { PhotoPackCard } from './PhotoPackCard'

/** Shown to Pro workspaces only: for a free one the next step is Pro itself. */
export function PhotoPackSection() {
  const { data } = useManagedStoragePlansQuery()
  const { activeAction, checkout, creemCustomerId, openPortal } = useStorageCheckout()
  const packs = data?.canBuyPacks ? data.availablePlans.filter(plan => plan.extraPhotos) : []
  if (packs.length === 0) {
    return null
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {packs.map(pack => (
        <PhotoPackCard
          key={pack.id}
          pack={pack}
          owned={data?.activePacks ?? 0}
          canBuy
          isProcessing={activeAction !== null}
          onBuy={() => checkout(pack)}
          onManage={creemCustomerId ? openPortal : undefined}
          onUpgrade={() => {}}
        />
      ))}
    </div>
  )
}
