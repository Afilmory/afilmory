import type { SiteConfig } from '@config'
import defaultSiteConfig from '@config'
import { merge } from 'es-toolkit/compat'

const defaultInjectConfig = {
  useApi: false,
  useNext: false,
  useCloud: false,
  showBadge: false,
}

export const injectConfig = merge(defaultInjectConfig, __CONFIG__)

const getInjectedSiteConfig = (): Partial<SiteConfig> | undefined => {
  if (window.__SITE_CONFIG__) {
    return window.__SITE_CONFIG__
  }

  if (typeof globalThis !== 'undefined' && '__SITE_CONFIG__' in globalThis) {
    return (globalThis as typeof globalThis & { __SITE_CONFIG__?: Partial<SiteConfig> }).__SITE_CONFIG__
  }

  return undefined
}

const runtimeSiteConfig = getInjectedSiteConfig() ?? {}

export const siteConfig: SiteConfig = merge(defaultSiteConfig, runtimeSiteConfig)

/** Photo titles are file names, which a gallery may choose not to show visitors. */
export const showPhotoFileNames = !siteConfig.gallery?.hideFileNames
