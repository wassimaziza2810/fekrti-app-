import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { Check, ChevronRight, CreditCard, Eye, EyeOff, KeyRound, Languages, LogOut, ShieldCheck, UserRound, Download, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { userService } from '../../services/userService'
import api from '../../services/api'
import { LANGS } from '../../i18n'
import PlanCards from '../../components/Plans'
import CercleCard from '../../components/investor/CercleCard'
import { VerifiedBadge, useAsync } from '../../components/ui'
import { usePlanSelect } from '../../components/owner/usePlanSelect'
import { paymentService, tnd } from '../../services/paymentService'
import { effectivePlan } from '../../services/planService'
import { formatDate, formatTND } from '../../services/format'
import { PageHead, useTitle } from '../../components/shared/SharedUI'

// ponytail: userService has no changePassword yet; this local call can move there later.
const changePassword = (currentPassword, newPassword) => api.patch('/users/me/password', { currentPassword, newPassword })

function Section({ id, icon: Icon, title, text, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-lg">{title}</h2>
          {text && <p className="mt-0.5 text-sm text-ink-600">{text}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export default function Settings() {
  const { t } = useTranslation()
  const { user } = useAuth()
  useTitle(t('pages.settings.title'))
  return (
    <div className="container-page max-w-3xl py-8 md:py-12">
      <PageHead title={t('pages.settings.title')} text={t('shared.settings.intro')} />
      <div className="mt-8 space-y-5">
        <LanguageSection />
        <PasswordSection />
        <PlanSection user={user} />
        <MyDataSection user={user} />
        <AccountSection user={user} />
      </div>
    </div>
  )
}

function LanguageSection() {
  const { t, i18n } = useTranslation()
  const { updateUser } = useAuth()
  const toast = useToast()
  const [saving, setSaving] = useState(null)

  async function choose(lng) {
    if (lng === i18n.language) return
    setSaving(lng)
    await i18n.changeLanguage(lng)
    try {
      updateUser(await userService.updateMe({ preferredLanguage: lng }))
      toast(t('shared.settings.language.saved'), 'success')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setSaving(null)
    }
  }

  const samples = { fr: 'Bonjour', en: 'Hello', ar: 'مرحبا بيك' }
  return (
    <Section id="language" icon={Languages} title={t('shared.settings.language.title')} text={t('shared.settings.language.text')}>
      <div role="radiogroup" aria-labelledby="language-title" className="grid gap-3 sm:grid-cols-3">
        {LANGS.map((lng) => {
          const on = i18n.language === lng
          return (
            <button
              key={lng}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={saving !== null}
              onClick={() => choose(lng)}
              lang={lng}
              dir={lng === 'ar' ? 'rtl' : 'ltr'}
              className={`relative flex min-h-[88px] flex-col items-start justify-center rounded-2xl border-2 px-4 py-3 text-start transition-colors disabled:opacity-70 ${on ? 'border-navy-900 bg-navy-50' : 'border-navy-900/15 bg-white hover:border-navy-300'}`}
            >
              <span className={`text-lg font-semibold text-navy-900 ${lng === 'ar' ? "font-['Cairo_Variable']" : ''}`}>{t(`lang.${lng}`)}</span>
              <span className="text-sm text-ink-600">{samples[lng]}</span>
              {on && (
                <span className="absolute end-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white">
                  <Check className="h-4 w-4" aria-hidden />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Section>
  )
}

function PasswordSection() {
  const { t } = useTranslation()
  const toast = useToast()
  const [show, setShow] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { currentPassword: '', newPassword: '', confirm: '' } })

  async function onSubmit({ currentPassword, newPassword }) {
    try {
      await changePassword(currentPassword, newPassword)
      reset()
      toast(t('shared.settings.password.saved'), 'success')
    } catch (err) {
      if (err.code === 'WRONG_PASSWORD') return setError('currentPassword', { message: t('errors.WRONG_PASSWORD') })
      if (err.code === 'VALIDATION_ERROR' && err.fields) {
        Object.entries(err.fields).forEach(([field, rule]) => setError(field === 'newPassword' || field === 'currentPassword' ? field : 'newPassword', { message: t(`shared.settings.password.rules.${rule}`, { defaultValue: t('errors.VALIDATION_ERROR') }) }))
        return
      }
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  const type = show ? 'text' : 'password'
  const field = (name, label, rules, autoComplete) => (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      <input id={name} type={type} autoComplete={autoComplete} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${name}-err` : undefined} className={`input ${errors[name] ? 'input-error' : ''}`} {...register(name, rules)} />
      {errors[name] && <p id={`${name}-err`} className="field-error">{errors[name].message}</p>}
    </div>
  )

  return (
    <Section id="password" icon={KeyRound} title={t('shared.settings.password.title')} text={t('shared.settings.password.text')}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
        {field('currentPassword', t('shared.settings.password.current'), { required: t('shared.settings.password.rules.required') }, 'current-password')}
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            'newPassword',
            t('shared.settings.password.new'),
            {
              required: t('shared.settings.password.rules.required'),
              minLength: { value: 8, message: t('shared.settings.password.rules.passwordLength') },
              maxLength: { value: 72, message: t('shared.settings.password.rules.passwordLength') },
              pattern: { value: /\d/, message: t('shared.settings.password.rules.passwordDigit') },
            },
            'new-password',
          )}
          {field('confirm', t('shared.settings.password.confirm'), { validate: (v) => v === getValues('newPassword') || t('shared.settings.password.rules.mismatch') }, 'new-password')}
        </div>
        <p className="text-sm text-ink-600">{t('shared.settings.password.hint')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={isSubmitting} className="btn-primary">{isSubmitting ? t('shared.saving') : t('shared.settings.password.submit')}</button>
          <button type="button" onClick={() => setShow((s) => !s)} className="btn-ghost" aria-pressed={show}>
            {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            {t(show ? 'shared.settings.password.hide' : 'shared.settings.password.show')}
          </button>
        </div>
      </form>
    </Section>
  )
}

function PlanSection({ user }) {
  const { t } = useTranslation()
  const { select, busy } = usePlanSelect(user.role)
  const payments = useAsync(() => (user.role === 'admin' ? Promise.resolve([]) : paymentService.mine()), [user.id])
  const STATUS_TONE = { success: 'bg-emerald-100 text-emerald-800', pending: 'bg-ink-100 text-ink-700', failed: 'bg-terracotta-100 text-terracotta-800', refund_due: 'bg-gold-100 text-sand-900', refunded: 'bg-navy-50 text-navy-800', partially_refunded: 'bg-navy-50 text-navy-800' }

  return (
    <Section id="plan" icon={CreditCard} title={t('shared.settings.plan.title')} text={t(user.role === 'owner' ? 'shared.settings.plan.text' : user.role === 'investor' ? 'shared.settings.plan.investorText' : 'shared.settings.plan.adminNote')}>
      {user.role === 'admin' ? (
        <p className="text-ink-700">{t('shared.settings.plan.adminNote')}</p>
      ) : (
        <>
          <PlanCards role={user.role} currentPlan={effectivePlan(user)} onSelect={select} busy={busy} />
          <p className="mt-2 rounded-xl bg-sand-100 px-4 py-3 text-sm text-sand-900">
            {user.planExpiresAt && user.subscriptionPlan !== 'basic' ? t('shared.settings.plan.until', { date: formatDate(user.planExpiresAt) }) : t('shared.settings.plan.howPaid')}
          </p>
          {/* ponytail: #cercle is the target of the investor nav item; scroll-mt keeps the card clear of the sticky header. */}
          {user.role === 'investor' && <div id="cercle" className="scroll-mt-28"><CercleCard /></div>}
        </>
      )}
      {payments.data?.length > 0 && (
        <div className="mt-6">
          <h3 className="text-base">{t('shared.settings.payments.title')}</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-start text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th scope="col" className="py-2 pe-3 text-start font-medium">{t('shared.settings.payments.date')}</th>
                  <th scope="col" className="py-2 pe-3 text-start font-medium">{t('shared.settings.payments.what')}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-medium">{t('shared.settings.payments.amount')}</th>
                  <th scope="col" className="py-2 text-start font-medium">{t('shared.settings.payments.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-900/15">
                {payments.data.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pe-3 tabular-nums">{formatDate(p.createdAt)}</td>
                    <td className="py-2 pe-3">{t(`ui.payment.purpose.${p.purpose}`, { plan: p.plan && t(`ui.plans.${p.plan}.name`), project: p.projectName || '' })}</td>
                    <td className="py-2 pe-3 text-end tabular-nums">{formatTND(tnd(p.amount), { decimals: 3 })}</td>
                    <td className="py-2"><span className={`pill ${STATUS_TONE[p.status] || STATUS_TONE.pending}`}>{t(`ui.payment.status.${p.status}`)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
  )
}

function AccountSection({ user }) {
  const { t } = useTranslation()
  const { logout } = useAuth()
  const profile = user.role === 'owner' ? '/owner/profile' : user.role === 'investor' ? '/investor/profile' : null
  const row = 'flex min-h-[56px] items-center justify-between gap-3 rounded-xl px-3 hover:bg-ink-50'
  return (
    <Section id="account" icon={UserRound} title={t('shared.settings.account.title')}>
      <div>
        <label htmlFor="email" className="label">{t('shared.settings.account.email')}</label>
        <input id="email" className="input bg-ink-50 text-ink-700" value={user.email} readOnly aria-describedby="email-hint" />
        <p id="email-hint" className="mt-1.5 text-sm text-ink-600">{t('shared.settings.account.emailHint')}</p>
      </div>
      <div className="-mx-3 mt-4 divide-y divide-navy-900/15">
        <Link to="/settings/verification" className={row}>
          <span className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-navy-800" aria-hidden />
            <span>
              <span className="block font-medium text-ink-900">{t('nav.verification')}</span>
              <span className="block text-sm text-ink-600">{user.isVerified ? t('shared.verification.status.verified') : t('shared.settings.account.verifyHint')}</span>
            </span>
            {user.isVerified && <VerifiedBadge />}
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-400 flip-x" aria-hidden />
        </Link>
        {profile && (
          <Link to={profile} className={row}>
            <span className="flex items-center gap-3">
              <UserRound className="h-5 w-5 text-navy-800" aria-hidden />
              <span className="font-medium text-ink-900">{t('shared.settings.account.profile')}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-ink-400 flip-x" aria-hidden />
          </Link>
        )}
      </div>
      <button type="button" onClick={() => logout()} className="btn mt-4 border border-terracotta-200 bg-white text-terracotta-700 hover:bg-terracotta-50">
        <LogOut className="h-4 w-4 flip-x" aria-hidden />
        {t('common.logout')}
      </button>
    </Section>
  )
}

/** My data (brief v3 §9): download everything about me as JSON (never the ID files), or delete the account. */
function MyDataSection({ user }) {
  const { t } = useTranslation()
  const { logout } = useAuth()
  const toast = useToast()
  const [confirm, setConfirm] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const download = async () => {
    try {
      const { data } = await api.get('/me/export', { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      Object.assign(document.createElement('a'), { href: url, download: `fekrti-my-data-${user.id}.json` }).click()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }
  const remove = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.delete('/me', { data: { confirmEmail: confirm } })
      logout(t('shared.myData.deleted'))
    } catch (err) {
      toast(t(err.code === 'VALIDATION_ERROR' ? 'shared.myData.emailMismatch' : `errors.${err.code || 'SERVER_ERROR'}`), 'error')
      setBusy(false)
    }
  }

  return (
    <Section id="my-data" icon={Download} title={t('shared.myData.title')} text={t('shared.myData.text')}>
      <button type="button" onClick={download} className="btn-outline"><Download className="h-4 w-4" aria-hidden />{t('shared.myData.download')}</button>
      <p className="mt-2 text-xs text-ink-600">{t('shared.myData.downloadNote')}</p>
      {user.role !== 'admin' && (
        <div className="mt-6 rounded-2xl border border-terracotta-200 bg-terracotta-50 p-4">
          <h3 className="flex items-center gap-2 text-base text-terracotta-900"><Trash2 className="h-4 w-4" aria-hidden />{t('shared.myData.deleteTitle')}</h3>
          <p className="mt-1 text-sm text-terracotta-900">{t('shared.myData.deleteText')}</p>
          {open ? (
            <form onSubmit={remove} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label htmlFor="del-email" className="label">{t('shared.myData.typeEmail', { email: user.email })}</label>
                <input id="del-email" type="email" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input" />
              </div>
              <button type="submit" disabled={busy || confirm.trim().toLowerCase() !== user.email.toLowerCase()} className="btn bg-terracotta-600 text-white hover:bg-terracotta-700">{t('shared.myData.deleteConfirm')}</button>
            </form>
          ) : (
            <button type="button" onClick={() => setOpen(true)} className="btn mt-3 border border-terracotta-300 bg-white text-terracotta-700 hover:bg-terracotta-100">{t('shared.myData.deleteStart')}</button>
          )}
        </div>
      )}
    </Section>
  )
}
