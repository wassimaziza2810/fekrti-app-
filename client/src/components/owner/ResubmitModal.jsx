import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import { Modal } from '../ui'
import { useToast } from '../../context/ToastContext'
import { projectService, referenceData } from '../../services/projectService'
import { readImage } from '../FileDrop'
import { pick } from '../../services/format'

const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'snc', 'sole', 'other']
const COMPANY = ['legalName', 'legalForm', 'matriculeFiscal', 'address', 'creationDate', 'managerName', 'activity']
const TEXT = { name: [2, 60], tagline: [0, 160], pitch: [40, 600], problem: [20, 400], solution: [20, 400], useOfFunds: [20, 400], legalName: [2, 160], address: [0, 255], managerName: [0, 120], activity: [0, 160], matriculeFiscal: [0, 20] }
const LONG = ['pitch', 'problem', 'solution', 'useOfFunds']
// Rejected -> a new submission with the key fields (as in v2). Changes requested -> only the fields the admin flagged.
const DEFAULT_FIELDS = ['name', 'pitch', 'problem', 'solution', 'amountNeeded']
const LABEL = {
  name: 'owner.resubmit.name', pitch: 'owner.resubmit.pitch', problem: 'owner.resubmit.problem', solution: 'owner.resubmit.solution', amountNeeded: 'owner.resubmit.amount',
  tagline: 'shared.verify.fields.tagline', useOfFunds: 'owner.launch.funding.useOfFunds', sector: 'owner.launch.project.sector', governorate: 'owner.launch.project.governorate', stage: 'owner.launch.funding.stage',
  logo: 'owner.launch.company.logo', rne: 'owner.launch.company.rne', legalName: 'owner.launch.company.legalName', legalForm: 'owner.launch.company.legalForm', matriculeFiscal: 'owner.launch.company.matricule',
  address: 'owner.launch.company.address', creationDate: 'owner.launch.company.creationDate', managerName: 'owner.launch.company.manager', activity: 'owner.launch.company.activity',
}

