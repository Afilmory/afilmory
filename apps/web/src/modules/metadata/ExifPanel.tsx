import '~/modules/viewer/PhotoViewer.css'

import type { PhotoManifestItem, PickedExif } from '@afilmory/builder'
import { MotionButtonBase, ScrollArea } from '@afilmory/ui'
import { clsxm, Spring } from '@afilmory/utils'
import { isNil } from 'es-toolkit/compat'
import { useAtomValue } from 'jotai'
import { m } from 'motion/react'
import type { FC } from 'react'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { isExiftoolLoadedAtom } from '~/atoms/app'
import { showPhotoFileNames } from '~/config'
import { useMobile } from '~/hooks/useMobile'
import { convertExifGPSToDecimal } from '~/lib/map-utils'
import { getRenderablePhotoRegions } from '~/modules/viewer/photo-region-bounds'

import { CaptureParams } from './CaptureParams'
import { ExifSection } from './ExifSection'
import { formatExifData } from './formatExifData'
import { displayCamera, displayLens } from './gear-names'
import { HistogramChart } from './HistogramChart'
import { InfoGrid } from './InfoGrid'
import { MiniMap } from './MiniMap'
import { PhotoRegionsSection } from './PhotoRegionsSection'
import { RawExifViewer } from './RawExifViewer'

interface ExifPanelBaseProps {
  currentPhoto: PhotoManifestItem
  exifData: PickedExif | null
  activeRegionId?: string | null
  onActiveRegionChange?: (regionId: string | null) => void
}

interface ExifPanelProps extends ExifPanelBaseProps {
  onClose?: () => void
  visible?: boolean
}

