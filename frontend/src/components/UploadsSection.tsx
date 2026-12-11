// Lake outlines people uploaded (GeoJSON). Shown on the 3D map as dashed user-supplied outlines,
// kept apart from the 16 verified lakes and never used in any figure.
import { useRef, useState, type FormEvent } from 'react'
import { hasRole, send, useAuth } from '../lib/auth'
import { announceUploadsChanged, useUploads, type Upload } from '../lib/uploads'
import { Loading } from './Status'

export function UploadsSection() {
  const { user } = useAuth()
  const uploads = useUploads()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const file = fileInput.current?.files?.[0]
    if (!file) return setError('Choose a .geojson file.')
    const body = new FormData()
    body.append('name', name)
    body.append('file', file)
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const u = await send<Upload>('POST', '/api/uploads', body)
      setDone(`Uploaded ${u.name}: ${u.area_ha.toFixed(1)} ha. It now shows on the 3D map as a dashed outline.`)
      setName('')
      if (fileInput.current) fileInput.current.value = ''
      announceUploadsChanged()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (u: Upload) => {
    setError(null)
    setDone(null)
    try {
      await send('DELETE', `/api/uploads/${u.upload_id}`)
      setDone(`Deleted ${u.name}.`)
      announceUploadsChanged()
    } catch (err) {
      setError(`${u.name}: ${(err as Error).message}`)
    }
  }

  return (
    <div className="uploads">
      <p className="panel__note">
        Outlines people supply, for example a lake not in the study set or a corrected boundary. They are marked
        user-supplied, drawn dashed on the 3D map and never used in the measured results.
      </p>
      {hasRole(user, 'analyst') ? (
        <form className="form" onSubmit={submit} aria-label="Upload a lake outline">
          <label className="form__field">
            <span>Name</span>
            <input className="input" required minLength={2} maxLength={80} value={name}
              onChange={(e) => setName(e.target.value)} placeholder="e.g. Kalkere lake (my survey)" />
          </label>
          <label className="form__field">
            <span>GeoJSON file (one polygon, WGS 84, up to 1 MB)</span>
            <input className="input input--file" ref={fileInput} type="file" accept=".geojson,.json,application/geo+json" required />
          </label>
          {error && <p className="form__error" role="alert">{error}</p>}
          {done && <p className="form__ok" role="status">{done}</p>}
          <button className="btn btn--primary" type="submit" disabled={busy} aria-busy={busy}>
            {busy ? 'Uploading…' : 'Upload outline'}
          </button>
        </form>
      ) : (
        <p className="panel__note">Analysts and admins can upload outlines.</p>
      )}

      {!uploads.data && !uploads.error && <Loading what="uploads" />}
      {uploads.error && <p className="form__error" role="alert">Could not load uploads: {uploads.error}</p>}
      {uploads.data && (
        uploads.data.length === 0 ? (
          <p className="panel__note">No outlines uploaded yet.</p>
        ) : (
          <ul className="auditlist" aria-label="Uploaded outlines">
            {uploads.data.map((u) => (
              <li key={u.upload_id}>
                <strong>{u.name}</strong> <span className="data">{u.area_ha.toFixed(1)} ha</span>
                <span className="panel__note"> · user-supplied · {u.filename} · by {u.uploaded_by}, {u.uploaded_at.slice(0, 10)}</span>
                {(user?.role === 'admin' || (hasRole(user, 'analyst') && user?.username === u.uploaded_by)) && (
                  <> <button className="btn btn--quiet" onClick={() => remove(u)} aria-label={`Delete ${u.name}`}>Delete</button></>
                )}
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}
