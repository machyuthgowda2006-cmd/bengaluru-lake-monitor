// Keyboard behaviour for button groups marked role="radiogroup" (WAI-ARIA radio group pattern):
// one Tab stop (the checked option), arrow keys / Home / End move to and select another option.
import type { KeyboardEvent } from 'react'

/** Put on the radiogroup element. Skips disabled options. */
export function onRadioGroupKeyDown(e: KeyboardEvent<HTMLElement>) {
  const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')]
  const at = items.indexOf(document.activeElement as HTMLButtonElement)
  if (at < 0 || !items.length) return
  const last = items.length - 1
  const keys: Record<string, number> = {
    ArrowRight: Math.min(at + 1, last),
    ArrowDown: Math.min(at + 1, last),
    ArrowLeft: Math.max(at - 1, 0),
    ArrowUp: Math.max(at - 1, 0),
    Home: 0,
    End: last,
  }
  const to = keys[e.key]
  if (to === undefined) return
  e.preventDefault()
  items[to].focus()
  items[to].click()
}

/** tabIndex for one option: only the checked option is in the Tab order. */
export const radioTabIndex = (checked: boolean) => (checked ? 0 : -1)
