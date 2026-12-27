import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, KeyRound, Loader2 } from 'lucide-react'
import { AuthShell, FormAlert, PasswordInput, ruleText } from '../../components/auth/AuthShell'
import { usePageTitle } from '../../components/public/shared'
import { authService, homeFor } from '../../services/authService'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

// Seeded demo accounts (see README). Emails only: the password is never prefilled.
const DEMO = [
  ['owner.basic@fekrti.tn', 'ownerBasic'],
  ['owner.pro@fekrti.tn', 'ownerPro'],
  ['owner.proplus@fekrti.tn', 'ownerProplus'],
  ['investor.one@fekrti.tn', 'investorOne'],
  ['investor.two@fekrti.tn', 'investorTwo'],
  ['admin@fekrti.tn', 'admin'],
]

export default function Login() {
  const { t, i18n } = useTranslation()
  const { signIn } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [formError, setFormError] = useState(null)
  const [demoOpen, setDemoOpen] = useState(false)
  usePageTitle(t('pages.login.title'))

  const { register, handleSubmit, setValue, setFocus, setError, formState: { errors, isSubmitting } } = useForm({ defaultValues: { email: '', password: '' } })

  const onSubmit = async ({ email, password }) => {
    setFormError(null)
    try {
      const user = await authService.login(email.trim(), password)
      signIn(user)
      // The welcome toast uses the account's own language, not the login page's current one.
      const welcome = i18n.getFixedT(user.preferredLanguage || i18n.language)('auth.login.welcomeBack', { name: user.fullName.split(' ')[0] })
      toast(welcome, 'success')
      const from = location.state?.from || ''
      const home = homeFor(user.role)
      // Only go back to the requested page if this role may open it; otherwise land on the role's home.
      const allowed = from.startsWith(home) || /^\/(messages|notifications|settings)/.test(from)
      navigate(allowed ? from : home, { replace: true })
    } catch (err) {
      Object.entries(err.fields || {}).forEach(([field, code]) => setError(field, { type: 'server', message: code }))
      setFormError(t(`errors.${err.code}`, { defaultValue: t('errors.SERVER_ERROR') }))
    }
  }

  const fill = (email) => {
    setValue('email', email, { shouldValidate: true })
    setFocus('password')
  }

  const aside = (
    <div>
      <p className="text-2xl font-semibold text-navy-900">{t('pages.login.desc')}</p>
      <button type="button" onClick={() => setDemoOpen((o) => !o)} aria-expanded={demoOpen} aria-controls="demo-accounts" className="mt-6 flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl bg-white px-4 text-start font-semibold text-navy-900">
        <span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-navy-700" aria-hidden />{t('auth.login.demo.summary')}</span>
        <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${demoOpen ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {demoOpen && (
          <motion.div id="demo-accounts" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { duration: 0.22 } }} exit={{ height: 0, opacity: 0, transition: { duration: 0.15 } }} className="overflow-hidden">
            <p className="mt-4 text-sm text-ink-700">{t('auth.login.demo.text')}</p>
            <ul className="mt-3 grid gap-2">
              {DEMO.map(([email, key]) => (
                <li key={email}>
                  <button type="button" onClick={() => fill(email)} aria-label={t('auth.login.demo.fill', { email })} className="flex min-h-[44px] w-full flex-col items-start justify-center rounded-xl border border-navy-100 bg-white/70 px-4 py-2 text-start hover:border-navy-300">
                    <span className="text-sm font-semibold text-navy-900" dir="ltr">{email}</span>
                    <span className="text-xs text-ink-600">{t(`auth.login.demo.${key}`)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <AuthShell title={t('auth.login.title')} lead={t('auth.login.lead')} aside={aside}>
      <FormAlert title={t('auth.login.errorTitle')}>{formError}</FormAlert>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label htmlFor="li-email" className="label">{t('auth.login.email')}</label>
          <input id="li-email" type="email" autoComplete="email" inputMode="email" className={`input ${errors.email ? 'input-error' : ''}`} aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? 'li-email-err' : undefined}
            {...register('email', { required: 'required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'email' } })} />
          {errors.email && <p id="li-email-err" className="field-error">{ruleText(t, errors.email.message)}</p>}
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="li-password" className="label mb-0">{t('auth.login.password')}</label>
            <Link to="/forgot-password" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-navy-700 underline-offset-4 hover:underline">{t('auth.login.forgot')}</Link>
          </div>
          <PasswordInput id="li-password" autoComplete="current-password" invalid={!!errors.password} aria-describedby={errors.password ? 'li-password-err' : undefined} {...register('password', { required: 'required' })} />
          {errors.password && <p id="li-password-err" className="field-error">{ruleText(t, errors.password.message)}</p>}
        </div>
        <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {isSubmitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </button>
        <p className="text-sm text-ink-600">
          {t('auth.login.noAccount')}{' '}
          <Link to="/signup" className="font-semibold text-navy-700 underline-offset-4 hover:underline">{t('auth.login.signupLink')}</Link>
        </p>
      </form>
    </AuthShell>
  )
}
