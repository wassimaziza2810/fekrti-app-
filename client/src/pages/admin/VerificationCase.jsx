import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, CircleCheck, CircleHelp, CircleX, Copy, ExternalLink, History, PenLine, X } from 'lucide-react'
import { useAsync, Skeleton, Modal } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import ProjectLogo from '../../components/ProjectLogo'
import DocumentViewer from '../../components/admin/DocumentViewer'
import { RneChip, RNE_STATUSES } from '../../components/admin/RoomUI'
import { StatusPill } from '../../components/admin/AdminUI'
import { PlanBadge } from '../../components/Plans'
import { roomService } from '../../services/roomService'
import { sectorById } from '../../services/projectService'
import { formatDate, formatTND, pick, timeAgo } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'

const RNE_SITE = 'https://www.registre-entreprises.tn/rne-public/#/'
const RNE_OK = /^\d{7}[A-HJ-NP-TV-Z]$/
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
const adult = (iso) => {
  const limit = new Date()
  limit.setFullYear(limit.getFullYear() - 18)
  return iso && new Date(iso) <= limit
}

/** Checklist lines: id, the field the owner/investor must fix when it fails (null = informative), and an automatic hint. */
function userLines(c) {
  const id = c.identity || {}
  const lines = [
    { section: 'identity', id: 'docType', field: 'type', values: [id.type && `${id.type.toUpperCase()}`] },
    { section: 'identity', id: 'docNumber', field: 'documentNumber', values: [id.documentNumber], hint: id.type === 'cin' ? /^\d{8}$/.test(id.documentNumber || '') : /^[A-Z0-9]{6,9}$/.test(id.documentNumber || '') },
    { section: 'identity', id: 'nameMatch', field: 'fullNameOnId', values: [id.fullNameOnId, c.user.fullName], hint: norm(id.fullNameOnId) === norm(c.user.fullName) },
    { section: 'identity', id: 'adult', field: 'birthDate', values: [id.birthDate && formatDate(id.birthDate)], hint: adult(id.birthDate) },
    ...(id.type === 'passport' ? [{ section: 'identity', id: 'expiry', field: 'expiryDate', values: [id.expiryDate && formatDate(id.expiryDate)], hint: id.expiryDate > new Date().toISOString().slice(0, 10) }] : []),
    { section: 'identity', id: 'photo', field: id.type === 'passport' ? 'passport' : 'cinFront' },
  ]
  if (c.investor?.kind === 'company') {
    const co = c.companies.find((x) => x.id === c.investor.companyId) || {}
    lines.push(
      { section: 'company', id: 'legalName', field: 'company', values: [co.legalName, co.legalForm && co.legalForm.toUpperCase()] },
      { section: 'company', id: 'manager', field: 'company', values: [co.managerName, id.fullNameOnId], hint: !co.managerName || norm(co.managerName) === norm(id.fullNameOnId) },
      { section: 'rne', id: 'rneFormat', field: 'company', values: [co.rne], hint: RNE_OK.test(co.rne || '') },
    )
  }
  return lines
}

