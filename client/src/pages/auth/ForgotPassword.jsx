import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { motion } from 'motion/react'
import { MailCheck } from 'lucide-react'
import { AuthShell, ruleText } from '../../components/auth/AuthShell'
import { usePageTitle } from '../../components/public/shared'

// ponytail: no reset email is sent (no mail service yet), upgrade path = POST /auth/forgot-password + token link.
export default function ForgotPassword() {
  const { t } = useTranslation()
  const [sentTo, setSentTo] = useState(null)
  usePageTitle(t('pages.forgotPassword.title'))
  const { register, handleSubmit, formState: { errors } } = useForm({ defaultValues: { email: '' } })

  const aside = <p className="text-2xl font-semibold text-navy-900">{t('pages.forgotPassword.desc')}</p>

  return (
    <AuthShell title={t('auth.forgot.title')} lead={sentTo ? null : t('auth.forgot.lead')} aside={aside}>
      {sentTo ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }} role="status" className="rounded-2xl border border-navy-100 bg-navy-50 p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-900 text-white"><MailCheck className="h-6 w-6" aria-hidden /></span>
          <h2 className="mt-4 text-xl">{t('auth.forgot.sentTitle')}</h2>
          <p className="mt-2 text-ink-700">{t('auth.forgot.sentText', { email: sentTo })}</p>
          <p className="mt-2 text-ink-700">{t('auth.forgot.sentHelp')}</p>
          <Link to="/login" className="btn-primary mt-6">{t('auth.forgot.back')}</Link>
        </motion.div>
      ) : (
        <form onSubmit={handleSubmit(({ email }) => setSentTo(email.trim()))} noValidate className="space-y-5">
          <div>
            <label htmlFor="fp-email" className="label">{t('auth.forgot.email')}</label>
            <input id="fp-email" type="email" autoComplete="email" inputMode="email" className={`input ${errors.email ? 'input-error' : ''}`} aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? 'fp-email-err' : undefined}
              {...register('email', { required: 'required', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'email' } })} />
            {errors.email && <p id="fp-email-err" className="field-error">{ruleText(t, errors.email.message)}</p>}
          </div>
          <button type="submit" className="btn-primary w-full">{t('auth.forgot.submit')}</button>
          <p className="text-sm text-ink-600">
            {t('auth.forgot.remember')}{' '}
            <Link to="/login" className="font-semibold text-navy-700 underline-offset-4 hover:underline">{t('auth.forgot.back')}</Link>
          </p>
        </form>
      )}
    </AuthShell>
  )
}
