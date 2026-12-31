import assert from 'node:assert/strict'

import test from 'vitest'

import { VIEWER_TRANSITION_TRIGGER_ATTRIBUTE } from './contracts'
import { resolveViewerTransitionTriggerElement } from './trigger-utils'

const withMockDocument = async (documentValue: Pick<Document, 'querySelector'>, run: () => void | Promise<void>) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: documentValue,
    writable: true,
  })

  try {
    await run()
  }
  finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'document', descriptor)
    }
    else {
      Reflect.deleteProperty(globalThis, 'document')
    }
  }
}

const createTriggerElement = (itemId: string, options?: { isConnected?: boolean }) => {
  const { isConnected = true } = options ?? {}

  return {
    getAttribute: (attribute: string) => (attribute === VIEWER_TRANSITION_TRIGGER_ATTRIBUTE ? itemId : null),
    isConnected,
  } as unknown as HTMLElement
}

test('resolveViewerTransitionTriggerElement prefers the explicit trigger when it still matches the current item', async () => {
  const directTrigger = createTriggerElement('photo-1')
  const cachedTrigger = createTriggerElement('photo-2')

  await withMockDocument(
    {
      querySelector: () => {
        throw new Error('document.querySelector should not run when the explicit trigger is usable')
      },
    },
    () => {
      const resolvedTrigger = resolveViewerTransitionTriggerElement({
        cachedTriggerElement: cachedTrigger,
        currentItem: { id: 'photo-1' },
        triggerElement: directTrigger,
      })

      assert.equal(resolvedTrigger, directTrigger)
    },
  )
})

test('resolveViewerTransitionTriggerElement recovers a live DOM trigger when the explicit trigger is missing', async () => {
  const liveTrigger = createTriggerElement('photo-7')
  let queriedSelector = ''

  await withMockDocument(
    {
      querySelector: (selector) => {
        queriedSelector = selector
        return liveTrigger
      },
    },
    () => {
      const resolvedTrigger = resolveViewerTransitionTriggerElement({
        currentItem: { id: 'photo-7' },
        triggerElement: null,
      })

      assert.equal(queriedSelector, `[${VIEWER_TRANSITION_TRIGGER_ATTRIBUTE}="photo-7"]`)
      assert.equal(resolvedTrigger, liveTrigger)
    },
  )
})

test('resolveViewerTransitionTriggerElement falls back to the cached trigger when the DOM no longer exposes a live match', async () => {
  const cachedTrigger = createTriggerElement('photo-9')

  await withMockDocument(
    {
      querySelector: () => null,
    },
    () => {
      const resolvedTrigger = resolveViewerTransitionTriggerElement({
        cachedTriggerElement: cachedTrigger,
        currentItem: { id: 'photo-9' },
        triggerElement: null,
      })

      assert.equal(resolvedTrigger, cachedTrigger)
    },
  )
})

test('resolveViewerTransitionTriggerElement ignores disconnected or mismatched triggers', async () => {
  const disconnectedTrigger = createTriggerElement('photo-11', { isConnected: false })
  const mismatchedLiveTrigger = createTriggerElement('photo-12')

  await withMockDocument(
    {
      querySelector: () => mismatchedLiveTrigger,
    },
    () => {
      const resolvedTrigger = resolveViewerTransitionTriggerElement({
        cachedTriggerElement: disconnectedTrigger,
        currentItem: { id: 'photo-11' },
        triggerElement: disconnectedTrigger,
      })

      assert.equal(resolvedTrigger, null)
    },
  )
})

test('resolveViewerTransitionTriggerElement prefers the visible duplicate trigger over an off-screen one', async () => {
  const withWindow = async (run: () => void | Promise<void>) => {
    const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window')
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { innerWidth: 1440, innerHeight: 900 },
      writable: true,
    })
    try {
      await run()
    }
    finally {
      if (windowDescriptor) {
        Object.defineProperty(globalThis, 'window', windowDescriptor)
      }
      else {
        Reflect.deleteProperty(globalThis, 'window')
      }
    }
  }

  const createRectTrigger = (itemId: string, rect: { left: number, top: number, width: number, height: number }) =>
    ({
      getAttribute: (attribute: string) => (attribute === VIEWER_TRANSITION_TRIGGER_ATTRIBUTE ? itemId : null),
      getBoundingClientRect: () => ({
        ...rect,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      }),
      isConnected: true,
    }) as unknown as HTMLElement

  const offscreenOpening = createRectTrigger('photo-hero', { left: 0, top: -1100, width: 1440, height: 900 })
  const visibleGridTile = createRectTrigger('photo-hero', { left: 200, top: 300, width: 240, height: 160 })

  await withWindow(async () => {
    await withMockDocument(
      {
        querySelector: () => offscreenOpening,
        querySelectorAll: () => [offscreenOpening, visibleGridTile] as unknown as NodeListOf<Element>,
      } as unknown as Pick<Document, 'querySelector'>,
      () => {
        const resolved = resolveViewerTransitionTriggerElement({
          currentItem: { id: 'photo-hero' },
          requireVisibleInViewport: true,
          triggerElement: null,
        })

        assert.equal(resolved, visibleGridTile)
      },
    )

    await withMockDocument(
      {
        querySelector: () => offscreenOpening,
        querySelectorAll: () => [offscreenOpening] as unknown as NodeListOf<Element>,
      } as unknown as Pick<Document, 'querySelector'>,
      () => {
        const resolved = resolveViewerTransitionTriggerElement({
          currentItem: { id: 'photo-hero' },
          requireVisibleInViewport: true,
          triggerElement: null,
        })

        assert.equal(resolved, null)
      },
    )
  })
})
