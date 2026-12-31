type ContainsNode<T> = { contains: (other: T) => boolean }

/**
 * Escape closes the sheet only when nothing above it took it: not when another handler already did
 * (defaultPrevented), and not while another dialog (a Prompt, a modal, a popover outside the sheet) is open.
 * `dialogs` are the open [role=dialog] / [role=alertdialog] elements in the document.
 */
export function shouldSheetCloseOnEscape<T extends ContainsNode<T>>(
  event: { defaultPrevented: boolean },
  sheet: T | null,
  dialogs: Iterable<T>,
): boolean {
  if (event.defaultPrevented) {
    return false
  }
  if (!sheet) {
    return true
  }
  for (const dialog of dialogs) {
    if (!sheet.contains(dialog)) {
      return false
    }
  }
  return true
}