function projectLines(c) {
  const p = c.project
  const co = c.company || {}
  const fee = c.payments.find((x) => x.purpose === 'projectFee' && ['success', 'partially_refunded'].includes(x.status))
  const doc = c.identity || null
  return [
    // §5: the approval confirms the project identity, so the ID name is checked against the account and the RNE manager.
    { section: 'identity', id: 'identityName', field: 'managerName', values: [doc?.fullNameOnId, c.owner.fullName, co.managerName], hint: Boolean(doc?.fullNameOnId) && norm(doc.fullNameOnId) === norm(c.owner.fullName) },
    { section: 'company', id: 'legalName', field: 'legalName', values: [co.legalName] },
    { section: 'company', id: 'legalForm', field: 'legalForm', values: [co.legalForm && co.legalForm.toUpperCase()] },
    { section: 'company', id: 'address', field: 'address', values: [co.address, co.governorate] },
    { section: 'company', id: 'creationDate', field: 'creationDate', values: [co.creationDate && formatDate(co.creationDate)] },
    { section: 'company', id: 'manager', field: 'managerName', values: [co.managerName, c.owner.nameOnId], hint: !c.owner.nameOnId || norm(co.managerName) === norm(c.owner.nameOnId) },
    { section: 'company', id: 'matricule', field: 'matriculeFiscal', values: [co.matriculeFiscal || '—'], hint: !co.matriculeFiscal || co.matriculeFiscal.replace(/[^0-9A-Z]/gi, '').toUpperCase().slice(0, 8) === co.rne },
    { section: 'company', id: 'activity', field: 'activity', values: [co.activity, pick(sectorById(p.sector)?.label)] },
    { section: 'rne', id: 'rneFormat', field: 'rne', values: [co.rne || p.rne], hint: RNE_OK.test(co.rne || p.rne || '') },
    { section: 'rne', id: 'rneUnique', field: 'rne', hint: true },
    { section: 'payment', id: 'feePaid', field: null, values: fee ? [formatTND(fee.amount / 1000), fee.providerPaymentId] : [], hint: Boolean(fee) },
    // §5: the project must prove it exists (photo, quote or invoice) before it can be approved.
    { section: 'content', id: 'proof', field: 'proof', values: (c.proofs || []).map((x) => `${x.name}`), hint: (c.proofs || []).length > 0 },
    { section: 'content', id: 'complete', field: 'pitch' },
    { section: 'content', id: 'notMisleading', field: 'pitch' },
    { section: 'content', id: 'sectorAllowed', field: 'sector' },
    { section: 'content', id: 'logo', field: 'logo' },
  ]
}

