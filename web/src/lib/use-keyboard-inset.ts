import { useEffect, useState } from 'react'

/** Changes smaller than this are browser chrome coming and going, not a keyboard. */
const KEYBOARD_MIN = 40

/**
 * Keeps the page usable while the on-screen keyboard is open:
 *
 * - Returns how many pixels of the layout viewport's bottom the keyboard
 *   covers, so `position: fixed; bottom: 0` content can be lifted above it.
 *   iOS Safari opens the keyboard over the page (only the visual viewport
 *   shrinks), so the gap between the two bottoms is the keyboard. Where the
 *   browser resizes the page instead (`interactive-widget=resizes-content`),
 *   this stays 0.
 * - Scrolls the page up by as much as the keyboard takes away, so what was
 *   just above the reply box stays in sight instead of ending up behind it.
 */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    let frame = 0
    let scrollFrame = 0
    let lastHeight = viewport.height
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const covered = window.innerHeight - viewport.height - viewport.offsetTop
        setInset(covered > KEYBOARD_MIN ? Math.round(covered) : 0)

        const shrunk = lastHeight - viewport.height
        if (Math.abs(shrunk) > KEYBOARD_MIN) lastHeight = viewport.height
        // Wait a frame so the page's extra bottom space is rendered before scrolling into it.
        if (shrunk > KEYBOARD_MIN) scrollFrame = requestAnimationFrame(() => window.scrollBy({ top: shrunk }))
      })
    }

    measure()
    viewport.addEventListener('resize', measure)
    viewport.addEventListener('scroll', measure)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(scrollFrame)
      viewport.removeEventListener('resize', measure)
      viewport.removeEventListener('scroll', measure)
    }
  }, [])

  return inset
}
