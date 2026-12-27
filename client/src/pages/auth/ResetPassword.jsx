import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { motion } from 'framer-motion'
import { CircleCheck, KeyRound } from 'lucide-react'
import { AuthShell, PasswordInput, ruleText } from '../../components/auth/AuthShell'
import { usePageTitle } from '../../components/public/shared'
import { useAsync } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { authService } from '../../services/authService'

// Password reset (Phase 4): the admin gives a one-time link, the user opens it here and chooses a new password.
export default function ResetPassword() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const info = useAsync(
    () => (token ? authService.resetInfo(token) : Promise.reject(Object.assign(new Error('missing token'), { code: 'RESET_INVALID' }))),
    [token],
  )
  usePageTitle(t('pages.resetPassword.title'))
  const aside = <p className="text-2xl font-semibold text-navy-900">{t('pages.resetPassword.desc')}</p>

  if (info.loading) {
    return (
      <AuthShell title={t('auth.reset.title')} lead={t('auth.reset.checking')} aside={aside}>
        <div className="space-y-3" aria-busy="true">
          <div className="skeleton h-11 w-full rounded-xl" />
          <div className="skeleton h-11 w-full rounded-xl" />
          <div className="skeleton h-11 w-1/2 rounded-xl" />
        </div>
      </AuthShell>
    )
  }

  if (info.error) {
    const expired = info.error.code === 'RESET_EXPIRED'
    return (
      <AuthShell title={t('auth.reset.title')} aside={aside}>
        <div role="alert" className="rounded-2xl border border-terracotta-200 bg-terracotta-50 p-6 text-terracotta-900">
          <h2 className="text-xl">{t(expired ? 'auth.reset.expiredTitle' : 'auth.reset.invalidTitle')}</h2>
          <p className="mt-2">{t(expired ? 'auth.reset.expiredText' : 'auth.reset.invalidText')}</p>
          <Link to="/login" className="btn-primary mt-6">{t('auth.reset.back')}</Link>
        </div>
      </AuthShell>
    )
  }

  return <ResetForm token={token} aside={aside} />
}

function ResetForm({ token, aside }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [done, setDone] = useState(false)
  const [dead, setDead] = useState(null) // RESET_EXPIRED | RESET_INVALID when the link dies during the form
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { password: '', confirm: '' } })

  async function onSubmit({ password }) {
    try {
      await authService.resetPassword(token, password)
      setDone(true)
    } catch (err) {
      if (err.code === 'RESET_EXPIRED' || err.code === 'RESET_INVALID') {
        setDead(err.code)
        return
      }
      if (err.code === 'VALIDATION_ERROR' && err.fields) {
        Object.values(err.fields).forEach((rule) => setError('password', { message: ruleText(t, rule) }))
        return
      }
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  if (dead) {
    const expired = dead === 'RESET_EXPIRED'
    return (
      <AuthShell title={t('auth.reset.title')} aside={aside}>
        <div role="alert" className="rounded-2xl border border-terracotta-200 bg-terracotta-50 p-6 text-terracotta-900">
          <h2 className="text-xl">{t(expired ? 'auth.reset.expiredTitle' : 'auth.reset.invalidTitle')}</h2>
          <p className="mt-2">{t(expired ? 'auth.reset.expiredText' : 'auth.reset.invalidText')}</p>
          <Link to="/login" className="btn-primary mt-6">{t('auth.reset.back')}</Link>
        </div>
      </AuthShell>
    )
  }

  if (done) {
    return (
      <AuthShell title={t('auth.reset.title')} aside={aside}>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }} role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white"><CircleCheck className="h-6 w-6" aria-hidden /></span>
          <h2 className="mt-4 text-xl">{t('auth.reset.doneTitle')}</h2>
          <p className="mt-2 text-ink-700">{t('auth.reset.doneText')}</p>
          <Link to="/login" className="btn-primary mt-6">{t('auth.reset.back')}</Link>
        </motion.div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title={t('auth.reset.title')} lead={t('auth.reset.lead')} aside={aside}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label htmlFor="reset-password" className="label">{t('auth.reset.password')}</label>
          <PasswordInput
            id="reset-password"
            autoComplete="new-password"
            invalid={!!errors.password}
            aria-describedby={errors.password ? 'reset-password-err' : 'reset-password-hint'}
            {...register('password', {
              required: 'required',
              minLength: { value: 8, message: 'passwordLength' },
              maxLength: { value: 72, message: 'passwordLength' },
              pattern: { value: /\d/, message: 'passwordDigit' },
            })}
          />
          {errors.password ? (
            <p id="reset-password-err" className="field-error">{ruleText(t, errors.password.message)}</p>
          ) : (
            <p id="reset-password-hint" className="mt-1.5 text-sm text-ink-600">{t('auth.reset.hint')}</p>
          )}
        </div>
        <div>
          <label htmlFor="reset-confirm" className="label">{t('auth.reset.confirm')}</label>
          <PasswordInput
            id="reset-confirm"
            autoComplete="new-password"
            invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? 'reset-confirm-err' : undefined}
            {...register('confirm', { validate: (v) => v === getValues('password') || t('auth.reset.mismatch') })}
          />
          {errors.confirm && <p id="reset-confirm-err" className="field-error">{errors.confirm.message}</p>}
        </div>
        <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
          {isSubmitting ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </button>
        <p className="flex items-center gap-1.5 text-sm text-ink-600">
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden />
          {t('auth.reset.oneUse')}
        </p>
      </form>
    </AuthShell>
  )
}
