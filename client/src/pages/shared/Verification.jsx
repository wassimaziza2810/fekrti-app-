import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Building2, Clock, IdCard, BookUser, Lock, Send, UserRound, Users, Zap } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { PageHead, useTitle } from '../../components/shared/SharedUI'
import { useAsync, Skeleton } from '../../components/ui'
import FileDrop from '../../components/FileDrop'
import VerificationTimeline from '../../components/VerificationTimeline'
import { verificationService } from '../../services/verificationService'
import { paymentService } from '../../services/paymentService'
import { investorLimits } from '../../services/planService'
import { formatTND } from '../../services/format'

const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'snc', 'sole', 'other']
const isValidRne = (v) => /^\d{7}[A-HJ-NP-TV-Z]$/.test(v)
const today = () => new Date().toISOString().slice(0, 10)
const adult = (iso) => {
  const limit = new Date()
  limit.setFullYear(limit.getFullYear() - 18)
  return new Date(iso) <= limit
}

/**
 * Identity verification for owners and investors (brief v3 §3): the admin checks the ID (and, for a company
 * investor, the company + RNE). Files go to private storage; this page only ever shows the review status.
 */
export default function Verification() {
  const { t } = useTranslation()
  const { user, updateUser } = useAuth()
  const toast = useToast()
  useTitle(t('pages.verification.title'))
  const { data, loading, reload } = useAsync(() => verificationService.myVerification(), [user.id])
  const status = data?.status || user.verificationStatus || 'unverified'
  const canSend = ['unverified', 'changes_requested', 'rejected'].includes(status)
  const flagged = new Set(status === 'changes_requested' ? data?.decision?.requestedChanges || [] : [])

  const [form, setForm] = useState({ type: 'cin', cinFront: null, cinBack: null, passport: null, documentNumber: '', fullNameOnId: user.fullName, birthDate: '', expiryDate: '' })
  const [kind, setKind] = useState(null) // investor: individual | company (null = keep what is on file)
  const [company, setCompany] = useState({ rne: '', legalName: '', legalForm: '', matriculeFiscal: '', address: '' })
  const [errors, setErrors] = useState({})
  const [fileErrors, setFileErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [instantBusy, setInstantBusy] = useState(false)
  const plan = user.role === 'investor' ? investorLimits(user) : null
  const investorKind = kind || data?.investor?.kind || 'individual'
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setC = (k, v) => setCompany((c) => ({ ...c, [k]: v }))

  function validate() {
    const e = {}
    const slots = form.type === 'cin' ? ['cinFront', 'cinBack'] : ['passport']
    slots.forEach((s) => !form[s] && (e[s] = t('owner.errors.required')))
    if (form.type === 'cin' && !/^\d{8}$/.test(form.documentNumber)) e.documentNumber = t('owner.errors.cin')
    if (form.type === 'passport' && !/^[A-Z0-9]{6,9}$/i.test(form.documentNumber)) e.documentNumber = t('owner.errors.passportNumber')
    if (form.fullNameOnId.trim().length < 2) e.fullNameOnId = t('owner.errors.required')
    if (!form.birthDate) e.birthDate = t('owner.errors.required')
    else if (!adult(form.birthDate)) e.birthDate = t('owner.errors.adult')
    if (form.type === 'passport' && (!form.expiryDate || form.expiryDate <= today())) e.expiryDate = t(form.expiryDate ? 'owner.errors.expired' : 'owner.errors.required')
    if (user.role === 'investor' && investorKind === 'company' && !data?.investor?.companyId) {
      if (!isValidRne(company.rne)) e.rne = t('owner.errors.rne')
      if (company.legalName.trim().length < 2) e.legalName = t('owner.errors.required')
      if (!company.legalForm) e.legalForm = t('owner.errors.choose')
      if (company.matriculeFiscal && company.matriculeFiscal.replace(/[^0-9A-Z]/gi, '').toUpperCase().slice(0, 8) !== company.rne) e.matriculeFiscal = t('owner.errors.matricule')
    }
    return e
  }

  async function submit(ev) {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      if (user.role === 'investor' && (kind || (investorKind === 'company' && !data?.investor?.companyId))) {
        await verificationService.updateInvestorProfile(investorKind, investorKind === 'company' ? company : undefined)
      }
      const files = form.type === 'cin' ? { cinFront: form.cinFront, cinBack: form.cinBack } : { passport: form.passport }
      const sent = await verificationService.uploadIdentity({ ...form, expiryDate: form.type === 'passport' ? form.expiryDate : '', files })
      updateUser(sent.user)
      toast(t('shared.verify.sent'), 'success')
      reload()
    } catch (err) {
      if (err.code === 'RNE_TAKEN') setErrors({ rne: t('errors.RNE_TAKEN') })
      else if (err.code === 'VALIDATION_ERROR' && err.fields) setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, t(`owner.errors.${v}`, { defaultValue: t('errors.VALIDATION_ERROR') })])))
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  // Pro+ verifies on the spot, Pro pays the 10 TND fee on the card checkout, Basic waits for the admin.
  async function verifyNow() {
    setInstantBusy(true)
    try {
      const fresh = await verificationService.instantVerify()
      updateUser(fresh.user)
      toast(t('shared.verify.instant.done'), 'success')
      reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setInstantBusy(false)
    }
  }

  const ring = (k) => (flagged.has(k) ? 'rounded-2xl ring-2 ring-gold-400 ring-offset-4 ring-offset-white' : '')
  const err = (k) => errors[k] && <p id={`vf-${k}-err`} className="field-error">{errors[k]}</p>
  const input = (k, label, props = {}, value = form[k], onChange = (v) => set(k, v)) => (
    <div className={ring(k)}>
      <label htmlFor={`vf-${k}`} className="label">
        {label}
        {flagged.has(k) && <span className="ms-2 pill bg-gold-100 text-sand-900">{t('shared.verify.toFix')}</span>}
      </label>
      <input id={`vf-${k}`} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `vf-${k}-err` : undefined} className={`input ${errors[k] ? 'input-error' : ''}`} {...props} />
      {err(k)}
    </div>
  )

  return (
    <div className="container-page max-w-3xl py-8 md:py-12">
      <PageHead title={t('pages.verification.title')} text={t('shared.verification.intro')} />

      <section className="card mt-8 p-5 sm:p-6" aria-labelledby="vf-status">
        <h2 id="vf-status" className="mb-4 text-lg">{t('shared.verify.timelineTitle')}</h2>
        {loading && !data ? <Skeleton className="h-20 w-full" /> : <VerificationTimeline data={data} showCta={false} />}
      </section>

      <div className="mt-5 flex items-start gap-3 rounded-2xl bg-navy-50 p-4 text-sm text-navy-900">
        <Users className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p>{t('shared.verification.whoChecks')}</p>
      </div>

      {status === 'verified' && (
        <div className="card mt-5 flex flex-col items-start gap-3 p-6">
          <BadgeCheck className="h-10 w-10 fill-emerald-600 stroke-white" aria-hidden />
          <p className="text-lg font-semibold text-navy-900">{t('shared.verification.verifiedTitle')}</p>
          <p className="text-ink-600">{t('shared.verification.verifiedText')}</p>
          <Link to="/settings" className="btn-outline mt-1">{t('shared.verification.backToSettings')}</Link>
        </div>
      )}

      {status === 'pending' && (
        <div className="card mt-5 flex flex-col items-start gap-3 p-6">
          <Clock className="h-9 w-9 text-navy-800" aria-hidden />
          <p className="text-lg font-semibold text-navy-900">{t('shared.verification.pendingTitle')}</p>
          <p className="text-ink-600">{t('shared.verification.pendingText')}</p>
          <Link to="/settings" className="btn-outline mt-1">{t('shared.verification.backToSettings')}</Link>
        </div>
      )}

      {status === 'pending' && plan?.instantVerification && (
        <div className="card mt-4 flex flex-col items-start gap-3 p-6" aria-labelledby="instant-title">
          <Zap className="h-8 w-8 text-emerald-600" aria-hidden />
          <p id="instant-title" className="text-lg font-semibold text-navy-900">{t('shared.verify.instant.title')}</p>
          <p className="text-ink-600">{t(plan.verificationFee ? 'shared.verify.instant.paidText' : 'shared.verify.instant.freeText', { plan: t(`ui.plans.${plan.id}.name`) })}</p>
          {plan.verificationFee ? (
            <button type="button" onClick={() => paymentService.checkout({ purpose: 'verification' })} className="btn-primary">
              <Zap className="h-4 w-4" aria-hidden />
              {t('shared.verify.instant.pay', { amount: formatTND(plan.verificationFee) })}
            </button>
          ) : (
            <button type="button" onClick={verifyNow} disabled={instantBusy} className="btn-primary">
              <Zap className="h-4 w-4" aria-hidden />
              {instantBusy ? t('shared.verify.sending') : t('shared.verify.instant.cta')}
            </button>
          )}
        </div>
      )}

      {canSend && !loading && (
        <form onSubmit={submit} noValidate className="card mt-5 grid gap-6 p-5 sm:p-6">
          {user.role === 'investor' && (
            <fieldset className={ring('company')}>
              <legend className="label">{t('shared.verify.kindTitle')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {[['individual', UserRound], ['company', Building2]].map(([k, Icon]) => (
                  <label key={k} className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border-2 px-4 ${investorKind === k ? 'border-navy-900 bg-navy-50' : 'border-navy-900/15 hover:border-navy-300'}`}>
                    <input type="radio" name="kind" value={k} checked={investorKind === k} onChange={() => setKind(k)} className="h-4 w-4 accent-navy-900" />
                    <Icon className="h-5 w-5 text-navy-800" aria-hidden />
                    <span className="font-medium">{t(`shared.verify.kind.${k}`)}</span>
                  </label>
                ))}
              </div>
              {investorKind === 'company' && data?.investor?.companyId && <p className="mt-2 text-sm text-emerald-800">{t('shared.verify.companyOnFile')}</p>}
              {investorKind === 'company' && !data?.investor?.companyId && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {input('rne', t('owner.launch.company.rne'), { dir: 'ltr', maxLength: 8, autoComplete: 'off' }, company.rne, (v) => setC('rne', v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8)))}
                  {input('legalName', t('owner.launch.company.legalName'), { autoComplete: 'organization' }, company.legalName, (v) => setC('legalName', v))}
                  <div>
                    <label htmlFor="vf-legalForm" className="label">{t('owner.launch.company.legalForm')}</label>
                    <select id="vf-legalForm" value={company.legalForm} onChange={(e) => setC('legalForm', e.target.value)} className={`input ${errors.legalForm ? 'input-error' : ''}`}>
                      <option value="">{t('owner.launch.project.choose')}</option>
                      {LEGAL_FORMS.map((f) => <option key={f} value={f}>{t(`owner.launch.company.forms.${f}`)}</option>)}
                    </select>
                    {err('legalForm')}
                  </div>
                  {input('matriculeFiscal', t('owner.launch.company.matricule'), { dir: 'ltr', maxLength: 20 }, company.matriculeFiscal, (v) => setC('matriculeFiscal', v))}
                  <div className="sm:col-span-2">{input('address', t('owner.launch.company.address'), { maxLength: 255 }, company.address, (v) => setC('address', v))}</div>
                </div>
              )}
            </fieldset>
          )}

          <fieldset className={ring('type')}>
            <legend className="label">{t('owner.launch.identity.type')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[['cin', IdCard], ['passport', BookUser]].map(([k, Icon]) => (
                <label key={k} className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border-2 px-4 ${form.type === k ? 'border-navy-900 bg-navy-50' : 'border-navy-900/15 hover:border-navy-300'}`}>
                  <input type="radio" name="type" value={k} checked={form.type === k} onChange={() => set('type', k)} className="h-4 w-4 accent-navy-900" />
                  <Icon className="h-5 w-5 text-navy-800" aria-hidden />
                  <span className="font-medium">{t(`owner.launch.identity.${k}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className={`grid gap-4 ${form.type === 'cin' ? 'sm:grid-cols-2' : 'sm:max-w-sm'}`}>
            {(form.type === 'cin' ? ['cinFront', 'cinBack'] : ['passport']).map((k) => {
              const label = t(`owner.launch.identity.${k === 'cinFront' ? 'front' : k === 'cinBack' ? 'back' : 'passportPage'}`)
              return <FileDrop key={k} id={`vf-${k}`} label={label} alt={label} value={form[k]} onChange={(v) => set(k, v)} error={errors[k] || fileErrors[k]} flagged={flagged.has(k)} onError={(m) => setFileErrors((f) => ({ ...f, [k]: m }))} />
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {input('documentNumber', t('owner.launch.identity.number'), { dir: 'ltr', autoComplete: 'off', maxLength: form.type === 'cin' ? 8 : 9, inputMode: form.type === 'cin' ? 'numeric' : 'text' }, form.documentNumber, (v) => set('documentNumber', v.toUpperCase().replace(form.type === 'cin' ? /\D/g : /[^0-9A-Z]/g, '')))}
            {input('fullNameOnId', t('owner.launch.identity.nameOnId'), { autoComplete: 'name' })}
            {input('birthDate', t('owner.launch.identity.birthDate'), { type: 'date', max: today() })}
            {form.type === 'passport' && input('expiryDate', t('owner.launch.identity.expiryDate'), { type: 'date', min: today() })}
          </div>

          <p className="flex items-start gap-2 rounded-xl bg-sand-100 px-4 py-3 text-sm text-sand-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {t('owner.launch.identity.privacy')}
          </p>
          <button type="submit" disabled={busy} className="btn-primary justify-self-start">
            <Send className="h-4 w-4 flip-x" aria-hidden />
            {busy ? t('shared.verify.sending') : t('shared.verify.submit')}
          </button>
        </form>
      )}
    </div>
  )
}
