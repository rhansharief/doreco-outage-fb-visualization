import { useEffect, useRef, useState } from 'react'
import { FileJson, Upload, X } from 'lucide-react'

interface UploadDialogProps {
  open: boolean
  onClose: () => void
  onLoad: (candidateFile: File, rawFile: File | null) => Promise<void>
}

export function UploadDialog({ open, onClose, onLoad }: UploadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [candidateFile, setCandidateFile] = useState<File | null>(null)
  const [rawFile, setRawFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const submit = async () => {
    if (!candidateFile) {
      setError('Choose an outage-candidates JSON file first.')
      return
    }
    setLoading(true)
    setError('')
    try {
      await onLoad(candidateFile, rawFile)
      setCandidateFile(null)
      setRawFile(null)
      onClose()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The selected JSON could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <dialog ref={dialogRef} className="modal" onCancel={onClose} onClose={onClose}>
      <div className="modal-heading">
        <div>
          <span className="eyebrow">Local analysis</span>
          <h2>Replace the dataset</h2>
        </div>
        <button className="icon-button" onClick={onClose} aria-label="Close upload dialog"><X /></button>
      </div>
      <p className="modal-intro">
        Files stay in this browser session. Upload the structured outage-candidates file and, optionally,
        the raw-posts file to fill missing captions or links.
      </p>
      <label className="file-drop">
        <FileJson aria-hidden="true" />
        <span><strong>Outage candidates JSON</strong><small>Required · array or collector export object</small></span>
        <input type="file" accept="application/json,.json" onChange={(event) => setCandidateFile(event.target.files?.[0] ?? null)} />
        <em>{candidateFile?.name ?? 'Choose file'}</em>
      </label>
      <label className="file-drop">
        <FileJson aria-hidden="true" />
        <span><strong>Raw posts JSON</strong><small>Optional · used to enrich matching candidate records</small></span>
        <input type="file" accept="application/json,.json" onChange={(event) => setRawFile(event.target.files?.[0] ?? null)} />
        <em>{rawFile?.name ?? 'Choose file'}</em>
      </label>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="modal-actions">
        <button className="button button-secondary" onClick={onClose}>Cancel</button>
        <button className="button button-primary" disabled={loading} onClick={submit}>
          <Upload size={17} aria-hidden="true" /> {loading ? 'Loading…' : 'Use selected files'}
        </button>
      </div>
    </dialog>
  )
}
