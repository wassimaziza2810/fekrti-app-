import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import {
  Rocket, ScrollText, IdCard, BookUser, Upload, Trash2, ShieldCheck, Info, Check, ChevronLeft, ChevronRight, Plus, X, CreditCard, PenLine, CloudCheck, Landmark, Clock3, LoaderCircle, CircleAlert,
} from 'lucide-react'
import tw from '../../../tailwind.config.js'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import ProjectLogo from '../../components/ProjectLogo'
import { governorateLabel, sectorLabel, useDocumentTitle } from '../../components/owner/kit'
import { projectService, referenceData } from '../../services/projectService'
import { verificationService } from '../../services/verificationService'
import FileDrop, { readImage, readPdf } from '../../components/FileDrop'
import FeeReceipt from '../../components/FeeReceipt'
import { effectivePlan } from '../../services/planService'
import { formatTND, pick } from '../../services/format'

const STEPS = [1, 2, 3, 4, 5]
const LIMITS = { name: [2, 60], pitch: [40, 600], problem: [20, 400], solution: [20, 400], useOfFunds: [20, 400] }
const STEP_FIELDS = {
  1: ['cinFront', 'cinBack', 'passport', 'documentNumber', 'fullNameOnId', 'birthDate', 'expiryDate'],
  2: ['rne', 'legalName', 'legalForm', 'matriculeFiscal', 'creationDate', 'logoDataUrl'],
  3: ['name', 'sector', 'governorate', 'pitch', 'problem', 'solution'],
  4: ['amountNeeded', 'useOfFunds', 'stage', 'proofs'],
  5: [],
}
const PROOF_KINDS = ['invoice', 'quote', 'photo']
const MAX_PROOFS = 3
const ID_FIELDS = ['documentNumber', 'fullNameOnId', 'birthDate', 'expiryDate']
const COMPANY_FIELDS = ['legalName', 'legalForm', 'matriculeFiscal', 'address', 'creationDate', 'managerName', 'activity']
const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'snc', 'sole', 'other']
const EMPTY = {
  idType: 'cin', cinFront: null, cinBack: null, passport: null, documentNumber: '', fullNameOnId: '', birthDate: '', expiryDate: '',
  rne: '', legalName: '', legalForm: '', matriculeFiscal: '', address: '', creationDate: '', managerName: '', activity: '',
  logoDataUrl: null, name: '', sector: '', governorate: '', pitch: '', problem: '', solution: '', amountNeeded: '', useOfFunds: '', stage: '', team: [], proofs: [],
}
const NO_ID = { cinFront: null, cinBack: null, passport: null, documentNumber: '', birthDate: '', expiryDate: '' }
const RNE_EXAMPLE = '0000120H'
const c = tw.theme.extend.colors
const CONFETTI = [c.terracotta[500], c.emerald[400], c.gold[400], c.navy[700], c.sand[300]]

// TODO RNE: real verification against the Registre National des Entreprises API is coming soon
// Format only here (7 digits + a control letter, never I, O or U); the server re-checks format, consistency and uniqueness.
const isValidRne = (v) => /^\d{7}[A-HJ-NP-TV-Z]$/.test(v)
const today = () => new Date().toISOString().slice(0, 10)
const isAdult = (iso) => {
  const b = new Date(iso)
  const limit = new Date()
  limit.setFullYear(limit.getFullYear() - 18)
  return b <= limit
}

/** One validation source for every step: field -> translated message. ctx = { idDone, rneTaken }. */
function validate(d, t, { idDone, rneTaken }) {
  const e = {}
  if (!idDone) {
    if (d.idType === 'cin') {
      if (!d.cinFront) e.cinFront = t('owner.errors.required')
      if (!d.cinBack) e.cinBack = t('owner.errors.required')
      if (!/^\d{8}$/.test(d.documentNumber)) e.documentNumber = d.documentNumber ? t('owner.errors.cin') : t('owner.errors.required')
    } else {
      if (!d.passport) e.passport = t('owner.errors.required')
      if (!/^[A-Z0-9]{6,9}$/i.test(d.documentNumber)) e.documentNumber = d.documentNumber ? t('owner.errors.passportNumber') : t('owner.errors.required')
      if (!d.expiryDate) e.expiryDate = t('owner.errors.required')
      else if (d.expiryDate <= today()) e.expiryDate = t('owner.errors.expired')
    }
    if (d.fullNameOnId.trim().length < 2) e.fullNameOnId = t('owner.errors.required')
    if (!d.birthDate) e.birthDate = t('owner.errors.required')
    else if (!isAdult(d.birthDate)) e.birthDate = t('owner.errors.adult')
  }
  if (!isValidRne(d.rne)) e.rne = d.rne ? t('owner.errors.rne') : t('owner.errors.required')
  else if (rneTaken) e.rne = t('owner.launch.company.taken')
  if (d.legalName.trim().length < 2) e.legalName = t('owner.errors.required')
  if (!d.legalForm) e.legalForm = t('owner.errors.choose')
  if (d.matriculeFiscal && d.matriculeFiscal.replace(/[^0-9A-Z]/gi, '').toUpperCase().slice(0, 8) !== d.rne) e.matriculeFiscal = t('owner.errors.matricule')
  if (d.creationDate && d.creationDate > today()) e.creationDate = t('owner.errors.future')
  if (!d.logoDataUrl) e.logoDataUrl = t('owner.errors.required')
  for (const [k, [min, max]] of Object.entries(LIMITS)) {
    const len = d[k].trim().length
    if (!len) e[k] = t('owner.errors.required')
    else if (len < min) e[k] = t('owner.errors.minLength', { count: min })
    else if (len > max) e[k] = t('owner.errors.maxLength', { count: max })
  }
  for (const k of ['sector', 'governorate', 'stage']) if (!d[k]) e[k] = t('owner.errors.choose')
  // §5: at least one proof that the project exists (photo, quote or invoice) before the review starts.
  if (!Array.isArray(d.proofs) || !d.proofs.length) e.proofs = t('owner.errors.required')
  const amount = Number(d.amountNeeded)
  if (!d.amountNeeded) e.amountNeeded = t('owner.errors.required')
  else if (!(amount >= 1000 && amount <= 10000000)) e.amountNeeded = t('owner.errors.amount')
  return e
}

