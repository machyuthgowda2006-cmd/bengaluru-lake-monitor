// The review of one alert: everyone sees the verdict; analysts and admins can record or change it.
// A review is a person's judgement with a note; it never changes the satellite figures.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { Alert } from '../lib/api'
import { hasRole, send, useAuth } from '../lib/auth'
import { STATUS_LABEL } from '../lib/labels'
import { onRadioGroupKeyDown, radioTabIndex } from '../lib/radioGroup'
import { notifyAlertsChanged } from '../lib/alertCount'

type Status = 'CONFIRMED' | 'DISMISSED' | 'NEEDS_HUMAN_CHECK'
const CHOICES: { value: Status; label: string }[] = [
  { value: 'CONFIRMED', label: 'Confirm' },
  { value: 'DISMISSED', label: 'Dismiss' },
  { value: 'NEEDS_HUMAN_CHECK', label: 'Reopen' },
]

export function AlertReview({ alert, onSaved }: { alert: Alert; onSaved: () => void }) {
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status>(alert.status === 'NEEDS_HUMAN_CHECK' ? 'CONFIRMED' : 'NEEDS_HUMAN_CHECK')
  const [note, setNote] = useState('')
  const [evidence, setEvidence] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const [refocus, setRefocus] = useState(false)
  useEffect(() => {
    if (!open && refocus) {
      toggle.current?.focus()
      setRefocus(false)
    }
  }, [open, refocus])
  const close = () => {
    setOpen(false)
    setRefocus(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await send('PATCH', `/api/alerts/${alert.alert_id}/review`, { status, note, evidence: evidence || null })
      notifyAlertsChanged()
      close()
      setNote('')
      setEvidence('')
      onSaved()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="review">
      {alert.reviewed_by && (
        <p className="review__done">
          <strong>{STATUS_LABEL[alert.status] ?? alert.status}</strong> by {alert.reviewed_by}
          {alert.reviewed_at && <span className="data"> · {alert.reviewed_at.slice(0, 10)}</span>}: “{alert.review_note}”
          {alert.review_evidence && <span className="panel__note"> Evidence: {alert.review_evidence}</span>}
        </p>
      )}
      {hasRole(user, 'analyst') ? (
        !open ? (
          <button ref={toggle} className="btn btn--quiet" onClick={() => setOpen(true)} aria-expanded={false} aria-controls={id}>
            {alert.reviewed_by ? 'Change review' : 'Review this alert'}
          </button>
        ) : (
          <form className="form review__form" id={id} onSubmit={save} aria-label={`Review: ${alert.lake_name} ${alert.year}`}>
            <div className="seg" role="radiogroup" aria-label="Verdict" onKeyDown={onRadioGroupKeyDown}>
              {CHOICES.map((c) => (
                <button key={c.value} type="button" role="radio" aria-checked={status === c.value}
                  tabIndex={radioTabIndex(status === c.value)} className={`seg__btn ${status === c.value ? 'is-active' : ''}`}
                  onClick={() => setStatus(c.value)}>
                  {c.label}
                </button>
              ))}
            </div>
            <label className="form__field">
              <span>Note (required)</span>
              <textarea className="input input--area" required minLength={3} maxLength={1000} value={note}
                onChange={(e) => setNote(e.target.value)} placeholder="What you checked, e.g. site visit or desilting order" />
            </label>
            <label className="form__field">
              <span>Evidence (optional)</span>
              <input className="input" maxLength={500} value={evidence} onChange={(e) => setEvidence(e.target.value)}
                placeholder="Order number, photo reference or link" />
            </label>
            {error && <p className="form__error" role="alert">{error}</p>}
            <div className="review__actions">
              <button className="btn btn--primary" type="submit" disabled={busy} aria-busy={busy}>
                {busy ? 'Saving…' : 'Save review'}
              </button>
              <button className="btn" type="button" onClick={close}>Cancel</button>
            </div>
          </form>
        )
      ) : (
        !user && (
          <p className="panel__note">
            <Link to="/signin" state={{ from: pathname + search }}>Sign in</Link> as an analyst to review alerts.
          </p>
        )
      )}
    </div>
  )
}