/** Proof that the project exists: listed with a button that opens the private file (audited, admin only). */
function ProjectProofs({ proofs }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(null)
  const open = async (row) => {
    setBusy(row.id)
    try {
      const { url } = await roomService.proofUrl(row.id)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }
  return (
    <section className="card mt-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">{t('admin.room.proofs.title')}</h2>
        <span className={`pill ${proofs.length ? 'bg-emerald-100 text-emerald-800' : 'bg-terracotta-100 text-terracotta-800'}`}>
          {t(proofs.length ? 'admin.room.proofs.received' : 'admin.room.proofs.missing')}
        </span>
      </div>
      {proofs.length ? (
        <ul className="mt-3 space-y-2">
          {proofs.map((row) => (
            <li key={row.id} className="tile flex flex-wrap items-center justify-between gap-2 rounded-xl p-3">
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-ink-500">{t(`admin.room.proofs.kind.${row.kind}`, { defaultValue: row.kind })}</span>
                <span className="block truncate text-sm text-navy-900" dir="auto">{row.name}</span>
              </span>
              <button type="button" disabled={busy === row.id} onClick={() => open(row)} className="btn-outline shrink-0">
                <ExternalLink className="h-4 w-4" aria-hidden />
                {t('admin.room.proofs.view')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-terracotta-800">{t('admin.room.proofs.missingText')}</p>
      )}
    </section>
  )
}

const MARKS = [
  ['ok', Check, 'bg-emerald-600 text-white', 'ring-emerald-200'],
  ['problem', X, 'bg-terracotta-600 text-white', 'ring-terracotta-200'],
  ['unclear', CircleHelp, 'bg-gold-400 text-navy-950', 'ring-gold-200'],
]

function ChecklistLine({ line, value, onChange }) {
  const { t } = useTranslation()
  const mark = value?.mark
  return (
    <li className="panel rounded-xl p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-navy-900">{t(`admin.room.lines.${line.id}`)}</p>
          {line.values?.filter(Boolean).length > 0 && (
            <p className="mt-0.5 text-sm text-ink-700">
              {line.values.filter(Boolean).map((v, i) => (
                <span key={i} className={i ? 'ms-2 border-s border-ink-200 ps-2' : ''} dir="auto">{v}</span>
              ))}
            </p>
          )}
          {line.hint !== undefined && (
            <p className={`mt-0.5 text-xs ${line.hint ? 'text-emerald-700' : 'text-terracotta-700'}`}>{t(line.hint ? 'admin.room.autoOk' : 'admin.room.autoProblem')}</p>
          )}
        </div>
        <div role="radiogroup" aria-label={t(`admin.room.lines.${line.id}`)} className="flex gap-1">
          {MARKS.map(([k, Icon, on]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={mark === k}
              aria-label={t(`admin.room.marks.${k}`)}
              title={t(`admin.room.marks.${k}`)}
              onClick={() => onChange({ ...value, mark: k })}
              className={`flex h-11 w-11 items-center justify-center rounded-full ring-1 ring-ink-200 transition-colors ${mark === k ? on : 'bg-white text-ink-600 hover:bg-ink-50'}`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>
      {(mark === 'problem' || mark === 'unclear') && (
        <input value={value?.note || ''} onChange={(e) => onChange({ ...value, note: e.target.value })} placeholder={t('admin.room.lineNote')} aria-label={t('admin.room.lineNote')} className="input mt-2" />
      )}
    </li>
  )
}

const DOSSIER_CRITERIA = ['clarity', 'market', 'figures', 'team']

/** §9: 0-25 per criterion; the server stores the sum (0-100) as the project-file score that feeds the ranking. */
function DossierGrid({ project, parts, onSaved }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [values, setValues] = useState(() => Object.fromEntries(DOSSIER_CRITERIA.map((k) => [k, Number(parts?.[k]) || 0])))
  const [busy, setBusy] = useState(false)
  const total = DOSSIER_CRITERIA.reduce((sum, k) => sum + (Number(values[k]) || 0), 0)
  const save = async () => {
    setBusy(true)
    try {
      await roomService.setDossier(project.id, Object.fromEntries(DOSSIER_CRITERIA.map((k) => [k, Number(values[k]) || 0])))
      toast(t('admin.room.dossier.saved'), 'success')
      onSaved?.()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg">{t('admin.room.dossier.title')}</h2>
        <span className="pill bg-navy-50 text-navy-800 tabular-nums">{t('admin.room.dossier.total', { total })}</span>
      </div>
      <p className="mt-1 text-xs text-ink-600">{t('admin.room.dossier.hint')}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {DOSSIER_CRITERIA.map((k) => (
          <div key={k}>
            <label htmlFor={`dossier-${k}`} className="label">{t(`admin.room.dossier.${k}`)} <span className="font-normal text-ink-500">/ 25</span></label>
            <input id={`dossier-${k}`} type="number" inputMode="numeric" min={0} max={25} value={values[k]} onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))} className="input tabular-nums" />
          </div>
        ))}
      </div>
      <button type="button" disabled={busy} onClick={save} className="btn-primary mt-3 w-full justify-center">{t('admin.room.dossier.save')}</button>
    </section>
  )
}

/** One case: documents (or project) on the left, checklist + decision on the right, history below. */
export default function VerificationCase() {
  const { t } = useTranslation()
  const { kind, id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const isProject = kind === 'project'
  const { data: c, loading, reload } = useAsync(() => (isProject ? roomService.projectCase(id) : roomService.userCase(id)), [kind, id])
  useTitle(t('admin.room.caseTitle'))
  const [marks, setMarks] = useState({})
  const [dialog, setDialog] = useState(null) // 'reject' | 'changes'
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [rne, setRne] = useState(null)

  const lines = useMemo(() => (!c ? [] : isProject ? projectLines(c) : userLines(c)), [c, isProject])
  const failed = lines.filter((l) => ['problem', 'unclear'].includes(marks[l.id]?.mark))
  const fields = [...new Set(failed.map((l) => l.field).filter(Boolean))]
  const company = isProject ? c?.company : c?.companies?.find((x) => x.id === c?.investor?.companyId)
  const status = isProject ? c?.project?.status : c?.user?.verificationStatus
  const open = isProject ? ['submitted', 'in_review'].includes(status) : status === 'pending'

  const decide = async (decision) => {
    if (decision === 'rejected' && !note.trim()) return toast(t('admin.project.reasonRequired'), 'error')
    if (decision === 'changes_requested' && !fields.length) return toast(t('admin.room.pickLines'), 'error')
    setBusy(true)
    try {
      const checklist = Object.fromEntries(lines.map((l) => [l.id, marks[l.id] || { mark: null }]))
      await roomService.decide(isProject ? 'project' : 'user', id, { status: decision, note, requestedChanges: decision === 'changes_requested' ? fields : null, checklist })
      toast(t(`admin.room.decided.${decision}`), 'success')
      navigate(`/admin/verifications?tab=${isProject ? 'projects' : c.user.role === 'owner' ? 'owners' : 'investors'}`)
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  const saveRne = async () => {
    try {
      await roomService.setRneStatus(company.id, rne.status, rne.note)
      toast(t('admin.room.rne.saved'), 'success')
      setRne(null)
      reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  if (loading && !c) return <div className="container-page py-10"><Skeleton className="h-96 w-full rounded-3xl" /></div>
  if (!c) return <div className="container-page py-10"><p>{t('errors.NOT_FOUND')}</p></div>

  const sections = [...new Set(lines.map((l) => l.section))]
  return (
    <div className="container-page py-6 md:py-8">
      <Link to={`/admin/verifications?tab=${isProject ? 'projects' : c.user.role === 'owner' ? 'owners' : 'investors'}`} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4 flip-x" aria-hidden />
        {t('admin.room.back')}
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {isProject && <ProjectLogo project={c.project} size="md" />}
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl">{isProject ? c.project.name : c.user.fullName}</h1>
          <p className="text-ink-600">{isProject ? `${c.owner.fullName} · ${c.owner.email}` : `${c.user.email} · ${t(`admin.room.kind.${c.user.role}`)}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(isProject ? c.owner.plan : c.user.role === 'owner' && c.user.plan) && <PlanBadge plan={isProject ? c.owner.plan : c.user.plan} />}
          {isProject ? <StatusPill status={status} /> : <span className="pill bg-navy-50 text-navy-800">{t(`shared.verify.status.${status}`, { defaultValue: status })}</span>}
          {isProject && <span className="pill bg-ink-100 text-ink-700">{t('admin.room.ownerStatus', { status: t(`shared.verify.status.${c.owner.verificationStatus}`, { defaultValue: c.owner.verificationStatus }) })}</span>}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 lg:sticky lg:top-24 lg:self-start">
          {isProject ? (
            <>
            <section className="card space-y-3 p-5">
              <h2 className="text-lg">{t('admin.room.projectContent')}</h2>
              <p className="text-ink-700">{pick(c.project.tagline)}</p>
              {['pitch', 'problem', 'solution', 'useOfFunds'].map((k) => (
                <div key={k}>
                  <p className="text-xs font-semibold text-ink-500">{t(`shared.verify.fields.${k}`)}</p>
                  <p className="whitespace-pre-line text-ink-900">{pick(c.project[k])}</p>
                </div>
              ))}
              <p className="text-sm text-ink-600">{formatTND(c.project.amountNeeded)} · {pick(sectorById(c.project.sector)?.label)} · {c.project.governorate}</p>
            </section>
            <ProjectProofs proofs={c.proofs || []} />
            <section className="card mt-3 space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t('admin.room.identity.title')}</h2>
                <span className={`pill ${c.identity ? 'bg-emerald-100 text-emerald-800' : 'bg-terracotta-100 text-terracotta-800'}`}>
                  {t(c.identity ? 'admin.room.identity.received' : 'admin.room.identity.missing')}
                </span>
              </div>
              {c.identity ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[['nameOnId', c.identity.fullNameOnId], ['ownerName', c.owner.fullName], ['managerName', c.company?.managerName]].map(([k, v]) => (
                      <div key={k}>
                        <p className="text-xs font-semibold text-ink-500">{t(`admin.room.identity.${k}`)}</p>
                        <p className="text-sm text-navy-900" dir="auto">{v || '—'}</p>
                      </div>
                    ))}
                  </div>
                  <DocumentViewer files={c.identity.files || []} />
                  <p className="text-xs text-ink-500" dir="auto">{t('admin.room.identity.meta', { type: String(c.identity.type || '').toUpperCase(), number: c.identity.documentNumber || '—', date: c.identity.receivedAt ? formatDate(c.identity.receivedAt) : '—' })}</p>
                </>
              ) : (
                <p className="text-sm text-terracotta-800">{t('admin.room.identity.missingText')}</p>
              )}
            </section>
            </>
          ) : (
            <DocumentViewer files={c.identity?.files || []} />
          )}
          {!isProject && c.identity && (
            <p className="mt-2 text-xs text-ink-500">{t('admin.room.viewer.audited', { date: c.identity.purgeAfter ? formatDate(c.identity.purgeAfter) : '—' })}</p>
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          {company && (
            <section className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg">{t('admin.room.rne.title')}</h2>
                <RneChip status={company.rneStatus} />
              </div>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-widest text-navy-900" dir="ltr">{company.rne}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigator.clipboard?.writeText(company.rne).then(() => toast(t('admin.room.rne.copied'), 'success'))} className="btn-outline"><Copy className="h-4 w-4" aria-hidden />{t('admin.room.rne.copy')}</button>
                <a href={RNE_SITE} target="_blank" rel="noreferrer" className="btn-outline"><ExternalLink className="h-4 w-4" aria-hidden />{t('admin.room.rne.open')}</a>
              </div>
              <p className="mt-2 text-xs text-ink-500">{t('admin.room.rne.how')}</p>
              {rne ? (
                <div className="mt-3 grid gap-2">
                  <label htmlFor="rne-status" className="label">{t('admin.room.rne.set')}</label>
                  <select id="rne-status" value={rne.status} onChange={(e) => setRne((r) => ({ ...r, status: e.target.value }))} className="input">
                    {RNE_STATUSES.map((s) => <option key={s} value={s}>{t(`admin.room.rneStatus.${s}`)}</option>)}
                  </select>
                  <input value={rne.note} onChange={(e) => setRne((r) => ({ ...r, note: e.target.value }))} placeholder={t('admin.room.rne.note')} aria-label={t('admin.room.rne.note')} className="input" />
                  <div className="flex gap-2">
                    <button type="button" onClick={saveRne} className="btn-primary">{t('admin.room.rne.save')}</button>
                    <button type="button" onClick={() => setRne(null)} className="btn-ghost">{t('common.cancel', { defaultValue: 'Cancel' })}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setRne({ status: company.rneStatus, note: company.rneNote || '' })} className="btn-ghost mt-2"><PenLine className="h-4 w-4" aria-hidden />{t('admin.room.rne.set')}</button>
              )}
              {company.rneNote && !rne && <p className="mt-1 text-sm text-ink-600">{company.rneNote}</p>}
            </section>
          )}

          {isProject && <DossierGrid key={c.project.id} project={c.project} parts={c.dossierParts} onSaved={reload} />}

          <section className="card p-5">
            <h2 className="text-lg">{t('admin.room.checklist')}</h2>
            {sections.map((s) => (
              <div key={s} className="mt-4">
                <h3 className="mb-2 text-sm font-semibold text-ink-600">{t(`admin.room.sections.${s}`)}</h3>
                <ul className="space-y-2">
                  {lines.filter((l) => l.section === s).map((l) => (
                    <ChecklistLine key={l.id} line={l} value={marks[l.id]} onChange={(v) => setMarks((m) => ({ ...m, [l.id]: v }))} />
                  ))}
                </ul>
              </div>
            ))}
          </section>

          {open ? (
            <div className="sticky bottom-24 z-10 flex flex-wrap gap-2 glass-3d rounded-2xl p-3 md:bottom-4 [&>button]:min-w-[10rem] [&>button]:flex-1">
              <button type="button" disabled={busy} onClick={() => decide(isProject ? 'approved' : 'verified')} className="btn-invest"><CircleCheck className="h-4 w-4" aria-hidden />{t('admin.room.approve')}</button>
              <button type="button" disabled={busy} onClick={() => (setNote(''), setDialog('changes'))} className="btn-outline"><PenLine className="h-4 w-4" aria-hidden />{t('admin.room.requestChanges')}</button>
              <button type="button" disabled={busy} onClick={() => (setNote(''), setDialog('reject'))} className="btn border border-terracotta-200 bg-white text-terracotta-700 hover:bg-terracotta-50"><CircleX className="h-4 w-4" aria-hidden />{t('admin.room.reject')}</button>
            </div>
          ) : (
            <p className="rounded-2xl bg-ink-50 p-3 text-sm text-ink-700">{t('admin.room.closed')}</p>
          )}

          <section className="card p-5">
            <h2 className="flex items-center gap-2 text-lg"><History className="h-5 w-5" aria-hidden />{t('admin.room.history')}</h2>
            {c.history.length ? (
              <ol className="mt-3 space-y-3 border-s-2 border-ink-100 ps-4">
                {c.history.map((h) => (
                  <li key={h.id}>
                    <p className="text-sm font-medium text-navy-900">{t(`admin.room.actions.${h.action.replace('.', '_')}`, { defaultValue: h.action })}</p>
                    <p className="text-xs text-ink-600">{h.actor} · {timeAgo(h.at)}</p>
                    {h.meta?.note && <p className="text-sm text-ink-700">{h.meta.note}</p>}
                    {h.meta?.requestedChanges && <p className="text-xs text-ink-600">{h.meta.requestedChanges.map((f) => t(`shared.verify.fields.${f}`)).join(', ')}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-ink-600">{t('admin.room.noHistory')}</p>
            )}
          </section>
        </div>
      </div>

      <Modal open={!!dialog} onClose={() => setDialog(null)} title={t(dialog === 'reject' ? 'admin.room.rejectTitle' : 'admin.room.changesTitle')}>
        {dialog === 'changes' && (
          <div className="mb-3 rounded-xl bg-gold-50/80 p-3 text-sm text-navy-900 ring-1 ring-gold-300/70">
            {fields.length ? `${t('shared.verify.toFix')}: ${fields.map((f) => t(`shared.verify.fields.${f}`)).join(', ')}` : t('admin.room.pickLines')}
          </div>
        )}
        <label htmlFor="decision-note" className="label">{t(dialog === 'reject' ? 'admin.room.reasonLabel' : 'admin.room.noteLabel')}</label>
        <textarea id="decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="input py-2.5" />
        {dialog === 'reject' && isProject && <p className="mt-2 text-xs text-ink-600">{t('admin.room.refundNote')}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setDialog(null)} className="btn-ghost">{t('common.cancel', { defaultValue: 'Cancel' })}</button>
          <button type="button" disabled={busy || (dialog === 'changes' && !fields.length)} onClick={() => decide(dialog === 'reject' ? 'rejected' : 'changes_requested')} className={dialog === 'reject' ? 'btn bg-terracotta-600 text-white hover:bg-terracotta-700' : 'btn-primary'}>
            {t(dialog === 'reject' ? 'admin.room.reject' : 'admin.room.requestChanges')}
          </button>
        </div>
      </Modal>
    </div>
  )
}
