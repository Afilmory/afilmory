import { atom } from 'jotai'

import { createAtomHooks } from '~/lib/jotai'

/** DOM nodes of the narrow-screen top bar that PageHeader portals its title and actions into; both null on wide screens. */
export type ShellTopBarSlots = {
  title: HTMLElement | null
  actions: HTMLElement | null
}

const baseShellTopBarSlotsAtom = atom<ShellTopBarSlots>({ title: null, actions: null })

export const [
  shellTopBarSlotsAtom,
  useShellTopBarSlots,
  useShellTopBarSlotsValue,
  useSetShellTopBarSlots,
  getShellTopBarSlots,
  setShellTopBarSlots,
] = createAtomHooks(baseShellTopBarSlotsAtom)
