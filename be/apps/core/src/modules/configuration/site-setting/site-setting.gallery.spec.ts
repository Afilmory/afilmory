import { describe, expect, it } from 'vitest'

import { buildGalleryConfig } from './site-setting.service'

describe('buildGalleryConfig', () => {
  it('hides file names when the switch is on', () => {
    expect(buildGalleryConfig({ 'site.gallery.hideFileNames': 'true' })).toEqual({ hideFileNames: true })
  })

  it('leaves the gallery config out when the switch is off or unset', () => {
    expect(buildGalleryConfig({ 'site.gallery.hideFileNames': 'false' })).toBeUndefined()
    expect(buildGalleryConfig({})).toBeUndefined()
  })
})
