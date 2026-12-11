// "View larger" for images and charts. Uses the native modal <dialog>: the page behind becomes inert
// (focus is trapped), Esc closes it, and focus returns to the button that opened it.
import { useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  title: string
  /** rendered inline (large = false) and inside the dialog (large = true) */
  children: (large: boolean) => ReactNode
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

export function Expandable({ title, children }: Props) {
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const d = dialog.current
    if (open && d && !d.open) d.showModal()
  }, [open])

  const close = () => {
    dialog.current?.close()
  }

  return (
    <div className="expandable">
      {children(false)}
      <button ref={opener} className="btn btn--quiet expandable__open" onClick={() => setOpen(true)}
        aria-haspopup="dialog">
        View larger<span className="sr-only">: {title}</span>
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="lightbox"
          aria-label={title}
          onClose={() => {
            setOpen(false)
            opener.current?.focus()
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close() // click on the backdrop
          }}
          onKeyDown={(e) => {
            // keep Tab inside the dialog (browsers otherwise let it reach their own toolbar)
            if (e.key !== 'Tab') return
            const items = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'))
            if (!items.length) return
            const [first, last] = [items[0], items[items.length - 1]]
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault()
              last.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault()
              first.focus()
            }
          }}
        >
          <div className="lightbox__bar">
            <p className="eyebrow">{title}</p>
            <button className="btn" onClick={close} autoFocus>
              Close <span aria-hidden="true">(Esc)</span>
            </button>
          </div>
          <div className="lightbox__body">{children(true)}</div>
        </dialog>
      )}
    </div>
  )
}
