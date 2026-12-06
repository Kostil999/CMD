import { useEffect, useRef, type RefObject } from 'react'

/** Buttons inside `root` with data-key="index" work without taking focus from the text field,
 *  so the phone keyboard stays open.
 *
 *  On touch screens focus moves on the mouse events the browser fires after touchend.
 *  Cancelling touchend (only for a tap, not for a scroll) stops those events and the click,
 *  so the action runs here. On a mouse, mousedown is cancelled and the normal click runs it. */
export function useKeepKeyboard(root: RefObject<HTMLElement | null>, act: (index: number) => void) {
  const actRef = useRef(act)
  actRef.current = act
  useEffect(() => {
    const el = root.current
    if (!el) return
    let start: { x: number; y: number; btn: HTMLElement } | null = null
    const btnOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('[data-key]') : null)
    const onStart = (e: TouchEvent) => {
      const btn = btnOf(e.target)
      const t = e.touches[0]
      start = btn && t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, btn } : null
      if (btn) btn.classList.add('is-down')
    }
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (start && t && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) { start.btn.classList.remove('is-down'); start = null }
    }
    const onEnd = (e: TouchEvent) => {
      const s = start
      start = null
      el.querySelectorAll('.is-down').forEach(n => n.classList.remove('is-down'))
      if (!s || btnOf(e.target) !== s.btn || !e.cancelable) return
      e.preventDefault()
      actRef.current(Number(s.btn.dataset.key))
    }
    const onCancel = () => { start = null; el.querySelectorAll('.is-down').forEach(n => n.classList.remove('is-down')) }
    const onMouseDown = (e: MouseEvent) => { if (btnOf(e.target)) e.preventDefault() }
    const onClick = (e: MouseEvent) => {
      const btn = btnOf(e.target)
      if (btn) actRef.current(Number(btn.dataset.key))
    }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    el.addEventListener('touchend', onEnd, { passive: false })
    el.addEventListener('touchcancel', onCancel)
    el.addEventListener('mousedown', onMouseDown)
    el.addEventListener('click', onClick)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onCancel)
      el.removeEventListener('mousedown', onMouseDown)
      el.removeEventListener('click', onClick)
    }
  }, [root])
}
