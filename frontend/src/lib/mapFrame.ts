// The map is one full-screen canvas, drawn once; each page shows it through a "map slot" element. The slot on
// screen registers here; its box (cut to the scrolling stage, so the map never shows under the header) is
// measured on resize and scroll and reported to the map (camera padding) and the layout (clip-path).
import { useCallback, useEffect, useRef } from 'react'
import { reportMapFrame } from './mapCommands'

let slot: HTMLElement | null = null
let stop: (() => void) | null = null

function measure() {
  if (!slot || !slot.isConnected) return reportMapFrame(null)
  const r = slot.getBoundingClientRect()
  const clip = slot.closest('.stage')?.getBoundingClientRect()
  const top = Math.max(r.top, clip?.top ?? r.top)
  const bottom = Math.min(r.bottom, clip?.bottom ?? r.bottom)
  if (r.width < 1 || bottom - top < 1) return reportMapFrame({ left: r.left, right: r.right, top, bottom: top })
  reportMapFrame({ left: r.left, top, right: r.right, bottom })
}

function watch(el: HTMLElement) {
  stop?.()
  slot = el
  let raf = 0
  const soon = () => {
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(measure)
  }
  const ro = new ResizeObserver(soon)
  ro.observe(el)
  const stage = el.closest('.stage')
  if (stage) ro.observe(stage)
  window.addEventListener('resize', soon)
  document.addEventListener('scroll', soon, { capture: true, passive: true })
  measure()
  stop = () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    window.removeEventListener('resize', soon)
    document.removeEventListener('scroll', soon, { capture: true })
  }
}

/** Ref for the element the map shows through. The last one mounted wins; leaving clears it. */
export function useMapSlot() {
  const el = useRef<HTMLElement | null>(null)
  useEffect(
    () => () => {
      if (slot === el.current) {
        stop?.()
        stop = null
        slot = null
        reportMapFrame(null)
      }
    },
    [],
  )
  return useCallback((node: HTMLElement | null) => {
    if (node) {
      el.current = node
      watch(node)
    }
  }, [])
}
