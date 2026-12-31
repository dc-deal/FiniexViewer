import { flushPromises } from '@vue/test-utils'
import type { DOMWrapper } from '@vue/test-utils'

/**
 * The help card of a figure or a heading, opened the way the keyboard does: the element is focused.
 * Needs the wrapper attached to the document, which the card is drawn into.
 */
export async function cardOf(element: DOMWrapper<Element>): Promise<HTMLElement | null> {
  await element.trigger('focus')
  await flushPromises()
  return document.querySelector<HTMLElement>('[data-word-card]')
}