function Track({ step, reachable, launched, onGo }) {
  const { t } = useTranslation()
  const fill = launched ? 100 : ((step - 1) / 5) * 100
  return (
    <nav aria-label={t('owner.launch.track')} className="relative overflow-hidden panel-dark px-4 pb-5 pt-6 on-dark sm:px-8">
      {[['start-[8%] top-3', 'h-1 w-1'], ['start-[34%] top-5', 'h-0.5 w-0.5'], ['start-[61%] top-2', 'h-1 w-1'], ['start-[83%] top-6', 'h-0.5 w-0.5'], ['start-[92%] top-2', 'h-1 w-1']].map(([pos, size]) => (
        <span key={pos} className={`absolute ${pos} ${size} rounded-full bg-sand-100/60`} aria-hidden="true" />
      ))}
      <div className="relative mx-auto max-w-3xl">
        <div className="absolute inset-x-5 top-5 h-1.5 rounded-full bg-navy-800" aria-hidden="true">
          <motion.div className="relative h-full rounded-full bg-terracotta-500" initial={false} animate={{ width: `${fill}%` }} transition={{ duration: launched ? 0.9 : 0.4, ease: 'easeOut' }}>
            <Rocket className="absolute -end-3 -top-2.5 h-6 w-6 rotate-45 text-gold-300 rtl:-rotate-[135deg]" aria-hidden />
          </motion.div>
        </div>
        <ol className="relative flex justify-between">
          {STEPS.map((s) => {
            const current = s === step && !launched
            const done = s < step || launched
            const name = t(`owner.launch.steps.${s}`)
            return (
              <li key={s} className="flex w-11 flex-col items-center">
                <button
                  type="button"
                  disabled={s > reachable || launched}
                  onClick={() => onGo(s)}
                  aria-current={current ? 'step' : undefined}
                  aria-label={t('owner.launch.goToStep', { step: s, name })}
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold tabular-nums transition-colors duration-200 disabled:cursor-not-allowed ${
                    current ? 'bg-terracotta-500 text-white ring-4 ring-terracotta-500/30' : done ? 'bg-emerald-500 text-navy-950' : 'bg-navy-800 text-navy-200'
                  }`}
                >
                  {done ? <Check className="h-5 w-5" aria-hidden /> : 6 - s}
                </button>
                <span className={`mt-2 hidden whitespace-nowrap text-xs sm:block ${current ? 'font-semibold text-white' : 'text-navy-300'}`}>{name}</span>
              </li>
            )
          })}
          <li className="flex w-11 flex-col items-center">
            <span className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-300 ${launched ? 'bg-gold-400 text-navy-950' : 'border border-dashed border-navy-600 text-navy-300'}`}>
              <Rocket className="h-5 w-5" aria-hidden />
            </span>
            <span className={`mt-2 hidden text-xs sm:block ${launched ? 'font-semibold text-gold-300' : 'text-navy-300'}`}>{t('owner.launch.liftoff')}</span>
          </li>
        </ol>
        <p className="mt-4 text-center text-sm text-navy-200 sm:hidden" aria-live="polite">
          {launched ? t('owner.launch.liftoff') : `${t('owner.launch.stepOf', { step })}: ${t(`owner.launch.steps.${step}`)}`}
        </p>
      </div>
    </nav>
  )
}


export default function LaunchPad() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const side = i18n.dir() === 'rtl' ? -1 : 1
  const { user, updateUser } = useAuth()
  const reduce = useReducedMotion()
  const [params, setParams] = useSearchParams()
  useDocumentTitle(t('owner.titles.launch'))

  const [draft, setDraft] = useState(() => ({ ...EMPTY, governorate: user.governorate || '', fullNameOnId: user.fullName, managerName: user.fullName, ...(projectService.getDraft() || {}) }))
  // ID already with the Fekrti team (pending review or verified): step 1 shows the status instead of asking again.
  const [identity, setIdentity] = useState(null)
  useEffect(() => {
    verificationService.myIdentity().then(setIdentity, () => {})
  }, [])
  const idDone = user.isVerified || (['pending', 'verified'].includes(identity?.status) && identity.filesReceived)
  // Live RNE availability: null | 'checking' | 'available' | 'taken'
  const [rneState, setRneState] = useState(null)
  useEffect(() => {
    if (!isValidRne(draft.rne)) return setRneState(null)
    setRneState('checking')
    let live = true
    const id = setTimeout(() => {
      verificationService.rneAvailable(draft.rne).then((ok) => live && setRneState(ok ? 'available' : 'taken'), () => live && setRneState(null))
    }, 350)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [draft.rne])
  const [touched, setTouched] = useState({})
  const [fileErrors, setFileErrors] = useState({})
  const [saved, setSaved] = useState(null) // 'ok' | 'partial'
  const [launching, setLaunching] = useState(false)
  const [launched, setLaunched] = useState(null)
  const [proofKind, setProofKind] = useState('invoice')
  const [proofError, setProofError] = useState(null)
  const headingRef = useRef(null)
  const done = useRef(false)

  const errors = useMemo(() => validate(draft, t, { idDone, rneTaken: rneState === 'taken' }), [draft, t, idDone, rneState])
  const stepErrors = (s) => STEP_FIELDS[s].filter((f) => errors[f])
  const reachable = STEPS.find((s) => s < 5 && stepErrors(s).length) || 5
  const step = Math.min(Math.max(Number(params.get('step')) || 1, 1), 5)

  // Never land past the first unfinished step (e.g. a shared ?step=5 link).
  useEffect(() => {
    if (step > reachable && !launched) setParams({ step: String(reachable) }, { replace: true })
  }, [step, reachable, launched, setParams])

  // Autosave on change; if images make it too big for localStorage, save the text only.
  useEffect(() => {
    if (done.current) return
    const id = setTimeout(() => {
      try {
        // ID photos, ID numbers and proof files stay in memory only: never persisted in localStorage.
        projectService.saveDraft({ ...draft, ...NO_ID, proofs: [] })
        setSaved('ok')
      } catch {
        try {
          projectService.saveDraft({ ...draft, ...NO_ID, proofs: [], logoDataUrl: null })
        } catch {
          /* storage unavailable: keep the draft in memory */
        }
        setSaved('partial')
      }
    }, 400)
    return () => clearTimeout(id)
  }, [draft])

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }))
  const touch = (k) => setTouched((s) => ({ ...s, [k]: true }))
  const shown = (k) => (touched[k] ? errors[k] : null)
  const go = (s) => {
    setParams({ step: String(s) })
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    setTimeout(() => headingRef.current?.focus(), 50)
  }

  const launch = async () => {
    if (Object.keys(errors).length) return
    setLaunching(true)
    try {
      // 1. The ID goes to private storage (admin eyes only), never with the project.
      if (!idDone) {
        const files = draft.idType === 'cin' ? { cinFront: draft.cinFront, cinBack: draft.cinBack } : { passport: draft.passport }
        const id = Object.fromEntries(ID_FIELDS.map((k) => [k, draft[k]]))
        const sent = await verificationService.uploadIdentity({ ...id, type: draft.idType, expiryDate: draft.idType === 'passport' ? draft.expiryDate : '', files })
        setIdentity(sent.identity)
        updateUser(sent.user)
      }
      // 2. Company (RNE) + project.
      const fields = ['name', 'pitch', 'problem', 'solution', 'useOfFunds', 'sector', 'governorate', 'stage', 'amountNeeded', 'rne', 'logoDataUrl']
      const payload = Object.fromEntries(fields.map((k) => [k, draft[k]]))
      const company = Object.fromEntries(COMPANY_FIELDS.map((k) => [k, draft[k] || undefined]))
      const project = await projectService.launch({ ...payload, company, team: draft.team.filter((m) => m.name.trim()) })
      // 2b. Proof that the project exists: private files, uploaded one by one after the draft exists.
      for (const proof of draft.proofs) await projectService.addProof(project.id, proof)
      done.current = true
      projectService.clearDraft()
      setLaunched(project)
      if (!reduce) confetti({ particleCount: 160, spread: 80, origin: { y: 0.55 }, colors: CONFETTI, disableForReducedMotion: true })
      // 3. The project waits as a draft until the fee is paid: straight to the card checkout.
      // Free submission (§5): the fixed launch fee is only due once the admin approves the project.
      await projectService.submit(project.id)
    } catch (err) {
      if (err.code === 'RNE_TAKEN') {
        setRneState('taken')
        go(2)
      }
      toast(['RNE_TAKEN', 'FILE_TOO_LARGE', 'ALREADY_VERIFIED', 'TOO_MANY_REQUESTS', 'NETWORK_ERROR'].includes(err.code) ? t(`errors.${err.code}`) : t('owner.launch.failed'), 'error')
    } finally {
      setLaunching(false)
    }
  }

  if (!user.acceptedRulesAt)
    return (
      <section className="container-page py-10 md:py-16">
        <div className="mx-auto max-w-xl panel-lg p-6 text-start md:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta-50 text-gold-600"><ScrollText className="h-6 w-6" aria-hidden /></span>
          <h1 className="mt-4 text-2xl md:text-3xl">{t('owner.launch.blocked.title')}</h1>
          <p className="mt-2 text-ink-600">{t('owner.launch.blocked.text')}</p>
          <Link to="/owner/profile#charte" className="btn-owner mt-6">{t('owner.launch.blocked.cta')}</Link>
        </div>
      </section>
    )

  const inputCls = (k) => `input ${shown(k) ? 'input-error' : ''}`
  const aria = (k) => ({ id: `lp-${k}`, 'aria-invalid': !!shown(k), 'aria-describedby': [shown(k) && `lp-${k}-err`, `lp-${k}-hint`].filter(Boolean).join(' ') || undefined })
  const err = (k) => shown(k) && <p id={`lp-${k}-err`} className="field-error">{shown(k)}</p>

  const text = (k, label, hint, rows = 0) => {
    const max = LIMITS[k]?.[1]
    const props = { ...aria(k), value: draft[k], onChange: (e) => set(k, e.target.value), onBlur: () => touch(k), className: `${inputCls(k)} ${rows ? 'py-2.5' : ''}` }
    return (
      <div>
        <label htmlFor={`lp-${k}`} className="label">{label}</label>
        {rows ? <textarea rows={rows} {...props} /> : <input {...props} />}
        <div className="mt-1 flex justify-between gap-3 text-xs text-ink-500">
          <span id={`lp-${k}-hint`}>{hint}</span>
          {max && <span className="shrink-0 tabular-nums" aria-hidden="true">{t('owner.launch.project.chars', { count: draft[k].length, max })}</span>}
        </div>
        {err(k)}
      </div>
    )
  }
  const select = (k, label, options) => (
    <div>
      <label htmlFor={`lp-${k}`} className="label">{label}</label>
      <select {...aria(k)} value={draft[k]} onChange={(e) => (set(k, e.target.value), touch(k))} onBlur={() => touch(k)} className={inputCls(k)}>
        <option value="">{t('owner.launch.project.choose')}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{pick(o.label)}</option>)}
      </select>
      {err(k)}
    </div>
  )

  const field = (k, label, hint = '', props = {}) => (
    <div>
      <label htmlFor={`lp-${k}`} className="label">{label}</label>
      <input {...aria(k)} value={draft[k]} onChange={(e) => set(k, e.target.value)} onBlur={() => touch(k)} className={inputCls(k)} {...props} />
      {hint && <p id={`lp-${k}-hint`} className="mt-1 text-xs text-ink-500">{hint}</p>}
      {err(k)}
    </div>
  )

  const plan = effectivePlan(user)
  const previewProject = { name: draft.name || t('owner.launch.company.previewName'), logoDataUrl: draft.logoDataUrl, logo: { shape: 'spark', tone: 'terracotta' } }

  const body = {
    1: idDone ? (
      <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
        <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">{t('owner.launch.identity.received')}</p>
          <p className="mt-1 text-sm">
            {user.isVerified || identity?.status === 'verified' ? t('owner.launch.identity.verifiedText') : t('owner.launch.identity.receivedText', { status: t(`owner.launch.identity.status.${identity?.status || 'pending'}`) })}
          </p>
        </div>
      </div>
    ) : (
      <>
        <p className="text-ink-600">{t('owner.launch.identity.text')}</p>
        <div role="radiogroup" aria-label={t('owner.launch.identity.type')} className="mt-5 inline-flex rounded-full bg-sand-100 p-1">
          {[['cin', IdCard], ['passport', BookUser]].map(([type, Icon]) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={draft.idType === type}
              onClick={() => set('idType', type)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${draft.idType === type ? 'bg-white text-navy-900 shadow-sm' : 'text-ink-600 hover:text-navy-900'}`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {t(`owner.launch.identity.${type}`)}
            </button>
          ))}
        </div>
        <div className={`mt-5 grid gap-4 ${draft.idType === 'cin' ? 'sm:grid-cols-2' : 'sm:max-w-sm'}`}>
          {(draft.idType === 'cin' ? ['cinFront', 'cinBack'] : ['passport']).map((k) => {
            const label = t(`owner.launch.identity.${k === 'cinFront' ? 'front' : k === 'cinBack' ? 'back' : 'passportPage'}`)
            return <FileDrop key={k} id={`lp-${k}`} label={label} alt={label} value={draft[k]} onChange={(v) => set(k, v)} error={fileErrors[k]} onError={(m) => setFileErrors((f) => ({ ...f, [k]: m }))} />
          })}
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {field('documentNumber', t('owner.launch.identity.number'), t(`owner.launch.identity.${draft.idType === 'cin' ? 'numberHintCin' : 'numberHintPassport'}`), {
            dir: 'ltr', autoComplete: 'off', inputMode: draft.idType === 'cin' ? 'numeric' : 'text', maxLength: draft.idType === 'cin' ? 8 : 9, className: `${inputCls('documentNumber')} tabular-nums tracking-wider`,
            onChange: (e) => set('documentNumber', e.target.value.toUpperCase().replace(draft.idType === 'cin' ? /\D/g : /[^0-9A-Z]/g, '')),
          })}
          {field('fullNameOnId', t('owner.launch.identity.nameOnId'), t('owner.launch.identity.nameOnIdHint'), { autoComplete: 'name' })}
          {field('birthDate', t('owner.launch.identity.birthDate'), '', { type: 'date', max: today(), autoComplete: 'bday' })}
          {draft.idType === 'passport' && field('expiryDate', t('owner.launch.identity.expiryDate'), '', { type: 'date', min: today() })}
        </div>
        <p className="mt-5 flex items-start gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('owner.launch.identity.privacy')}
        </p>
      </>
    ),
    2: (
      <div className="grid gap-8">
        <div>
          <label htmlFor="lp-rne" className="label">{t('owner.launch.company.rne')}</label>
          <input
            {...aria('rne')}
            dir="ltr"
            inputMode="text"
            autoComplete="off"
            maxLength={8}
            placeholder={RNE_EXAMPLE}
            value={draft.rne}
            onChange={(e) => set('rne', e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8))}
            onBlur={() => touch('rne')}
            className={`${inputCls('rne')} max-w-xs text-lg font-semibold tracking-[0.2em] tabular-nums`}
          />
          <p id="lp-rne-hint" className="mt-1 text-xs text-ink-500">{t('owner.launch.company.rneHint')}</p>
          {/* The taken message is shown once touched or not, so the owner sees it while typing. */}
          {rneState === 'taken' ? (
            <p id="lp-rne-err" className="field-error flex items-start gap-1.5" role="alert"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('owner.launch.company.taken')}</p>
          ) : (
            err('rne')
          )}
          {rneState === 'checking' && (
            <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-600" role="status"><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />{t('owner.launch.company.checking')}</p>
          )}
          {rneState === 'available' && (
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-emerald-700" role="status"><Check className="h-4 w-4" aria-hidden />{t('owner.launch.company.available')}</p>
          )}

          <figure className="mt-5 tile p-4">
            <figcaption className="text-sm font-semibold text-navy-900">{t('owner.launch.company.anatomy')}</figcaption>
            <div dir="ltr" className="mt-3 flex gap-1 sm:gap-1.5" aria-hidden="true">
              {RNE_EXAMPLE.split('').map((ph, i) => {
                const ch = draft.rne[i]
                const ok = ch && (i < 7 ? /\d/.test(ch) : /[A-Z]/.test(ch))
                return (
                  <span
                    key={i}
                    className={`flex h-11 flex-1 items-center justify-center rounded-lg text-base font-bold tabular-nums transition-colors duration-150 sm:h-12 sm:text-lg ${
                      !ch ? 'bg-white text-ink-400 ring-1 ring-navy-900/20' : ok ? (i < 7 ? 'bg-navy-900 text-white' : 'bg-terracotta-600 text-white') : 'bg-terracotta-100 text-terracotta-800 ring-1 ring-terracotta-400'
                    } ${i === 7 ? 'ms-1.5 sm:ms-3' : ''}`}
                  >
                    {ch || ph}
                  </span>
                )
              })}
            </div>
            <div dir="ltr" className="mt-2 flex gap-1.5 text-xs sm:gap-3">
              <span className="flex-[7] border-t-2 border-navy-900 pt-1 text-center text-navy-900" dir="auto">{t('owner.launch.company.digits')}</span>
              <span className="flex-1 border-t-2 border-gold-400 pt-1 text-center text-gold-700" dir="auto">{t('owner.launch.company.letter')}</span>
            </div>
            <p className="mt-3 text-sm text-ink-600">{t('owner.launch.company.example')}</p>
            <Link to="/legalisation" className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-navy-700 underline-offset-4 hover:underline">
              <Landmark className="h-4 w-4" aria-hidden />
              {t('owner.launch.company.legal')}
            </Link>
          </figure>
        </div>

        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-3 text-lg font-semibold text-navy-900">{t('owner.launch.company.details')}</legend>
          {field('legalName', t('owner.launch.company.legalName'), '', { autoComplete: 'organization' })}
          <div>
            <label htmlFor="lp-legalForm" className="label">{t('owner.launch.company.legalForm')}</label>
            <select {...aria('legalForm')} value={draft.legalForm} onChange={(e) => (set('legalForm', e.target.value), touch('legalForm'))} onBlur={() => touch('legalForm')} className={inputCls('legalForm')}>
              <option value="">{t('owner.launch.project.choose')}</option>
              {LEGAL_FORMS.map((f) => <option key={f} value={f}>{t(`owner.launch.company.forms.${f}`)}</option>)}
            </select>
            {err('legalForm')}
          </div>
          {field('matriculeFiscal', t('owner.launch.company.matricule'), t('owner.launch.company.matriculeHint'), { dir: 'ltr', autoComplete: 'off', maxLength: 20, placeholder: `${draft.rne || RNE_EXAMPLE}/A/M/000` })}
          {field('creationDate', t('owner.launch.company.creationDate'), '', { type: 'date', max: today() })}
          {field('address', t('owner.launch.company.address'), '', { autoComplete: 'street-address', maxLength: 255 })}
          {field('managerName', t('owner.launch.company.manager'), t('owner.launch.company.managerHint'), { maxLength: 120 })}
          <div className="sm:col-span-2">{field('activity', t('owner.launch.company.activity'), '', { maxLength: 160 })}</div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2 sm:items-start">
          <div>
            <p className="label" id="lp-logo-label">{t('owner.launch.company.logo')}</p>
            <input
              id="lp-logo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-labelledby="lp-logo-label"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  set('logoDataUrl', await readImage(file, 256, 'image/png'))
                  setFileErrors((f) => ({ ...f, logo: null }))
                } catch {
                  setFileErrors((f) => ({ ...f, logo: t('owner.errors.file') }))
                }
              }}
            />
            <div className="flex flex-wrap gap-2">
              <label htmlFor="lp-logo" className="btn-outline cursor-pointer">
                <Upload className="h-4 w-4" aria-hidden />
                {draft.logoDataUrl ? t('owner.launch.identity.replace') : t('owner.launch.identity.drop')}
              </label>
              {draft.logoDataUrl && (
                <button type="button" onClick={() => set('logoDataUrl', null)} className="btn-ghost text-terracotta-700">
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {t('owner.launch.identity.remove')}
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-500">{t('owner.launch.company.logoHint')}</p>
            {fileErrors.logo && <p className="field-error">{fileErrors.logo}</p>}
          </div>
          <figure>
            <figcaption className="mb-2 text-xs text-ink-500">{t('owner.launch.company.preview')}</figcaption>
            <div className="flex items-center gap-3 panel p-4">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={draft.logoDataUrl || 'none'} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.2 }}>
                  <ProjectLogo project={previewProject} size="lg" />
                </motion.span>
              </AnimatePresence>
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold text-navy-900">{previewProject.name}</p>
                <p className="truncate text-sm text-ink-600">{draft.sector ? sectorLabel(draft.sector) : '—'}</p>
                <span className="pill mt-1.5 bg-gold-100 text-gold-900"><Clock3 className="h-3.5 w-3.5" aria-hidden />{t('ui.status.pending')}</span>
              </div>
            </div>
          </figure>
        </div>
      </div>
    ),
    3: (
      <div className="grid gap-5">
        {text('name', t('owner.launch.project.name'), '')}
        <div className="grid gap-5 sm:grid-cols-2">
          {select('sector', t('owner.launch.project.sector'), referenceData.SECTORS)}
          {select('governorate', t('owner.launch.project.governorate'), referenceData.GOVERNORATES)}
        </div>
        {text('pitch', t('owner.launch.project.pitch'), t('owner.launch.project.pitchHint'), 4)}
        {text('problem', t('owner.launch.project.problem'), t('owner.launch.project.problemHint'), 3)}
        {text('solution', t('owner.launch.project.solution'), t('owner.launch.project.solutionHint'), 3)}
      </div>
    ),
    4: (
      <div className="grid gap-6">
        <div>
          <label htmlFor="lp-amountNeeded" className="label">{t('owner.launch.funding.amount')}</label>
          <input {...aria('amountNeeded')} type="number" inputMode="numeric" min={1000} max={10000000} step={500} value={draft.amountNeeded} onChange={(e) => set('amountNeeded', e.target.value)} onBlur={() => touch('amountNeeded')} className={`${inputCls('amountNeeded')} max-w-xs text-lg tabular-nums`} />
          <p id="lp-amountNeeded-hint" className="mt-1 text-xs text-ink-500">
            {Number(draft.amountNeeded) >= 1000 ? formatTND(Number(draft.amountNeeded)) : t('owner.launch.funding.amountHint')}
          </p>
          {err('amountNeeded')}
        </div>
        {text('useOfFunds', t('owner.launch.funding.useOfFunds'), t('owner.launch.funding.useOfFundsHint'), 3)}
        <fieldset>
          <legend className="label">{t('owner.launch.funding.stage')}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {referenceData.STAGES.map((s) => (
              <label key={s.id} className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl px-3 text-center text-sm font-semibold ring-1 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy-700 ${draft.stage === s.id ? 'bg-[linear-gradient(135deg,#1b47e8,#0f2570)] text-white ring-gold-300/60' : 'bg-white text-navy-900 ring-navy-900/15 hover:bg-sand-100'}`}>
                <input type="radio" name="stage" value={s.id} checked={draft.stage === s.id} onChange={() => (set('stage', s.id), touch('stage'))} className="sr-only" />
                {pick(s.label)}
              </label>
            ))}
          </div>
          {err('stage')}
        </fieldset>
        <fieldset>
          <legend className="label">{t('owner.launch.funding.proofTitle')}</legend>
          <p className="-mt-1 mb-3 text-xs text-ink-500">{t('owner.launch.funding.proofHint')}</p>
          <ul className="space-y-2">
            {(draft.proofs || []).map((pf, i) => (
              <li key={`${pf.name}-${i}`} className="flex items-center justify-between gap-2 panel p-3">
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-ink-500">{t(`owner.launch.funding.proofKinds.${pf.kind}`)}</span>
                  <span className="block truncate text-sm text-navy-900" dir="auto">{pf.name}</span>
                </span>
                <button type="button" onClick={() => set('proofs', draft.proofs.filter((_, j) => j !== i))} aria-label={t('owner.launch.funding.proofRemove', { name: pf.name })} className="icon-btn shrink-0 text-ink-600 hover:bg-terracotta-50 hover:text-terracotta-700">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {(draft.proofs || []).length < MAX_PROOFS && (
            <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label htmlFor="lp-proof-kind" className="label">{t('owner.launch.funding.proofKind')}</label>
                <select id="lp-proof-kind" value={proofKind} onChange={(e) => setProofKind(e.target.value)} className="input">
                  {PROOF_KINDS.map((k) => <option key={k} value={k}>{t(`owner.launch.funding.proofKinds.${k}`)}</option>)}
                </select>
              </div>
              <>
                <label htmlFor="lp-proof-file" className="btn-outline cursor-pointer">
                  <Upload className="h-4 w-4" aria-hidden />
                  {t('owner.launch.funding.proofAdd')}
                </label>
                <input
                  id="lp-proof-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      const dataUrl = file.type === 'application/pdf' ? await readPdf(file) : await readImage(file, 1600)
                      set('proofs', [...(draft.proofs || []), { kind: proofKind, name: file.name, dataUrl }])
                      setProofError(null)
                      touch('proofs')
                    } catch {
                      setProofError(t('owner.errors.file'))
                    }
                  }}
                />
              </>
            </div>
          )}
          {proofError && <p className="field-error" role="alert">{proofError}</p>}
          {err('proofs')}
        </fieldset>
        <fieldset>
          <legend className="label">{t('owner.launch.funding.team')}</legend>
          <p className="-mt-1 mb-3 text-xs text-ink-500">{t('owner.launch.funding.teamHint')}</p>
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {draft.team.map((m, i) => (
                <motion.li key={m.key} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0, transition: { duration: 0.15 } }} className="flex gap-2">
                  <input aria-label={t('owner.launch.funding.memberName', { n: i + 1 })} placeholder={t('owner.launch.funding.namePlaceholder')} value={m.name} onChange={(e) => set('team', draft.team.map((x) => (x.key === m.key ? { ...x, name: e.target.value } : x)))} className="input flex-1" />
                  <input aria-label={t('owner.launch.funding.memberRole', { n: i + 1 })} placeholder={t('owner.launch.funding.rolePlaceholder')} value={m.role} onChange={(e) => set('team', draft.team.map((x) => (x.key === m.key ? { ...x, role: e.target.value } : x)))} className="input flex-1" />
                  <button type="button" onClick={() => set('team', draft.team.filter((x) => x.key !== m.key))} aria-label={t('owner.launch.funding.removeMember', { n: i + 1 })} className="icon-btn shrink-0 text-ink-600 hover:bg-terracotta-50 hover:text-terracotta-700">
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {draft.team.length < 8 && (
            <button type="button" onClick={() => set('team', [...draft.team, { key: Date.now().toString(36), name: '', role: '' }])} className="btn-outline mt-3">
              <Plus className="h-4 w-4" aria-hidden />
              {t('owner.launch.funding.addMember')}
            </button>
          )}
        </fieldset>
      </div>
    ),
  }

  const summary = [
    [1, idDone ? [[t('owner.launch.identity.type'), t('owner.launch.review.idReceived')]] : [[t('owner.launch.identity.type'), draft.idType === 'cin' ? t('owner.launch.review.idCin') : t('owner.launch.review.idPassport')], [t('owner.launch.identity.number'), <span key="num" dir="ltr" className="tabular-nums">{draft.documentNumber}</span>], [t('owner.launch.identity.nameOnId'), draft.fullNameOnId]]],
    [2, [[t('owner.launch.company.rne'), <span key="rne" dir="ltr" className="tabular-nums">{draft.rne}</span>], [t('owner.launch.company.legalName'), draft.legalName], [t('owner.launch.company.legalForm'), draft.legalForm && t(`owner.launch.company.forms.${draft.legalForm}`)], [t('owner.launch.company.matricule'), draft.matriculeFiscal && <span key="mf" dir="ltr">{draft.matriculeFiscal}</span>], [t('owner.launch.company.manager'), draft.managerName], [t('owner.launch.company.logo'), draft.logoDataUrl ? <ProjectLogo key="logo" project={previewProject} size="xs" /> : '—']]],
    [3, [[t('owner.launch.project.name'), draft.name], [t('owner.launch.project.sector'), draft.sector && sectorLabel(draft.sector)], [t('owner.launch.project.governorate'), draft.governorate && governorateLabel(draft.governorate)], [t('owner.launch.project.pitch'), draft.pitch], [t('owner.launch.project.problem'), draft.problem], [t('owner.launch.project.solution'), draft.solution]]],
    [4, [[t('owner.launch.funding.amount'), Number(draft.amountNeeded) ? formatTND(Number(draft.amountNeeded)) : '—'], [t('owner.launch.funding.useOfFunds'), draft.useOfFunds], [t('owner.launch.funding.stage'), pick(referenceData.STAGES.find((s) => s.id === draft.stage)?.label)], [t('owner.launch.funding.proofTitle'), (draft.proofs || []).map((pf) => `${t(`owner.launch.funding.proofKinds.${pf.kind}`)} — ${pf.name}`).join(', ')], [t('owner.launch.review.team'), draft.team.filter((m) => m.name.trim()).map((m) => `${m.name}${m.role ? ` (${m.role})` : ''}`).join(', ') || t('owner.launch.review.teamOnlyYou')]]],
  ]

  body[5] = (
    <div className="grid gap-4">
      <p className="text-ink-600">{t('owner.launch.review.text')}</p>
      {summary.map(([s, rows]) => (
        <section key={s} aria-labelledby={`rv-${s}`} className={`rounded-2xl p-4 ring-1 ${stepErrors(s).length ? 'bg-terracotta-50 ring-terracotta-300' : 'bg-sand-50 ring-navy-900/15'}`}>
          <div className="flex items-center justify-between gap-3">
            <h3 id={`rv-${s}`} className="text-base">{t(`owner.launch.steps.${s}`)}</h3>
            <Link to={`?step=${s}`} className="btn-ghost min-h-[44px] px-3 text-sm" aria-label={t('owner.launch.review.editStep', { name: t(`owner.launch.steps.${s}`) })}>
              <PenLine className="h-4 w-4" aria-hidden />
              {t('owner.launch.review.edit')}
            </Link>
          </div>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-ink-600">{label}</dt>
                <dd className="whitespace-pre-line break-words text-ink-900">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      <section aria-labelledby="rv-fee" className="panel-dark p-5">
        <h3 id="rv-fee" className="text-base text-white">{t('owner.launch.review.fee')}</h3>
        <div className="mt-3"><FeeReceipt amount={draft.amountNeeded} plan={plan} dark /></div>
        <p className="mt-3 flex items-start gap-2 text-xs text-navy-200"><CreditCard className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />{t('owner.launch.review.payNote')}</p>
      </section>
    </div>
  )

  const blocked = stepErrors(step).length > 0
  const allValid = Object.keys(errors).length === 0

  return (
    <div className="min-h-[calc(100dvh-4rem)] bg-sand-50 pb-28 md:pb-16">
      <div className="container-page pt-6 md:pt-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl md:text-4xl">{t('owner.launch.title')}</h1>
            <p className="mt-1 max-w-prose text-ink-600">{t('owner.launch.intro')}</p>
          </div>
          {saved && !launched && (
            <p className={`inline-flex items-center gap-1.5 text-sm ${saved === 'ok' ? 'text-emerald-700' : 'text-terracotta-700'}`} role="status">
              {saved === 'ok' ? <CloudCheck className="h-4 w-4" aria-hidden /> : <Info className="h-4 w-4" aria-hidden />}
              {saved === 'ok' ? t('owner.launch.savedAt') : t('owner.launch.saveFailed')}
            </p>
          )}
        </div>

        <Track step={step} reachable={reachable} launched={!!launched} onGo={go} />

        <div className="mx-auto mt-6 max-w-3xl">
          {/* No exit-wait: rapid step changes could leave AnimatePresence stuck on the old step. */}
          <>
            {launched ? (
              <motion.section key="success" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }} className="panel-lg p-6 text-start md:p-10" aria-live="polite">
                <motion.span initial={{ y: 20 }} animate={{ y: [20, -6, 0] }} transition={{ duration: 0.8 }} className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-400 text-navy-950">
                  <Rocket className="h-8 w-8" aria-hidden />
                </motion.span>
                <h2 className="mt-5 text-3xl md:text-4xl">{t('owner.launch.success.title')}</h2>
                <p className="mt-2 max-w-prose text-lg text-ink-600">{t('owner.launch.success.text', { name: launched.name })}</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to="/owner/profile#projets" className="btn-owner">{t('owner.launch.success.cta')}</Link>
                  <Link to="/owner" className="btn-outline">{t('owner.launch.success.home')}</Link>
                </div>
              </motion.section>
            ) : (
              <motion.section
                key={step}
                initial={{ opacity: 0, x: 16 * side }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 * side, transition: { duration: 0.15 } }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
                aria-labelledby="lp-step-title"
                className="panel-lg p-5 sm:p-8"
              >
                <p className="text-sm font-medium text-terracotta-700">{t('owner.launch.stepOf', { step })}</p>
                <h2 id="lp-step-title" ref={headingRef} tabIndex={-1} className="mt-1 text-2xl focus:outline-none md:text-3xl">
                  {t(`owner.launch.${['identity', 'company', 'project', 'funding', 'review'][step - 1]}.title`)}
                </h2>
                <div className="mt-4">{body[step]}</div>

                <div className="mt-8 flex flex-col-reverse gap-3 border-t border-navy-900/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  {step > 1 ? (
                    <button type="button" onClick={() => go(step - 1)} className="btn-ghost">
                      <ChevronLeft className="h-4 w-4 flip-x" aria-hidden />
                      {t('owner.launch.back')}
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
                    {step < 5 ? (
                      <button type="button" onClick={() => go(step + 1)} disabled={blocked} aria-describedby={blocked ? 'lp-next-hint' : undefined} className="btn-owner">
                        {t('owner.launch.next')}
                        <ChevronRight className="h-4 w-4 flip-x" aria-hidden />
                      </button>
                    ) : (
                      <button type="button" onClick={launch} disabled={!allValid || launching} aria-describedby={!allValid ? 'lp-next-hint' : undefined} className="btn-owner h-14 px-8 text-base">
                        <Rocket className="h-5 w-5" aria-hidden />
                        {launching ? t('owner.launch.review.launching') : t('owner.launch.review.launchAndPay')}
                      </button>
                    )}
                    {(step < 5 ? blocked : !allValid) && (
                      <p id="lp-next-hint" className="text-xs text-ink-500">{step < 5 ? t('owner.launch.nextHint') : t('owner.launch.review.missing')}</p>
                    )}
                  </div>
                </div>
              </motion.section>
            )}
          </>
        </div>
      </div>
    </div>
  )
}