/** Edit and send a project back to review. Shared by the Atelier board and the owner project page. */
export default function ResubmitModal({ project, open, onClose, onDone }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [logo, setLogo] = useState(null)
  const [logoError, setLogoError] = useState('')
  const { register, handleSubmit, reset, formState: { errors } } = useForm()
  const changes = project?.status === 'changes_requested'
  const fields = changes ? (project.review?.requestedChanges || []).filter((f) => LABEL[f]) : DEFAULT_FIELDS

  useEffect(() => {
    if (!open || !project) return
    const c = project.company || {}
    reset({
      name: project.name, tagline: pick(project.tagline) || '', pitch: pick(project.pitch) || '', problem: pick(project.problem) || '', solution: pick(project.solution) || '', useOfFunds: pick(project.useOfFunds) || '',
      amountNeeded: project.amountNeeded, sector: project.sector, governorate: project.governorate, stage: project.stage, rne: project.rne || '',
      ...Object.fromEntries(COMPANY.map((k) => [k, c[k] || ''])),
    })
    setLogo(null)
    setLogoError('')
  }, [open, project, reset])

  const submit = async (values) => {
    if (fields.includes('logo') && !logo) return setLogoError(t('owner.errors.required'))
    const body = {}
    const company = {}
    for (const f of fields) {
      if (f === 'logo') body.logoDataUrl = logo
      else if (COMPANY.includes(f)) company[f] = values[f]
      else body[f] = f === 'amountNeeded' ? Number(values[f]) : values[f]
    }
    if (Object.keys(company).length) body.company = company
    setBusy(true)
    try {
      await projectService.resubmit(project.id, body)
      toast(t('owner.resubmit.done'), 'success')
      onDone?.()
      onClose()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  const err = (name) => errors[name] && <p id={`rs-${name}-err`} className="field-error">{errors[name].message}</p>
  const aria = (name) => ({ id: `rs-${name}`, 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `rs-${name}-err` : undefined })
  const rules = (name) => {
    const [min, max] = TEXT[name] || [0, 0]
    return {
      ...(min > 0 && { required: t('owner.errors.required'), minLength: { value: min, message: t('owner.errors.minLength', { count: min }) } }),
      ...(max > 0 && { maxLength: { value: max, message: t('owner.errors.maxLength', { count: max }) } }),
    }
  }
  const select = (name, options, label = (o) => pick(o.label)) => (
    <select className={`input ${errors[name] ? 'input-error' : ''}`} {...aria(name)} {...register(name, { required: t('owner.errors.choose') })}>
      {options.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
    </select>
  )

  const control = (name) => {
    if (LONG.includes(name)) return <textarea rows={3} className={`input py-2.5 ${errors[name] ? 'input-error' : ''}`} {...aria(name)} {...register(name, rules(name))} />
    if (name === 'amountNeeded')
      return <input type="number" inputMode="numeric" className={`input tabular-nums ${errors[name] ? 'input-error' : ''}`} {...aria(name)} {...register(name, { required: t('owner.errors.required'), validate: (v) => (Number(v) >= 1000 && Number(v) <= 10000000) || t('owner.errors.amount') })} />
    if (name === 'sector') return select(name, referenceData.SECTORS)
    if (name === 'governorate') return select(name, referenceData.GOVERNORATES)
    if (name === 'stage') return select(name, referenceData.STAGES)
    if (name === 'legalForm') return select(name, LEGAL_FORMS.map((id) => ({ id })), (o) => t(`owner.launch.company.forms.${o.id}`))
    if (name === 'creationDate') return <input type="date" max={new Date().toISOString().slice(0, 10)} className="input" {...aria(name)} {...register(name)} />
    if (name === 'rne')
      return <input dir="ltr" maxLength={8} className={`input tracking-widest ${errors[name] ? 'input-error' : ''}`} {...aria(name)} {...register(name, { required: t('owner.errors.required'), pattern: { value: /^\d{7}[A-HJ-NP-TV-Z]$/, message: t('owner.errors.rne') } })} />
    if (name === 'logo')
      return (
        <>
          <input
            id="rs-logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="input py-2"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              try {
                setLogo(await readImage(file, 256, 'image/png'))
                setLogoError('')
              } catch {
                setLogoError(t('owner.errors.file'))
              }
            }}
          />
          {logoError && <p className="field-error">{logoError}</p>}
        </>
      )
    return <input className={`input ${errors[name] ? 'input-error' : ''}`} {...aria(name)} {...register(name, rules(name))} />
  }

  return (
    <Modal open={open} onClose={onClose} title={t(changes ? 'owner.resubmit.changesTitle' : 'owner.resubmit.title')} wide>
      <p className="-mt-2 mb-5 text-sm text-ink-600">{t(changes ? 'owner.resubmit.changesIntro' : 'owner.resubmit.intro')}</p>
      {changes && project.review?.note && <p className="mb-5 rounded-xl bg-gold-50/80 p-3 text-sm text-navy-900 ring-1 ring-gold-300/70">{t('shared.verify.decisionNote', { note: project.review.note })}</p>}
      {!changes && project?.rejectionReason && <p className="mb-5 rounded-xl bg-terracotta-50 p-3 text-sm text-terracotta-900">{pick(project.rejectionReason)}</p>}
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        {fields.map((name) => (
          <div key={name} className={changes ? 'rounded-2xl bg-gold-50/60 p-3 ring-1 ring-gold-400/60' : ''}>
            <label htmlFor={`rs-${name}`} className="label">{t(LABEL[name])}</label>
            {control(name)}
            {err(name)}
          </div>
        ))}
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-ghost">{t('owner.resubmit.cancel')}</button>
          <button type="submit" disabled={busy || !fields.length} className="btn-owner">
            <Send className="h-4 w-4 flip-x" aria-hidden />
            {busy ? t('owner.resubmit.sending') : t('owner.resubmit.send')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
