import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { ArrowRight, Check, Hammer, Radar } from 'lucide-react'
import { usePageTitle } from '../../components/public/shared'

function SeedArt() {
  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24" aria-hidden="true">
      <path d="M8 96h104" className="stroke-sand-400" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="60" cy="102" rx="12" ry="7" className="fill-terracotta-500" />
      <path d="M60 96V50" className="stroke-emerald-600" strokeWidth="3" strokeLinecap="round" />
      <path d="M60 70c-14 0-22-8-22-22 14 0 22 8 22 22z" className="fill-emerald-600" />
      <path d="M60 58c0-14 8-22 22-22 0 14-8 22-22 22z" className="fill-emerald-500" />
    </svg>
  )
}

function RadarArt() {
  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24" aria-hidden="true">
      {[18, 34, 50].map((r) => <circle key={r} cx="60" cy="60" r={r} fill="none" className="stroke-navy-700" strokeWidth="1.5" />)}
      <path d="M60 60L96 24" className="stroke-emerald-400" strokeWidth="2" strokeLinecap="round" />
      <circle cx="82" cy="44" r="4" className="fill-emerald-400" />
      <circle cx="38" cy="78" r="3" className="fill-gold-400" />
      <circle cx="70" cy="88" r="2.5" className="fill-navy-300" />
    </svg>
  )
}

export default function SignupRole() {
  const { t } = useTranslation()
  usePageTitle(t('pages.signupRole.title'))

  const cards = [
    { role: 'owner', to: '/signup/owner', Icon: Hammer, Art: SeedArt, cls: 'rounded-[2rem] bg-sand-100 border border-sand-200 hover:border-terracotta-300', title: 'text-navy-900', text: 'text-ink-700', check: 'text-terracotta-600', cta: 'btn-owner', chip: 'bg-terracotta-600 text-white' },
    { role: 'investor', to: '/signup/investor', Icon: Radar, Art: RadarArt, cls: 'rounded-xl bg-navy-950 border border-navy-800 hover:border-emerald-400 on-dark', title: 'text-white', text: 'text-navy-200', check: 'text-emerald-400', cta: 'btn bg-emerald-400 text-navy-950 hover:bg-emerald-300', chip: 'bg-emerald-400 text-navy-950' },
  ]

  return (
    <section className="container-page py-12 md:py-20">
      <h1 className="max-w-2xl text-3xl md:text-5xl">{t('auth.role.title')}</h1>
      <p className="mt-4 max-w-prose text-lg text-ink-600">{t('auth.role.lead')}</p>

      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {cards.map((c, i) => (
          <motion.div key={c.role} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: i * 0.08, ease: 'easeOut' }}>
            <Link to={c.to} className={`group flex h-full flex-col p-6 transition-colors duration-200 md:p-8 ${c.cls}`}>
              <div className="flex items-start justify-between gap-4">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${c.chip}`}><c.Icon className="h-6 w-6" aria-hidden /></span>
                <c.Art />
              </div>
              <h2 className={`mt-4 text-2xl md:text-3xl ${c.title}`}>{t(`auth.role.${c.role}.title`)}</h2>
              <p className={`mt-2 ${c.text}`}>{t(`auth.role.${c.role}.text`)}</p>
              <ul className={`mt-5 flex-1 space-y-2.5 text-sm ${c.text}`}>
                {['p1', 'p2', 'p3'].map((k) => (
                  <li key={k} className="flex items-start gap-2.5">
                    <Check className={`mt-0.5 h-4 w-4 shrink-0 ${c.check}`} aria-hidden />
                    {t(`auth.role.${c.role}.${k}`)}
                  </li>
                ))}
              </ul>
              <span className={`mt-8 self-start whitespace-normal text-center ${c.cta}`}>
                {t(`auth.role.${c.role}.cta`)}
                <ArrowRight className="flip-x h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <p className="mt-8 text-ink-600">
        {t('auth.role.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-navy-700 underline-offset-4 hover:underline">{t('auth.role.loginLink')}</Link>
      </p>
    </section>
  )
}
