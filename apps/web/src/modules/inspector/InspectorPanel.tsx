import type { PickedExif } from '@afilmory/builder'
import { ActionButton, MobileTabGroup, MobileTabItem, SegmentGroup, SegmentItem } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { m } from 'motion/react'
import type { FC } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { injectConfig } from '~/config'
import { useMobile } from '~/hooks/useMobile'
import { commentsApi } from '~/lib/api/comments'
import { ExifPanelContent } from '~/modules/metadata/ExifPanel'
import { CommentsPanel } from '~/modules/social/comments'
import type { PhotoManifest } from '~/types/photo'

type Tab = 'info' | 'comments'

export const InspectorPanel: FC<{
  currentPhoto: PhotoManifest
  exifData: PickedExif | null
  activeRegionId?: string | null
  onClose?: () => void
  visible?: boolean
  onActiveRegionChange?: (regionId: string | null) => void
}> = ({ currentPhoto, exifData, activeRegionId, onClose, visible = true, onActiveRegionChange }) => {
  const { t } = useTranslation()
  const isMobile = useMobile()
  const [activeTab, setActiveTab] = useState<Tab>('info')

  const showSocialFeatures = injectConfig.useCloud
  const { data: commentCount } = useQuery({
    queryKey: ['comment-count', currentPhoto.id],
    queryFn: () => commentsApi.count(currentPhoto.id),
    enabled: showSocialFeatures,
  })

  const hasComments = (commentCount?.count ?? 0) > 0

  return (
    <m.div
      className={`${
        isMobile
          ? 'inspector-panel-mobile fixed right-0 bottom-0 left-0 z-10 h-[60vh] w-full rounded-t-lg backdrop-blur-2xl'
          : 'bg-material-thick relative w-80 shrink-0 border-l border-white/10 backdrop-blur-2xl'
      } flex flex-col text-white`}
      initial={{
        opacity: 0,
        ...(isMobile ? { y: 100 } : { x: 100 }),
      }}
      animate={{
        opacity: visible ? 1 : 0,
        ...(isMobile ? { y: visible ? 0 : 100 } : { x: visible ? 0 : 100 }),
      }}
      exit={{
        opacity: 0,
        ...(isMobile ? { y: 100 } : { x: 100 }),
      }}
      transition={Spring.presets.smooth}
      style={{ pointerEvents: visible ? 'auto' : 'none' }}
    >
      {/* Header with tabs and actions */}
      <div className="relative z-50 shrink-0">
        {isMobile ? (
          /* Mobile: MobileTabGroup */
          <div className="relative">
            <MobileTabGroup value={activeTab} onValueChanged={value => setActiveTab(value as Tab)} className="mr-12">
              <MobileTabItem
                value="info"
                label={(
                  <div className="flex items-center">
                    <i className="i-mingcute-information-line mr-1.5 text-base" />
                    {t('inspector.tab.info')}
                  </div>
                )}
              />
              {showSocialFeatures && (
                <MobileTabItem
                  value="comments"
                  label={(
                    <div className="flex items-center">
                      <i className="i-mingcute-comment-line mr-1.5 text-base" />
                      {t('inspector.tab.comments')}
                      {hasComments && <div className="bg-accent ml-1.5 size-1.5 rounded-full" />}
                    </div>
                  )}
                />
              )}
            </MobileTabGroup>
            {onClose && (
              <button
                type="button"
                className="hover:bg-accent/10 absolute top-4 right-4 flex size-9 items-center justify-center rounded-lg text-white/80 transition-colors hover:text-white"
                onClick={onClose}
              >
                <i className="i-mingcute-close-line text-lg" />
              </button>
            )}
          </div>
        ) : (
          /* Desktop: Segment control */
          <div className="relative mt-3.5 mb-3 flex items-center justify-between px-3.5">
            <div className="size-8" />
            <SegmentGroup
              value={activeTab}
              onValueChanged={value => setActiveTab(value as Tab)}
              className="border-accent/20 bg-material-ultra-thick rounded text-white"
            >
              <SegmentItem
                value="info"
                activeBgClassName="bg-accent/20"
                className="text-white/60 hover:text-white/80 data-[state=active]:text-white"
                label={(
                  <div className="flex items-center">
                    <i className="i-mingcute-information-line mr-1.5" />
                    {t('inspector.tab.info')}
                  </div>
                )}
              />
              {showSocialFeatures && (
                <SegmentItem
                  value="comments"
                  activeBgClassName="bg-accent/20"
                  className="text-white/60 hover:text-white/80 data-[state=active]:text-white"
                  label={(
                    <div className={clsx('flex items-center', hasComments && 'pr-0.5')}>
                      <i className="i-mingcute-comment-line mr-1.5" />
                      {t('inspector.tab.comments')}
                      {hasComments && <div className="bg-accent absolute top-1 right-1 size-1.5 rounded-full" />}
                    </div>
                  )}
                />
              )}
            </SegmentGroup>
            {onClose && (
              <ActionButton onClick={onClose} aria-label={t('viewer.close')}>
                <i className="i-mingcute-close-line" />
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {/* Content area */}
      <div className="relative z-10 flex min-h-0 flex-1">
        {activeTab === 'info' ? (
          <ExifPanelContent
            currentPhoto={currentPhoto}
            exifData={exifData}
            activeRegionId={activeRegionId}
            onActiveRegionChange={onActiveRegionChange}
          />
        ) : (
          <CommentsPanel photoId={currentPhoto.id} visible={visible} />
        )}
      </div>
    </m.div>
  )
}
