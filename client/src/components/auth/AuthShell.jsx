import { forwardRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { LogoMark } from '../Logo'

/** Calm two-pane frame for auth screens. `world` tints the side panel: owner (sand), investor (navy) or neutral. */
export function AuthShell({ title, lead, children, world = 'neutral', aside }) {
  const panel = {
    owner: 'bg-[linear-gradient(155deg,#fffbeb,#fff3c4_58%,#ffe79a)] text-gold-900',
    investor: 'stage-royal text-navy-100 on-dark',
    neutral: 'glass-3d text-ink-900',
  }[world]
  return (
    <section className="container-page grid gap-8 py-10 md:py-16 lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16">
      <div className="order-2 lg:order-1">
        <div className={`relative h-full overflow-hidden rounded-3xl p-6 md:p-10 ${panel}`}>
          <LogoMark className="h-10 w-10" light={world === 'investor'} />
          <div className="mt-6">{aside}</div>
        </div>
      </div>
      <div className="order-1 lg:order-2">
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {lead && <p className="mt-3 text-ink-600">{lead}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  )
}

export function FormAlert({ title, children }) {
  if (!children) return null
  return (
    <div role="alert" className="mb-6 flex gap-3 rounded-2xl border border-terracotta-200 bg-terracotta-50 p-4 text-sm text-terracotta-900">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <p>{children}</p>
      </div>
    </div>
  )
}

/** Password input with a show/hide toggle. Forwards react-hook-form's register ref. */
export const PasswordInput = forwardRef(function PasswordInput({ invalid, ...props }, ref) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <input ref={ref} type={shown ? 'text' : 'password'} className={`input pe-12 ${invalid ? 'input-error' : ''}`} aria-invalid={invalid || undefined} {...props} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-pressed={shown}
        aria-label={shown ? t('auth.form.hidePassword') : t('auth.form.showPassword')}
        className="icon-btn absolute end-0 top-0 text-ink-600 hover:text-navy-900"
      >
        {shown ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  )
})

/** Translates a server rule code or a react-hook-form message key into text. */
export const ruleText = (t, code) => (code ? t(`auth.rules.${code}`, { defaultValue: t('auth.rules.required') }) : null)
