import { useCallback, useEffect, useState } from 'react'
import { api, errorText, type AdminKyc as Sub } from '../api'
import { Banner } from '../components/ui'

const DOC_LABEL = { aadhaar: 'Aadhaar', pan: 'PAN', driving_licence: 'Driving licence', passport: 'Passport' }

function PrivateImage({ id, which, alt }: { id: number; which: 'doc_front' | 'selfie'; alt: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let url: string | null = null
    api.adminKycImage(id, which).then((u) => { url = u; setSrc(u) }).catch(() => setSrc(null))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [id, which])
  return src ? <img className="kyc-img" src={src} alt={alt} /> : <div className="kyc-img skeleton" />
}

export function AdminKyc({ onBack }: { onBack: () => void }) {
  const [rows, setRows] = useState<Sub[] | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => { api.adminKyc().then(setRows).catch((x) => setErr(errorText(x))) }, [])
  useEffect(load, [load])

  async function decide(s: Sub, approve: boolean) {
    setErr('')
    try {
      if (approve) await api.adminApprove(s.id)
      else {
        const reason = prompt(`Reason for rejecting ${s.user_name}'s KYC (shown to them):`)
        if (!reason || reason.trim().length < 3) return
        await api.adminReject(s.id, reason.trim())
      }
      load()
    } catch (x) { setErr(errorText(x)) }
  }

  return (
    <div className="narrow stack">
      <div className="section-head"><h2>KYC review queue</h2><button className="btn btn-ghost btn-sm" onClick={onBack}>‹ Back</button></div>
      {err && <Banner tone="error">{err}</Banner>}
      {rows === null && <p className="muted">Loading…</p>}
      {rows?.length === 0 && <div className="empty-state"><span className="emoji-xl">✅</span><p>No pending submissions.</p></div>}
      {rows?.map((s) => (
        <article key={s.id} className="card-panel kyc-row">
          <div className="kyc-imgs">
            <PrivateImage id={s.id} which="doc_front" alt="ID document" />
            <PrivateImage id={s.id} which="selfie" alt="Selfie" />
          </div>
          <div className="rows">
            <div className="row"><span className="muted">User</span><span>{s.user_name} · {s.user_email}</span></div>
            <div className="row"><span className="muted">Document</span><span>{DOC_LABEL[s.doc_type]} ••••{s.doc_last4}</span></div>
            <div className="row"><span className="muted">Name on document</span><span>{s.name_on_doc}</span></div>
            <div className="row"><span className="muted">Date of birth</span><span>{s.dob}</span></div>
            <div className="row"><span className="muted">Submitted</span><span>{new Date(s.submitted_at).toLocaleString()}</span></div>
          </div>
          <div className="btn-row">
            <button className="btn btn-secondary danger" onClick={() => decide(s, false)}>Reject</button>
            <button className="btn btn-primary" onClick={() => decide(s, true)}>Approve</button>
          </div>
        </article>
      ))}
    </div>
  )
}