export const ExifPanel: FC<ExifPanelProps> = ({
  currentPhoto,
  exifData,
  activeRegionId,
  onActiveRegionChange,
  onClose,
  visible = true,
}) => {
  const { t } = useTranslation()
  const isMobile = useMobile()
  const isExiftoolLoaded = useAtomValue(isExiftoolLoadedAtom)

  return (
    <m.div
      className={`${
        isMobile
          ? 'exif-panel-mobile fixed right-0 bottom-0 left-0 z-10 max-h-[60vh] w-full rounded-t-2xl backdrop-blur-2xl'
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
      <div className="relative z-10 mb-4 flex shrink-0 items-center justify-between gap-2 p-4 pb-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="text-base font-semibold">{t('exif.header.title')}</h3>
          <span className="text-text-secondary truncate text-xs">{currentPhoto.id}</span>
        </div>
        {!isMobile && isExiftoolLoaded && <RawExifViewer currentPhoto={currentPhoto} />}
        {isMobile && onClose && (
          <button
            type="button"
            className="glassmorphic-btn border-accent/20 flex size-6 items-center justify-center rounded-full border text-white/70 duration-200 hover:text-white"
            onClick={onClose}
          >
            <i className="i-mingcute-close-line text-sm" />
          </button>
        )}
      </div>

      <ExifPanelContent
        currentPhoto={currentPhoto}
        exifData={exifData}
        activeRegionId={activeRegionId}
        onActiveRegionChange={onActiveRegionChange}
      />
    </m.div>
  )
}

interface ExifPanelContentProps extends ExifPanelBaseProps {
  onTagClick?: (tag: string) => void
  rootClassName?: string
  viewportClassName?: string
}

export const ExifPanelContent: FC<ExifPanelContentProps> = ({
  currentPhoto,
  exifData,
  activeRegionId,
  onActiveRegionChange,
  onTagClick,
  rootClassName = 'flex-1 min-h-0 overflow-auto lg:overflow-hidden',
  viewportClassName = 'px-4 pb-4 **:select-text',
}) => {
  const { t } = useTranslation()
  const isMobile = useMobile()
  const formattedExifData = useMemo(() => formatExifData(exifData), [exifData])
  const regions = useMemo(
    () =>
      getRenderablePhotoRegions(
        currentPhoto.regions ?? [],
        currentPhoto.width,
        currentPhoto.height,
        currentPhoto.exif?.Orientation,
        currentPhoto.exif?.RegionInfo,
      ),
    [currentPhoto],
  )
  const gpsData = useMemo(() => convertExifGPSToDecimal(exifData), [exifData])
  const decimalLatitude = gpsData?.latitude ?? null
  const decimalLongitude = gpsData?.longitude ?? null
  const megaPixels = useMemo(() => {
    if (!currentPhoto.height || !currentPhoto.width) {
      return null
    }
    return (((currentPhoto.height * currentPhoto.width) / 1_000_000) | 0).toString()
  }, [currentPhoto.height, currentPhoto.width])

  const navigate = useNavigate()
  const handleTagClick = useCallback(
    (tag: string) => {
      if (onTagClick) {
        onTagClick(tag)
        return
      }
      // Stay in this gallery: closing the viewer and filtering by the tag happen in one navigation.
      navigate(`/?tags=${encodeURIComponent(tag)}`)
    },
    [onTagClick, navigate],
  )

  const exif = currentPhoto.exif
  const tone = currentPhoto.toneAnalysis
  const toneTypes: Record<string, string> = {
    'low-key': t('exif.tone.low-key'),
    'high-key': t('exif.tone.high-key'),
    'normal': t('exif.tone.normal'),
    'high-contrast': t('exif.tone.high-contrast'),
  }
  const f = formattedExifData
  const fuji = f?.fujiRecipe
  const moreCells = [
    f?.exposureMode && { label: t('exif.exposure.mode.title'), value: f.exposureMode },
    !isNil(f?.flash) && { label: t('exif.flash.title'), value: f?.flash },
    !isNil(f?.lightSource) && { label: t('exif.light.source.type'), value: f?.lightSource },
    !isNil(f?.sceneCaptureType) && { label: t('exif.scene.capture.type'), value: f?.sceneCaptureType },
    !isNil(f?.flashMeteringMode) && { label: t('exif.flash.metering.mode'), value: f?.flashMeteringMode },
    !isNil(f?.whiteBalanceBias) && { label: t('exif.white.balance.bias'), value: `${f?.whiteBalanceBias} Mired` },
    !isNil(f?.wbShiftAB) && { label: t('exif.white.balance.shift.ab'), value: f?.wbShiftAB },
    !isNil(f?.wbShiftGM) && { label: t('exif.white.balance.shift.gm'), value: f?.wbShiftGM },
    f?.brightnessValue && { label: t('exif.brightness.value'), value: f.brightnessValue },
    f?.shutterSpeedValue && { label: t('exif.shutter.speed.value'), value: f.shutterSpeedValue },
    f?.apertureValue && { label: t('exif.aperture.value'), value: f.apertureValue },
    f?.sensingMethod && { label: t('exif.sensing.method.type'), value: f.sensingMethod },
    (f?.focalPlaneXResolution || f?.focalPlaneYResolution) && {
      label: t('exif.focal.plane.resolution'),
      value: `${f?.focalPlaneXResolution || t('exif.not.available')} × ${f?.focalPlaneYResolution || t('exif.not.available')}`,
      wide: true,
    },
    f?.software && { label: t('exif.software'), value: f.software, wide: true },
  ]
  const hasMore = moreCells.some(Boolean)

  return (
    <ScrollArea mask rootClassName={rootClassName} viewportClassName={viewportClassName}>
      <div className={clsxm('flex flex-col', isMobile ? 'gap-3' : 'gap-4')}>
        {f && (f.shutterSpeed || f.iso || f.aperture || f.focalLength || f.focalLength35mm) && (
          <ExifSection title={t('exif.capture.parameters')}>
            <CaptureParams exif={f} />
          </ExifSection>
        )}

        {f?.gps && (
          <ExifSection title={t('exif.gps.location.info')}>
            {currentPhoto.location && (currentPhoto.location.city || currentPhoto.location.locationName) && (
              <p className="text-text truncate text-[13px]" title={currentPhoto.location.locationName ?? undefined}>
                {[currentPhoto.location.city, currentPhoto.location.country].filter(Boolean).join(', ')
                  || currentPhoto.location.locationName}
              </p>
            )}
            <p className="text-text-secondary font-mono text-xs tabular-nums">
              {[f.gps.latitude, f.gps.longitude].join(', ')}
              {f.gps.altitude ? ` · ${f.gps.altitude}m` : ''}
            </p>
            {decimalLatitude !== null && decimalLongitude !== null && (
              <MiniMap latitude={decimalLatitude} longitude={decimalLongitude} photoId={currentPhoto.id} />
            )}
          </ExifSection>
        )}

        {currentPhoto.tags && currentPhoto.tags.length > 0 && (
          <ExifSection title={t('exif.tags')}>
            <div className="flex flex-wrap gap-1.5">
              {currentPhoto.tags.map(tag => (
                <MotionButtonBase
                  type="button"
                  onClick={() => handleTagClick(tag)}
                  key={tag}
                  className="bg-fill-secondary hover:bg-fill text-text inline-flex cursor-pointer items-center rounded-full px-2.5 py-1 text-xs transition-colors duration-200"
                >
                  {tag}
                </MotionButtonBase>
              ))}
            </div>
          </ExifSection>
        )}

        <PhotoRegionsSection
          regions={regions}
          activeRegionId={activeRegionId}
          onActiveRegionChange={onActiveRegionChange}
        />

        {f && (f.camera || f.lens) && (
          <ExifSection title={t('exif.device.info')}>
            <InfoGrid
              cells={[
                { label: t('exif.camera'), value: displayCamera(exif?.Make, exif?.Model) ?? f.camera, wide: true },
                { label: t('exif.lens'), value: displayLens(exif?.LensMake, exif?.LensModel) ?? f.lens, wide: true },
                f.maxAperture && { label: t('exif.max.aperture'), value: `f/${f.maxAperture}` },
              ]}
            />
          </ExifSection>
        )}

        {fuji && (
          <ExifSection title={t('exif.fuji.film.simulation')}>
            <InfoGrid
              cells={[
                fuji.FilmMode && { label: t('exif.film.mode'), value: fuji.FilmMode, wide: true },
                { label: t('exif.dynamic.range'), value: fuji.DynamicRange },
                { label: t('exif.white.balance.title'), value: fuji.WhiteBalance },
                { label: t('exif.highlight.tone'), value: fuji.HighlightTone },
                { label: t('exif.shadow.tone'), value: fuji.ShadowTone },
                { label: t('exif.saturation'), value: fuji.Saturation },
                { label: t('exif.sharpness'), value: fuji.Sharpness },
                { label: t('exif.noise.reduction'), value: fuji.NoiseReduction },
                { label: t('exif.clarity'), value: fuji.Clarity },
                { label: t('exif.color.effect'), value: fuji.ColorChromeEffect },
                { label: t('exif.blue.color.effect'), value: fuji.ColorChromeFxBlue },
                { label: t('exif.white.balance.fine.tune'), value: fuji.WhiteBalanceFineTune, wide: true },
                { label: t('exif.grain.effect.intensity'), value: fuji.GrainEffectRoughness },
                { label: t('exif.grain.effect.size'), value: fuji.GrainEffectSize },
              ]}
            />
          </ExifSection>
        )}

        {tone && (
          <ExifSection title={t('exif.tone.analysis.title')}>
            <InfoGrid
              className="grid-cols-4 gap-x-2"
              cells={[
                { label: t('exif.brightness.title'), value: `${tone.brightness}%` },
                { label: t('exif.contrast.title'), value: `${tone.contrast}%` },
                { label: t('exif.shadow.ratio'), value: `${Math.round(tone.shadowRatio * 100)}%` },
                { label: t('exif.highlight.ratio'), value: `${Math.round(tone.highlightRatio * 100)}%` },
              ]}
            />
            <HistogramChart thumbnailUrl={currentPhoto.thumbnailUrl} />
            <p className="text-text-tertiary text-[11px]">
              {t('exif.tone.type')}
              {' · '}
              {toneTypes[tone.toneType] || tone.toneType}
            </p>
          </ExifSection>
        )}

        <ExifSection title={t('exif.basic.info')}>
          <InfoGrid
            cells={[
              f?.dateTime && { label: t('exif.capture.time'), value: f.dateTime, wide: true },
              showPhotoFileNames && { label: t('exif.filename'), value: currentPhoto.title, wide: true },
              { label: t('exif.dimensions'), value: `${currentPhoto.width} × ${currentPhoto.height}` },
              { label: t('exif.file.size'), value: `${(currentPhoto.size / 1024 / 1024).toFixed(1)} MB` },
              { label: t('exif.format'), value: currentPhoto.format },
              megaPixels && { label: t('exif.pixels'), value: `${megaPixels} MP` },
              f?.colorSpace && { label: t('exif.color.space'), value: f.colorSpace },
              f?.zone && { label: t('exif.time.zone'), value: f.zone },
              f?.rating && f.rating > 0 ? { label: t('exif.rating'), value: '★'.repeat(f.rating) } : null,
              f?.artist && { label: t('exif.artist'), value: f.artist },
              f?.copyright && { label: t('exif.copyright'), value: f.copyright, wide: true },
            ]}
          />
        </ExifSection>

        {hasMore && (
          <details className="group border-t border-white/5 pt-4">
            <summary className="text-text-secondary hover:text-text flex cursor-pointer list-none items-center justify-between text-xs font-semibold tracking-wide">
              {t('exif.more')}
              <i
                className="i-mingcute-down-line transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <InfoGrid className="mt-3" cells={moreCells} />
          </details>
        )}
      </div>
    </ScrollArea>
  )
}
